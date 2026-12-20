import { createHash, randomInt } from "node:crypto";
import { and, count, desc, eq, sql, sum } from "drizzle-orm";
import {
  balanceCardBatches,
  balanceCards,
  customerAccounts,
} from "../drizzle/schema";
import { getDb } from "./db";

/**
 * Balance / gift cards (بطاقات الرصيد).
 *
 * Security design:
 * - Codes are 12 characters from a 31-symbol unambiguous alphabet
 *   (no 0/O, 1/I/L, U/V confusion), ~59 bits of entropy, generated with
 *   crypto.randomInt (CSPRNG, no modulo bias).
 * - Only the SHA-256 hash of the normalized code is stored. The plaintext
 *   is returned exactly once at generation (for printing/export) and is
 *   never stored or logged.
 * - Redemption is a single transaction with a conditional UPDATE
 *   (status='active' -> 'redeemed'); the balance is credited only when
 *   that update affects exactly one row, so concurrent/double submits
 *   credit exactly once.
 * - Invalid, already-redeemed and cancelled codes all produce the same
 *   generic error so the endpoint does not leak card state.
 * - Failed attempts are rate-limited per customer+IP (see
 *   FailedAttemptLimiter; in-memory, consistent with the existing
 *   rate limiter in routers.ts).
 */

export const CARD_DENOMINATIONS_CENTS = [100, 500, 1000, 2500, 5000] as const;
export const MAX_CARDS_PER_BATCH = 500;

// Unambiguous alphabet: digits 2-9 + letters without I, L, O, U.
export const CARD_CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
export const CARD_CODE_LENGTH = 12;

export function generateCardCode(): string {
  let raw = "";
  for (let i = 0; i < CARD_CODE_LENGTH; i += 1) {
    raw += CARD_CODE_ALPHABET[randomInt(CARD_CODE_ALPHABET.length)];
  }
  return formatCardCode(raw);
}

export function formatCardCode(raw: string): string {
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

/**
 * Normalize user input: strip spaces/dashes, uppercase, map look-alike
 * characters (O->0 is not in alphabet, so O maps to Q? No: we simply
 * reject characters outside the alphabet after mapping I/L->1 is wrong
 * too). We accept only alphabet characters; anything else is invalid.
 * Common typing confusions we forgive: lowercase, spaces, missing dashes.
 */
export function normalizeCardCode(input: string): string | null {
  const cleaned = input.toUpperCase().replace(/[\s-]/g, "");
  if (cleaned.length !== CARD_CODE_LENGTH) return null;
  for (const ch of cleaned) {
    if (!CARD_CODE_ALPHABET.includes(ch)) return null;
  }
  return cleaned;
}

export function hashCardCode(normalizedRawCode: string): string {
  return createHash("sha256").update(normalizedRawCode, "utf8").digest("hex");
}

export function cardLast4(normalizedRawCode: string): string {
  return normalizedRawCode.slice(-4);
}

/** Failed-attempt limiter: `maxFailures` per key inside `windowMs`. */
export class FailedAttemptLimiter {
  private buckets = new Map<string, { failures: number; resetAt: number }>();

  constructor(
    private maxFailures = 5,
    private windowMs = 15 * 60_000
  ) {}

  isBlocked(key: string, now = Date.now()): boolean {
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) return false;
    return bucket.failures >= this.maxFailures;
  }

  recordFailure(key: string, now = Date.now()): void {
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      this.buckets.set(key, { failures: 1, resetAt: now + this.windowMs });
      return;
    }
    bucket.failures += 1;
  }

  clear(key: string): void {
    this.buckets.delete(key);
  }
}

export const redeemFailureLimiter = new FailedAttemptLimiter(5, 15 * 60_000);

export type RedeemResult =
  | { ok: true; amountCents: number; balanceCents: number }
  | { ok: false };

/**
 * Store abstraction so redemption logic can be unit-tested with a fake.
 * `claim` must atomically: mark the card redeemed iff it is still active,
 * and credit the customer balance in the same atomic step. It returns
 * null when the card is missing/not active.
 */
export interface BalanceCardStore {
  claim(
    codeHash: string,
    customerId: number
  ): Promise<{ amountCents: number; balanceCents: number } | null>;
}

export async function redeemCardWithStore(
  store: BalanceCardStore,
  customerId: number,
  codeInput: string
): Promise<RedeemResult> {
  const normalized = normalizeCardCode(codeInput);
  if (!normalized) return { ok: false };
  const claimed = await store.claim(hashCardCode(normalized), customerId);
  if (!claimed) return { ok: false };
  return { ok: true, ...claimed };
}

const drizzleCardStore: BalanceCardStore = {
  async claim(codeHash, customerId) {
    const db = await getDb();
    if (!db) throw new Error("Database is not available");
    return db.transaction(async (tx) => {
      // Conditional update is the atomic guard: only one concurrent
      // transaction can flip active -> redeemed.
      const result = await tx
        .update(balanceCards)
        .set({
          status: "redeemed",
          redeemedByCustomerId: customerId,
          redeemedAt: new Date(),
        })
        .where(
          and(
            eq(balanceCards.codeHash, codeHash),
            eq(balanceCards.status, "active")
          )
        );
      if (Number(result[0].affectedRows ?? 0) !== 1) return null;

      const card = (
        await tx
          .select({ amountCents: balanceCards.amountCents })
          .from(balanceCards)
          .where(eq(balanceCards.codeHash, codeHash))
          .limit(1)
      )[0];
      if (!card) return null; // unreachable after a successful claim

      await tx
        .update(customerAccounts)
        .set({
          balanceCents: sql`${customerAccounts.balanceCents} + ${card.amountCents}`,
          lifetimeTopupCents: sql`${customerAccounts.lifetimeTopupCents} + ${card.amountCents}`,
        })
        .where(eq(customerAccounts.id, customerId));

      const customer = (
        await tx
          .select({ balanceCents: customerAccounts.balanceCents })
          .from(customerAccounts)
          .where(eq(customerAccounts.id, customerId))
          .limit(1)
      )[0];
      return {
        amountCents: card.amountCents,
        balanceCents: customer?.balanceCents ?? 0,
      };
    });
  },
};

export async function redeemBalanceCard(
  customerId: number,
  codeInput: string
): Promise<RedeemResult> {
  return redeemCardWithStore(drizzleCardStore, customerId, codeInput);
}

// ===============================
// ADMIN: generate / list / cancel / stats
// ===============================

export async function generateBalanceCardBatch(input: {
  amountCents: number;
  quantity: number;
  label: string;
}) {
  if (
    !(CARD_DENOMINATIONS_CENTS as readonly number[]).includes(
      input.amountCents
    )
  ) {
    throw new Error("فئة البطاقة غير صالحة");
  }
  if (
    !Number.isInteger(input.quantity) ||
    input.quantity < 1 ||
    input.quantity > MAX_CARDS_PER_BATCH
  ) {
    throw new Error(`عدد البطاقات يجب أن يكون بين 1 و${MAX_CARDS_PER_BATCH}`);
  }
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  // Generate unique plaintext codes (dedupe within the batch; the unique
  // codeHash index protects against collisions with earlier batches).
  const codes = new Set<string>();
  while (codes.size < input.quantity) codes.add(generateCardCode());
  const plaintextCodes = [...codes];

  const batchId = await db.transaction(async (tx) => {
    const inserted = await tx.insert(balanceCardBatches).values({
      label: input.label.trim() || "دفعة بطاقات",
      amountCents: input.amountCents,
      quantity: input.quantity,
    });
    const id = Number(inserted[0].insertId);
    await tx.insert(balanceCards).values(
      plaintextCodes.map((code) => {
        const normalized = normalizeCardCode(code)!;
        return {
          codeHash: hashCardCode(normalized),
          last4: cardLast4(normalized),
          amountCents: input.amountCents,
          batchId: id,
        };
      })
    );
    return id;
  });

  // Plaintext is returned once, here, and never stored.
  return {
    batchId,
    amountCents: input.amountCents,
    quantity: input.quantity,
    codes: plaintextCodes,
  };
}

export async function listBalanceCardBatches() {
  const db = await getDb();
  if (!db) return [];
  const batches = await db
    .select()
    .from(balanceCardBatches)
    .orderBy(desc(balanceCardBatches.id))
    .limit(100);
  const counts = await db
    .select({
      batchId: balanceCards.batchId,
      status: balanceCards.status,
      total: count(),
    })
    .from(balanceCards)
    .groupBy(balanceCards.batchId, balanceCards.status);
  return batches.map((batch) => {
    const byStatus = { active: 0, redeemed: 0, cancelled: 0 };
    for (const row of counts) {
      if (row.batchId === batch.id) byStatus[row.status] = Number(row.total);
    }
    return { ...batch, ...byStatus };
  });
}

export async function listBalanceCards(input: {
  status?: "active" | "redeemed" | "cancelled";
  batchId?: number;
  search?: string;
  limit?: number;
}) {
  const db = await getDb();
  if (!db) return [];
  const conditions = [];
  if (input.status) conditions.push(eq(balanceCards.status, input.status));
  if (input.batchId) conditions.push(eq(balanceCards.batchId, input.batchId));
  const search = input.search?.trim().toUpperCase().replace(/[\s-]/g, "");
  if (search) conditions.push(eq(balanceCards.last4, search.slice(-4)));
  return db
    .select({
      id: balanceCards.id,
      last4: balanceCards.last4,
      amountCents: balanceCards.amountCents,
      status: balanceCards.status,
      batchId: balanceCards.batchId,
      createdAt: balanceCards.createdAt,
      redeemedByCustomerId: balanceCards.redeemedByCustomerId,
      redeemedAt: balanceCards.redeemedAt,
      cancelledAt: balanceCards.cancelledAt,
      batchLabel: balanceCardBatches.label,
      redeemedByName: customerAccounts.displayName,
    })
    .from(balanceCards)
    .leftJoin(
      balanceCardBatches,
      eq(balanceCards.batchId, balanceCardBatches.id)
    )
    .leftJoin(
      customerAccounts,
      eq(balanceCards.redeemedByCustomerId, customerAccounts.id)
    )
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(balanceCards.id))
    .limit(Math.min(Math.max(input.limit ?? 200, 1), 500));
}

export async function cancelBalanceCard(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const result = await db
    .update(balanceCards)
    .set({ status: "cancelled", cancelledAt: new Date() })
    .where(and(eq(balanceCards.id, id), eq(balanceCards.status, "active")));
  return Number(result[0].affectedRows ?? 0) === 1;
}

export async function balanceCardStats() {
  const db = await getDb();
  const empty = {
    activeCount: 0,
    activeValueCents: 0,
    redeemedCount: 0,
    redeemedValueCents: 0,
    cancelledCount: 0,
  };
  if (!db) return empty;
  const rows = await db
    .select({
      status: balanceCards.status,
      total: count(),
      value: sum(balanceCards.amountCents),
    })
    .from(balanceCards)
    .groupBy(balanceCards.status);
  const stats = { ...empty };
  for (const row of rows) {
    const n = Number(row.total);
    const v = Number(row.value ?? 0);
    if (row.status === "active") {
      stats.activeCount = n;
      stats.activeValueCents = v;
    } else if (row.status === "redeemed") {
      stats.redeemedCount = n;
      stats.redeemedValueCents = v;
    } else {
      stats.cancelledCount = n;
    }
  }
  return stats;
}
