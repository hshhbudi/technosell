import { describe, expect, it } from "vitest";
import {
  CARD_CODE_ALPHABET,
  FailedAttemptLimiter,
  formatCardCode,
  generateCardCode,
  hashCardCode,
  normalizeCardCode,
  redeemCardWithStore,
  type BalanceCardStore,
} from "./balanceCards";

describe("balance card codes", () => {
  it("generates XXXX-XXXX-XXXX codes from the unambiguous alphabet", () => {
    for (let i = 0; i < 200; i += 1) {
      const code = generateCardCode();
      expect(code).toMatch(/^[2-9A-HJ-KM-NP-TV-Z]{4}(-[2-9A-HJ-KM-NP-TV-Z]{4}){2}$/);
      const raw = normalizeCardCode(code);
      expect(raw).toHaveLength(12);
      for (const ch of raw!) expect(CARD_CODE_ALPHABET).toContain(ch);
    }
  });

  it("generates unique codes", () => {
    const codes = new Set(Array.from({ length: 1000 }, generateCardCode));
    expect(codes.size).toBe(1000);
  });

  it("normalizes case, spaces and dashes; rejects bad input", () => {
    const raw = "ABCD2345EFGH";
    expect(normalizeCardCode(formatCardCode(raw))).toBe(raw);
    expect(normalizeCardCode(raw.toLowerCase())).toBe(raw);
    expect(normalizeCardCode("abcd 2345 efgh")).toBe(raw);
    expect(normalizeCardCode("ABCD-2345")).toBeNull(); // too short
    expect(normalizeCardCode("ABCD2345EFGHX")).toBeNull(); // too long
    expect(normalizeCardCode("ABCO2345EFGH")).toBeNull(); // O not in alphabet
    expect(normalizeCardCode("ABC12345EFGH")).toBeNull(); // 1 not in alphabet
    expect(normalizeCardCode("")).toBeNull();
  });

  it("hashes deterministically and never equals the plaintext", () => {
    const raw = "ABCD2345EFGH";
    expect(hashCardCode(raw)).toBe(hashCardCode(raw));
    expect(hashCardCode(raw)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashCardCode(raw)).not.toContain(raw);
    expect(hashCardCode(raw)).not.toBe(hashCardCode("ABCD2345EFGJ"));
  });
});

/** In-memory fake with the same atomic claim semantics as the DB store. */
function fakeStore() {
  const cards = new Map<
    string,
    { amountCents: number; status: "active" | "redeemed" | "cancelled" }
  >();
  const balances = new Map<number, number>();
  const store: BalanceCardStore = {
    async claim(codeHash, customerId) {
      const card = cards.get(codeHash);
      if (!card || card.status !== "active") return null;
      card.status = "redeemed";
      const balance = (balances.get(customerId) ?? 0) + card.amountCents;
      balances.set(customerId, balance);
      return { amountCents: card.amountCents, balanceCents: balance };
    },
  };
  return { cards, balances, store };
}

describe("balance card redemption", () => {
  it("redeems an active card and credits the balance once", async () => {
    const { cards, store } = fakeStore();
    const code = generateCardCode();
    cards.set(hashCardCode(normalizeCardCode(code)!), {
      amountCents: 1000,
      status: "active",
    });
    const result = await redeemCardWithStore(store, 7, code.toLowerCase());
    expect(result).toEqual({ ok: true, amountCents: 1000, balanceCents: 1000 });
  });

  it("rejects double redemption, including concurrent submits", async () => {
    const { cards, balances, store } = fakeStore();
    const code = generateCardCode();
    cards.set(hashCardCode(normalizeCardCode(code)!), {
      amountCents: 500,
      status: "active",
    });
    const [a, b] = await Promise.all([
      redeemCardWithStore(store, 7, code),
      redeemCardWithStore(store, 7, code),
    ]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect(balances.get(7)).toBe(500); // credited exactly once
    const again = await redeemCardWithStore(store, 8, code);
    expect(again).toEqual({ ok: false });
    expect(balances.get(8)).toBeUndefined();
  });

  it("rejects cancelled and unknown codes identically", async () => {
    const { cards, store } = fakeStore();
    const code = generateCardCode();
    cards.set(hashCardCode(normalizeCardCode(code)!), {
      amountCents: 2500,
      status: "cancelled",
    });
    expect(await redeemCardWithStore(store, 7, code)).toEqual({ ok: false });
    expect(await redeemCardWithStore(store, 7, generateCardCode())).toEqual({
      ok: false,
    });
    expect(await redeemCardWithStore(store, 7, "not-a-code")).toEqual({
      ok: false,
    });
  });
});

describe("redeem failed-attempt limiter", () => {
  it("blocks after the failure budget and resets after the window", () => {
    const limiter = new FailedAttemptLimiter(5, 60_000);
    const t0 = 1_000_000;
    for (let i = 0; i < 4; i += 1) limiter.recordFailure("k", t0);
    expect(limiter.isBlocked("k", t0)).toBe(false);
    limiter.recordFailure("k", t0);
    expect(limiter.isBlocked("k", t0)).toBe(true);
    expect(limiter.isBlocked("other", t0)).toBe(false);
    expect(limiter.isBlocked("k", t0 + 60_001)).toBe(false);
  });

  it("clears failures on success", () => {
    const limiter = new FailedAttemptLimiter(2, 60_000);
    limiter.recordFailure("k");
    limiter.recordFailure("k");
    expect(limiter.isBlocked("k")).toBe(true);
    limiter.clear("k");
    expect(limiter.isBlocked("k")).toBe(false);
  });
});
