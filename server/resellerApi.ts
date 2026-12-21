import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import {
  apiIdempotencyKeys,
  apiKeys,
  customerAccounts,
  orders,
  supplierProducts,
  type ApiKey,
  type CustomerAccount,
  type Order,
  type SupplierProduct,
} from "../drizzle/schema";
import {
  APP_STORE_SECTION,
  MAX_APP_POINTS,
  appPointsTotalCents,
  appPointsValue,
} from "@shared/points";
import { applyDiscount, isValidDiscountPercent, normalizeDiscountPercent } from "@shared/discount";
import { getDb, setCustomerDiscountPercent, updateSupplierOrder } from "./db";
import { dispatchFast4TopOrder } from "./fast4topWorker";

/**
 * Reseller API (API الوكلاء) — REST under /api/v1.
 *
 * - Keys belong to a customer/reseller account and spend its balance.
 *   Only the SHA-256 hash is stored; plaintext is shown once at generation.
 * - Order placement is one transaction: conditional balance deduction +
 *   order insert + idempotency record, so concurrent/duplicate submits
 *   deduct exactly once. Orders enter the same pipeline as web orders
 *   (Fast4Top dispatch, manual review on failure).
 * - Prices are always computed server-side from the catalog; the client
 *   never sends a price.
 */

export const API_KEY_PREFIX = "rsk_live_";
export const API_RATE_LIMIT_PER_MINUTE = 120;

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public messageAr: string,
    public messageEn: string
  ) {
    super(messageEn);
  }
}

const err = {
  unauthorized: () =>
    new ApiError(401, "invalid_api_key", "مفتاح API غير صالح أو ملغي", "Invalid or revoked API key"),
  rateLimited: () =>
    new ApiError(429, "rate_limited", "تجاوزت حد الطلبات، حاول بعد قليل", "Rate limit exceeded, retry shortly"),
  badRequest: (ar: string, en: string) => new ApiError(400, "bad_request", ar, en),
  notFound: (ar: string, en: string) => new ApiError(404, "not_found", ar, en),
  insufficient: () =>
    new ApiError(402, "insufficient_balance", "رصيدك غير كافٍ لهذه العملية", "Insufficient balance"),
  conflict: () =>
    new ApiError(409, "idempotency_conflict", "مفتاح عدم التكرار مستخدم لطلب مختلف", "Idempotency-Key already used with a different request"),
  unavailable: () =>
    new ApiError(503, "service_unavailable", "الخدمة غير متاحة مؤقتًا", "Service temporarily unavailable"),
};

export function generateApiKey(): string {
  return API_KEY_PREFIX + randomBytes(32).toString("base64url");
}

export function hashApiKey(key: string): string {
  return createHash("sha256").update(key, "utf8").digest("hex");
}

export function apiKeyLast4(key: string): string {
  return key.slice(-4);
}

/** Fixed-window limiter; in-memory like the existing limiters. */
export class RateLimiter {
  private buckets = new Map<string, { count: number; resetAt: number }>();
  constructor(
    private limit = API_RATE_LIMIT_PER_MINUTE,
    private windowMs = 60_000
  ) {}
  /** Returns retry-after seconds when blocked, else null. */
  check(key: string, now = Date.now()): number | null {
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + this.windowMs });
      return null;
    }
    if (bucket.count >= this.limit) {
      return Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
    }
    bucket.count += 1;
    return null;
  }
}

/**
 * Server-side pricing, mirroring customer.directTopup exactly:
 * app-section products price by points, others by allowed quantities.
 */
export function priceSupplierOrder(
  product: Pick<
    SupplierProduct,
    "storeSection" | "quantity" | "quantityValues" | "points" | "sellingPriceCents" | "supplierPriceCents" | "markupPercent"
  >,
  quantityInput?: number
): { quantity: number; totalCents: number; isAppProduct: boolean } {
  const isAppProduct = product.storeSection === APP_STORE_SECTION;
  const baseQuantity = Number(product.quantity ?? 1);
  let quantity: number;
  let totalCents: number;

  if (isAppProduct) {
    quantity = quantityInput ?? appPointsValue(product);
    if (!Number.isSafeInteger(quantity) || quantity <= 0 || quantity > MAX_APP_POINTS) {
      throw err.badRequest("عدد النقاط غير صالح", "Invalid points quantity");
    }
    totalCents =
      quantity === appPointsValue(product)
        ? product.sellingPriceCents
        : appPointsTotalCents(product, quantity);
  } else {
    const allowedValues = Array.isArray(product.quantityValues)
      ? product.quantityValues.map(Number).filter((v) => Number.isSafeInteger(v) && v > 0)
      : null;
    const range =
      product.quantityValues && !Array.isArray(product.quantityValues)
        ? (product.quantityValues as { min?: number; max?: number })
        : null;
    quantity = quantityInput ?? baseQuantity;
    if (
      !Number.isSafeInteger(baseQuantity) || baseQuantity <= 0 ||
      !Number.isSafeInteger(quantity) || quantity <= 0 ||
      (allowedValues && allowedValues.length > 0 && !allowedValues.includes(quantity)) ||
      (range && (quantity < Number(range.min ?? baseQuantity) || quantity > Number(range.max ?? baseQuantity))) ||
      (!allowedValues?.length && !range && quantity !== baseQuantity)
    ) {
      throw err.badRequest("الكمية المطلوبة غير متاحة لهذا المنتج", "Quantity not available for this product");
    }
    totalCents = Math.round((product.sellingPriceCents * quantity) / baseQuantity);
  }

  if (!Number.isSafeInteger(totalCents) || totalCents <= 0 || totalCents > 10_000_000) {
    throw err.badRequest("تعذر حساب سعر الطلب", "Could not price this order");
  }
  return { quantity, totalCents, isAppProduct };
}

export interface PlaceOrderInput {
  apiKeyId: number;
  customer: CustomerAccount;
  product: SupplierProduct;
  quantity: number;
  /** Final charged amount after the reseller discount. */
  totalCents: number;
  originalTotalCents: number;
  discountPercent: number;
  discountCents: number;
  isAppProduct: boolean;
  targetId?: string;
  idempotencyKey?: string;
  requestHash: string;
}

export type PlaceOrderResult =
  | { ok: true; order: Order; balanceCents: number; replay: boolean }
  | { ok: false; reason: "insufficient" | "conflict" };

/** Store abstraction so order logic is unit-testable with a fake. */
export interface ResellerStore {
  findKeyByHash(keyHash: string): Promise<ApiKey | null>;
  touchKey(id: number): Promise<void>;
  getCustomer(id: number): Promise<CustomerAccount | null>;
  listProducts(): Promise<SupplierProduct[]>;
  getProduct(id: number): Promise<SupplierProduct | null>;
  placeOrder(input: PlaceOrderInput): Promise<PlaceOrderResult>;
  listOrders(customerId: number, limit: number, offset: number): Promise<Order[]>;
  getOrder(customerId: number, id: number): Promise<Order | null>;
}

export async function authenticateApiKey(
  store: ResellerStore,
  rawKey: string | undefined
): Promise<{ key: ApiKey; customer: CustomerAccount }> {
  if (!rawKey || !rawKey.startsWith(API_KEY_PREFIX) || rawKey.length < 20) {
    throw err.unauthorized();
  }
  const key = await store.findKeyByHash(hashApiKey(rawKey));
  if (!key || key.status !== "active") throw err.unauthorized();
  const customer = await store.getCustomer(key.customerId);
  if (!customer) throw err.unauthorized();
  return { key, customer };
}

export function publicProduct(p: SupplierProduct, discountPercent = 0) {
  const isAppProduct = p.storeSection === APP_STORE_SECTION;
  const priced = applyDiscount(p.sellingPriceCents, discountPercent);
  return {
    id: p.id,
    name: p.name,
    category: p.category,
    subcategory: p.subcategory,
    section: p.storeSection,
    // priceCents is what this reseller actually pays (after discount).
    priceCents: priced.finalCents,
    originalPriceCents: priced.originalCents,
    discountPercent: priced.discountPercent,
    currency: "USD",
    quantity: Number(p.quantity ?? 1),
    quantityValues: p.quantityValues ?? null,
    ...(isAppProduct ? { points: appPointsValue(p), pricing: "points" as const } : { pricing: "quantity" as const }),
    available: Boolean(p.available && p.approved && p.enabled),
    imageUrl: p.imageUrl,
  };
}

export function publicOrder(o: Order, balanceCents?: number) {
  let items: unknown = [];
  try { items = JSON.parse(o.items); } catch { items = []; }
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    status: o.executionStatus,
    paymentStatus: o.paymentStatus,
    supplierStatus: o.supplierStatus,
    totalCents: o.total,
    originalTotalCents: o.originalTotalCents ?? o.total,
    discountPercent: o.discountPercent ?? 0,
    discountCents: o.discountCents ?? 0,
    currency: "USD",
    items,
    playerId: o.playerId,
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
    ...(balanceCents !== undefined ? { balanceCents } : {}),
  };
}

export function requestHashOf(body: unknown): string {
  return createHash("sha256").update(JSON.stringify(body), "utf8").digest("hex");
}

export async function placeResellerOrder(
  store: ResellerStore,
  auth: { key: ApiKey; customer: CustomerAccount },
  body: { productId?: unknown; targetId?: unknown; playerId?: unknown; quantity?: unknown },
  idempotencyKey?: string
): Promise<{ order: Order; balanceCents: number; replay: boolean }> {
  const productId = Number(body.productId);
  if (!Number.isSafeInteger(productId) || productId <= 0) {
    throw err.badRequest("رقم المنتج غير صالح", "Invalid productId");
  }
  const targetRaw = body.targetId ?? body.playerId;
  const targetId = typeof targetRaw === "string" ? targetRaw.trim() : undefined;
  if (targetRaw !== undefined && (!targetId || targetId.length > 160)) {
    throw err.badRequest("معرّف اللاعب/الهدف غير صالح", "Invalid targetId");
  }
  const quantityInput =
    body.quantity === undefined ? undefined : Number(body.quantity);
  if (quantityInput !== undefined && !Number.isSafeInteger(quantityInput)) {
    throw err.badRequest("الكمية غير صالحة", "Invalid quantity");
  }
  if (idempotencyKey !== undefined && (idempotencyKey.length < 8 || idempotencyKey.length > 128)) {
    throw err.badRequest("مفتاح عدم التكرار غير صالح", "Invalid Idempotency-Key");
  }

  const product = await store.getProduct(productId);
  if (!product || !product.approved || !product.enabled || !product.available) {
    throw err.notFound("هذا المنتج غير متاح حاليًا", "Product not available");
  }
  const externalId = Number(product.externalId);
  if (!Number.isSafeInteger(externalId) || externalId <= 0) {
    throw err.badRequest("رقم المنتج لدى المورد غير صالح", "Invalid supplier product id");
  }

  const { quantity, totalCents: originalTotalCents, isAppProduct } = priceSupplierOrder(product, quantityInput);
  // Reseller discount from the account (owner-set); server-side only.
  const priced = applyDiscount(originalTotalCents, auth.customer.discountPercent);
  const requestHash = requestHashOf({ productId, targetId: targetId ?? null, quantity });

  const result = await store.placeOrder({
    apiKeyId: auth.key.id,
    customer: auth.customer,
    product,
    quantity,
    totalCents: priced.finalCents,
    originalTotalCents: priced.originalCents,
    discountPercent: priced.discountPercent,
    discountCents: priced.discountCents,
    isAppProduct,
    targetId,
    idempotencyKey,
    requestHash,
  });
  if (!result.ok) {
    throw result.reason === "insufficient" ? err.insufficient() : err.conflict();
  }
  return result;
}

// ============================ DB store ============================

async function requireDb() {
  const db = await getDb();
  if (!db) throw err.unavailable();
  return db;
}

export const dbResellerStore: ResellerStore = {
  async findKeyByHash(keyHash) {
    const db = await requireDb();
    const rows = await db.select().from(apiKeys).where(eq(apiKeys.keyHash, keyHash)).limit(1);
    return rows[0] ?? null;
  },
  async touchKey(id) {
    const db = await getDb();
    if (!db) return;
    await db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, id));
  },
  async getCustomer(id) {
    const db = await requireDb();
    const rows = await db.select().from(customerAccounts).where(eq(customerAccounts.id, id)).limit(1);
    return rows[0] ?? null;
  },
  async listProducts() {
    const db = await requireDb();
    return db
      .select()
      .from(supplierProducts)
      .where(
        and(
          eq(supplierProducts.ownerSelected, true),
          eq(supplierProducts.approved, true),
          eq(supplierProducts.enabled, true),
          eq(supplierProducts.available, true)
        )
      )
      .orderBy(desc(supplierProducts.createdAt));
  },
  async getProduct(id) {
    const db = await requireDb();
    const rows = await db.select().from(supplierProducts).where(eq(supplierProducts.id, id)).limit(1);
    return rows[0] ?? null;
  },
  async placeOrder(input) {
    const db = await requireDb();
    try {
      return await db.transaction(async (tx) => {
        if (input.idempotencyKey) {
          const existing = await tx
            .select()
            .from(apiIdempotencyKeys)
            .where(
              and(
                eq(apiIdempotencyKeys.apiKeyId, input.apiKeyId),
                eq(apiIdempotencyKeys.idempotencyKey, input.idempotencyKey)
              )
            )
            .limit(1);
          if (existing[0]) {
            if (existing[0].requestHash !== input.requestHash) {
              return { ok: false, reason: "conflict" } as const;
            }
            const orderRows = await tx.select().from(orders).where(eq(orders.id, existing[0].orderId)).limit(1);
            const custRows = await tx.select().from(customerAccounts).where(eq(customerAccounts.id, input.customer.id)).limit(1);
            return { ok: true, order: orderRows[0], balanceCents: custRows[0]?.balanceCents ?? 0, replay: true } as const;
          }
        }

        const spent = await tx
          .update(customerAccounts)
          .set({ balanceCents: sql`${customerAccounts.balanceCents} - ${input.totalCents}` })
          .where(
            and(
              eq(customerAccounts.id, input.customer.id),
              gte(customerAccounts.balanceCents, input.totalCents)
            )
          );
        if (Number(spent[0].affectedRows ?? 0) === 0) {
          return { ok: false, reason: "insufficient" } as const;
        }

        const orderNumber = `TS-API-${Date.now()}-${randomBytes(3).toString("hex")}`;
        await tx.insert(orders).values({
          customerId: input.customer.id,
          orderNumber,
          items: JSON.stringify([
            {
              id: -input.product.id,
              supplierProductId: Number(input.product.externalId),
              name: input.product.name,
              category: input.product.category || "شحن رقمي",
              targetId: input.targetId || undefined,
              quantity: input.quantity,
              ...(input.isAppProduct ? { points: input.quantity } : {}),
              price: input.totalCents,
              originalPrice: input.originalTotalCents,
              discountPercent: input.discountPercent,
              discountCents: input.discountCents,
              digital: true,
              viaApi: true,
            },
          ]),
          total: input.totalCents,
          originalTotalCents: input.originalTotalCents,
          discountPercent: input.discountPercent,
          discountCents: input.discountCents,
          customerName: input.customer.displayName,
          phone: input.customer.phone || "غير مضاف",
          playerId: input.targetId || null,
          paymentMethod: "other",
          paymentStatus: "confirmed",
          executionStatus: "pending",
          supplierOrderUuid: randomUUID(),
          supplierStatus: "sending",
          supplierAttempts: 0,
        });
        const orderRows = await tx.select().from(orders).where(eq(orders.orderNumber, orderNumber)).limit(1);
        const order = orderRows[0];

        if (input.idempotencyKey) {
          await tx.insert(apiIdempotencyKeys).values({
            apiKeyId: input.apiKeyId,
            idempotencyKey: input.idempotencyKey,
            requestHash: input.requestHash,
            orderId: order.id,
          });
        }
        const custRows = await tx.select().from(customerAccounts).where(eq(customerAccounts.id, input.customer.id)).limit(1);
        return { ok: true, order, balanceCents: custRows[0]?.balanceCents ?? 0, replay: false } as const;
      });
    } catch (error) {
      // Concurrent duplicate with same Idempotency-Key: unique constraint
      // rolled the loser back (balance restored); return the winner's order.
      if (input.idempotencyKey) {
        const existing = await db
          .select()
          .from(apiIdempotencyKeys)
          .where(
            and(
              eq(apiIdempotencyKeys.apiKeyId, input.apiKeyId),
              eq(apiIdempotencyKeys.idempotencyKey, input.idempotencyKey)
            )
          )
          .limit(1);
        if (existing[0]) {
          if (existing[0].requestHash !== input.requestHash) return { ok: false, reason: "conflict" };
          const orderRows = await db.select().from(orders).where(eq(orders.id, existing[0].orderId)).limit(1);
          const custRows = await db.select().from(customerAccounts).where(eq(customerAccounts.id, input.customer.id)).limit(1);
          if (orderRows[0]) {
            return { ok: true, order: orderRows[0], balanceCents: custRows[0]?.balanceCents ?? 0, replay: true };
          }
        }
      }
      throw error;
    }
  },
  async listOrders(customerId, limit, offset) {
    const db = await requireDb();
    return db
      .select()
      .from(orders)
      .where(eq(orders.customerId, customerId))
      .orderBy(desc(orders.createdAt))
      .limit(limit)
      .offset(offset);
  },
  async getOrder(customerId, id) {
    const db = await requireDb();
    const rows = await db
      .select()
      .from(orders)
      .where(and(eq(orders.id, id), eq(orders.customerId, customerId)))
      .limit(1);
    return rows[0] ?? null;
  },
};

// ============================ Admin key management ============================

export async function generateResellerApiKey(input: { customerId: number; name: string }) {
  const db = await requireDb();
  const cust = await db.select().from(customerAccounts).where(eq(customerAccounts.id, input.customerId)).limit(1);
  if (!cust[0]) throw new Error("العميل غير موجود");
  const key = generateApiKey();
  await db.insert(apiKeys).values({
    customerId: input.customerId,
    name: input.name,
    keyHash: hashApiKey(key),
    last4: apiKeyLast4(key),
  });
  const rows = await db.select().from(apiKeys).where(eq(apiKeys.keyHash, hashApiKey(key))).limit(1);
  return { id: rows[0].id, key, last4: rows[0].last4, customerId: input.customerId, name: input.name };
}

export async function listResellerApiKeys() {
  const db = await requireDb();
  const rows = await db
    .select({
      id: apiKeys.id,
      name: apiKeys.name,
      last4: apiKeys.last4,
      status: apiKeys.status,
      createdAt: apiKeys.createdAt,
      lastUsedAt: apiKeys.lastUsedAt,
      revokedAt: apiKeys.revokedAt,
      customerId: apiKeys.customerId,
      customerName: customerAccounts.displayName,
      customerEmail: customerAccounts.email,
      balanceCents: customerAccounts.balanceCents,
      discountPercent: customerAccounts.discountPercent,
    })
    .from(apiKeys)
    .innerJoin(customerAccounts, eq(apiKeys.customerId, customerAccounts.id))
    .orderBy(desc(apiKeys.createdAt));
  return rows;
}

export async function revokeResellerApiKey(id: number) {
  const db = await requireDb();
  const result = await db
    .update(apiKeys)
    .set({ status: "revoked", revokedAt: new Date() })
    .where(and(eq(apiKeys.id, id), eq(apiKeys.status, "active")));
  return Number(result[0].affectedRows ?? 0) > 0;
}

/** Owner sets a reseller's discount percent (0-50, integer). */
export async function setResellerDiscount(customerId: number, discountPercent: number) {
  if (!isValidDiscountPercent(discountPercent)) {
    throw new Error("نسبة الخصم يجب أن تكون عددًا صحيحًا بين 0 و50");
  }
  const customer = await setCustomerDiscountPercent(customerId, discountPercent);
  if (!customer) throw new Error("العميل غير موجود");
  return { customerId, discountPercent: normalizeDiscountPercent(customer.discountPercent) };
}

// ============================ Express router ============================

function sendError(res: Response, error: unknown) {
  if (error instanceof ApiError) {
    return res.status(error.status).json({
      error: { code: error.code, message: error.messageEn, messageAr: error.messageAr },
    });
  }
  console.error("[ResellerAPI]", error);
  const e = err.unavailable();
  return res.status(e.status).json({
    error: { code: e.code, message: e.messageEn, messageAr: e.messageAr },
  });
}

export function createResellerApiRouter(store: ResellerStore = dbResellerStore) {
  const router = Router();
  const keyLimiter = new RateLimiter(API_RATE_LIMIT_PER_MINUTE, 60_000);
  const ipLimiter = new RateLimiter(60, 60_000);

  const auth = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const header = req.header("authorization") || "";
      const rawKey =
        (header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : undefined) ||
        req.header("x-api-key") ||
        undefined;
      if (!rawKey) {
        const retry = ipLimiter.check(req.ip || "unknown");
        if (retry) { res.setHeader("Retry-After", String(retry)); throw err.rateLimited(); }
      }
      const result = await authenticateApiKey(store, rawKey);
      const retry = keyLimiter.check(`key:${result.key.id}`);
      res.setHeader("X-RateLimit-Limit", String(API_RATE_LIMIT_PER_MINUTE));
      if (retry) { res.setHeader("Retry-After", String(retry)); throw err.rateLimited(); }
      (req as Request & { resellerAuth?: typeof result }).resellerAuth = result;
      void store.touchKey(result.key.id).catch(() => undefined);
      next();
    } catch (error) {
      sendError(res, error);
    }
  };
  const getAuth = (req: Request) =>
    (req as Request & { resellerAuth: { key: ApiKey; customer: CustomerAccount } }).resellerAuth;

  router.get("/products", auth, async (req, res) => {
    try {
      const { customer } = getAuth(req);
      const fresh = (await store.getCustomer(customer.id)) ?? customer;
      const discountPercent = normalizeDiscountPercent(fresh.discountPercent);
      const products = await store.listProducts();
      res.json({ data: products.map((p) => publicProduct(p, discountPercent)), discountPercent });
    } catch (error) { sendError(res, error); }
  });

  router.get("/balance", auth, async (req, res) => {
    try {
      const { customer } = getAuth(req);
      const fresh = (await store.getCustomer(customer.id)) ?? customer;
      res.json({
        data: {
          customerId: fresh.id,
          name: fresh.displayName,
          balanceCents: fresh.balanceCents,
          discountPercent: normalizeDiscountPercent(fresh.discountPercent),
          currency: "USD",
        },
      });
    } catch (error) { sendError(res, error); }
  });

  router.post("/orders", auth, async (req, res) => {
    try {
      const authResult = getAuth(req);
      const { order, balanceCents, replay } = await placeResellerOrder(
        store,
        authResult,
        (req.body ?? {}) as Record<string, unknown>,
        req.header("idempotency-key") || undefined
      );
      if (!replay) {
        // Same pipeline as web orders; failure leaves it for owner review.
        try {
          await dispatchFast4TopOrder(order);
        } catch (error) {
          console.error("[ResellerAPI] Dispatch failed:", error instanceof Error ? error.message : error);
          try {
            await updateSupplierOrder(order.id, {
              supplierStatus: "review",
              executionStatus: "manual_processing",
              supplierLastError: error instanceof Error ? error.message : "تعذر تحديد نتيجة إرسال الطلب",
              ownerNote: "طلب API يحتاج مراجعة المالك لدى Fast4Top قبل أي إجراء",
            });
          } catch { /* owner sees pending order in dashboard */ }
        }
      }
      const fresh = replay ? order : ((await store.getOrder(authResult.customer.id, order.id)) ?? order);
      res.status(replay ? 200 : 201).json({ data: publicOrder(fresh, balanceCents), replay });
    } catch (error) { sendError(res, error); }
  });

  router.get("/orders", auth, async (req, res) => {
    try {
      const { customer } = getAuth(req);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
      const offset = Math.max(0, Number(req.query.offset) || 0);
      const rows = await store.listOrders(customer.id, limit, offset);
      res.json({ data: rows.map((o) => publicOrder(o)), limit, offset });
    } catch (error) { sendError(res, error); }
  });

  router.get("/orders/:id", auth, async (req, res) => {
    try {
      const { customer } = getAuth(req);
      const id = Number(req.params.id);
      if (!Number.isSafeInteger(id) || id <= 0) throw err.badRequest("رقم الطلب غير صالح", "Invalid order id");
      const order = await store.getOrder(customer.id, id);
      if (!order) throw err.notFound("الطلب غير موجود", "Order not found");
      res.json({ data: publicOrder(order) });
    } catch (error) { sendError(res, error); }
  });

  router.use((_req, res) => {
    const e = err.notFound("المسار غير موجود", "Route not found");
    res.status(e.status).json({ error: { code: e.code, message: e.messageEn, messageAr: e.messageAr } });
  });

  return router;
}
