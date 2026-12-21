import { describe, expect, it } from "vitest";
import {
  ApiError,
  RateLimiter,
  authenticateApiKey,
  generateApiKey,
  hashApiKey,
  placeResellerOrder,
  priceSupplierOrder,
  type PlaceOrderInput,
  type ResellerStore,
} from "./resellerApi";
import type { ApiKey, CustomerAccount, Order, SupplierProduct } from "../drizzle/schema";

const customer = {
  id: 7,
  displayName: "وكيل تجريبي",
  email: "agent@example.com",
  phone: "0900000000",
  balanceCents: 1000,
} as CustomerAccount;

const product = {
  id: 42,
  externalId: "9001",
  name: "3850 UC",
  category: "شحن ألعاب",
  subcategory: "PUBG",
  storeSection: "الألعاب",
  supplierPriceCents: 4000,
  markupPercent: 8,
  sellingPriceCents: 4320,
  quantity: 3850,
  quantityValues: null,
  points: null,
  available: true,
  approved: true,
  enabled: true,
  ownerSelected: true,
  imageUrl: null,
} as unknown as SupplierProduct;

function makeStore(balanceCents = 1000, discountPercent = 0) {
  const rawKey = generateApiKey();
  const key = {
    id: 3,
    customerId: customer.id,
    name: "مفتاح وكيل",
    keyHash: hashApiKey(rawKey),
    last4: rawKey.slice(-4),
    status: "active",
  } as ApiKey;
  const state = {
    balanceCents,
    orders: [] as Order[],
    idem: new Map<string, { requestHash: string; order: Order }>(),
    key,
    lastInput: null as PlaceOrderInput | null,
  };
  const store: ResellerStore = {
    async findKeyByHash(hash) {
      return hash === key.keyHash ? state.key : null;
    },
    async touchKey() {},
    async getCustomer(id) {
      return id === customer.id ? { ...customer, balanceCents: state.balanceCents, discountPercent } : null;
    },
    async listProducts() { return [product]; },
    async getProduct(id) { return id === product.id ? product : null; },
    async placeOrder(input: PlaceOrderInput) {
      state.lastInput = input;
      // Mirrors the DB transaction: idempotency check, conditional
      // deduction and order insert happen as one atomic step.
      if (input.idempotencyKey) {
        const existing = state.idem.get(`${input.apiKeyId}:${input.idempotencyKey}`);
        if (existing) {
          if (existing.requestHash !== input.requestHash) return { ok: false, reason: "conflict" } as const;
          return { ok: true, order: existing.order, balanceCents: state.balanceCents, replay: true } as const;
        }
      }
      if (state.balanceCents < input.totalCents) return { ok: false, reason: "insufficient" } as const;
      state.balanceCents -= input.totalCents;
      const order = {
        id: state.orders.length + 1,
        customerId: customer.id,
        orderNumber: `TS-API-${state.orders.length + 1}`,
        items: "[]",
        total: input.totalCents,
        paymentStatus: "confirmed",
        executionStatus: "pending",
        supplierStatus: "sending",
        playerId: input.targetId ?? null,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as unknown as Order;
      state.orders.push(order);
      if (input.idempotencyKey) {
        state.idem.set(`${input.apiKeyId}:${input.idempotencyKey}`, { requestHash: input.requestHash, order });
      }
      return { ok: true, order, balanceCents: state.balanceCents, replay: false } as const;
    },
    async listOrders() { return state.orders; },
    async getOrder(_customerId, id) {
      return state.orders.find((o) => o.id === id) ?? null;
    },
  };
  return { store, state, rawKey };
}

describe("reseller API keys", () => {
  it("generates prefixed high-entropy keys, hashed at rest", () => {
    const a = generateApiKey();
    const b = generateApiKey();
    expect(a.startsWith("rsk_live_")).toBe(true);
    expect(a.length).toBeGreaterThan(40);
    expect(a).not.toBe(b);
    expect(hashApiKey(a)).toHaveLength(64);
    expect(hashApiKey(a)).not.toContain(a);
  });

  it("authenticates a valid key and rejects wrong/revoked keys", async () => {
    const { store, state, rawKey } = makeStore();
    const auth = await authenticateApiKey(store, rawKey);
    expect(auth.customer.id).toBe(customer.id);

    await expect(authenticateApiKey(store, generateApiKey())).rejects.toMatchObject({
      status: 401, code: "invalid_api_key",
    });
    await expect(authenticateApiKey(store, undefined)).rejects.toBeInstanceOf(ApiError);

    state.key = { ...state.key, status: "revoked" };
    await expect(authenticateApiKey(store, rawKey)).rejects.toMatchObject({ status: 401 });
  });

  it("rate limits per key", () => {
    const limiter = new RateLimiter(3, 60_000);
    expect(limiter.check("k", 0)).toBeNull();
    expect(limiter.check("k", 1)).toBeNull();
    expect(limiter.check("k", 2)).toBeNull();
    expect(limiter.check("k", 3)).toBeGreaterThan(0);
    expect(limiter.check("other", 3)).toBeNull();
    expect(limiter.check("k", 61_000)).toBeNull();
  });
});

describe("reseller order pricing", () => {
  it("prices fixed-quantity products server-side", () => {
    expect(priceSupplierOrder(product)).toEqual({
      quantity: 3850, totalCents: 4320, isAppProduct: false,
    });
    expect(() => priceSupplierOrder(product, 100)).toThrowError(ApiError);
  });

  it("prices app products by points", () => {
    const app = {
      ...product,
      storeSection: "التطبيقات",
      quantity: 1000,
      points: 1000,
      supplierPriceCents: 900,
      sellingPriceCents: 972,
    } as SupplierProduct;
    expect(priceSupplierOrder(app, 2000).totalCents).toBe(1944);
  });
});

describe("reseller order placement", () => {
  it("deducts balance once and replays idempotent retries", async () => {
    const { store, state, rawKey } = makeStore(10_000);
    const auth = await authenticateApiKey(store, rawKey);
    const body = { productId: product.id, targetId: "player-123" };

    const first = await placeResellerOrder(store, auth, body, "order-key-0001");
    expect(first.replay).toBe(false);
    expect(first.balanceCents).toBe(10_000 - 4320);

    const retry = await placeResellerOrder(store, auth, body, "order-key-0001");
    expect(retry.replay).toBe(true);
    expect(retry.order.id).toBe(first.order.id);
    expect(state.balanceCents).toBe(10_000 - 4320);
    expect(state.orders).toHaveLength(1);
  });

  it("rejects idempotency-key reuse with a different request", async () => {
    const { store, rawKey } = makeStore(10_000);
    const auth = await authenticateApiKey(store, rawKey);
    await placeResellerOrder(store, auth, { productId: product.id, targetId: "a" }, "order-key-0002");
    await expect(
      placeResellerOrder(store, auth, { productId: product.id, targetId: "b" }, "order-key-0002")
    ).rejects.toMatchObject({ status: 409, code: "idempotency_conflict" });
  });

  it("rejects insufficient balance without creating an order", async () => {
    const { store, state, rawKey } = makeStore(100);
    const auth = await authenticateApiKey(store, rawKey);
    await expect(
      placeResellerOrder(store, auth, { productId: product.id, targetId: "p1" }, "order-key-0003")
    ).rejects.toMatchObject({ status: 402, code: "insufficient_balance" });
    expect(state.balanceCents).toBe(100);
    expect(state.orders).toHaveLength(0);
  });

  it("charges the discounted price and snapshots the discount", async () => {
    const { store, state, rawKey } = makeStore(10_000, 5);
    const auth = await authenticateApiKey(store, rawKey);
    const { order, balanceCents } = await placeResellerOrder(
      store, auth, { productId: product.id, targetId: "p1" }, "order-key-disc1"
    );
    // 4320 at 5% = 4104
    expect(order.total).toBe(4104);
    expect(balanceCents).toBe(10_000 - 4104);
    expect(state.lastInput?.originalTotalCents).toBe(4320);
    expect(state.lastInput?.discountPercent).toBe(5);
    expect(state.lastInput?.discountCents).toBe(216);
  });

  it("0% discount charges the normal price", async () => {
    const { store, state, rawKey } = makeStore(10_000, 0);
    const auth = await authenticateApiKey(store, rawKey);
    const { order } = await placeResellerOrder(
      store, auth, { productId: product.id, targetId: "p1" }, "order-key-disc2"
    );
    expect(order.total).toBe(4320);
    expect(state.lastInput?.discountCents).toBe(0);
  });

  it("insufficient balance is judged after discount", async () => {
    // Balance covers discounted 4104 but not original 4320 -> succeeds.
    const ok = makeStore(4200, 5);
    const okAuth = await authenticateApiKey(ok.store, ok.rawKey);
    const placed = await placeResellerOrder(
      ok.store, okAuth, { productId: product.id, targetId: "p1" }, "order-key-disc3"
    );
    expect(placed.balanceCents).toBe(4200 - 4104);

    // Balance below even the discounted price -> 402, no order.
    const low = makeStore(4000, 5);
    const lowAuth = await authenticateApiKey(low.store, low.rawKey);
    await expect(
      placeResellerOrder(low.store, lowAuth, { productId: product.id, targetId: "p1" }, "order-key-disc4")
    ).rejects.toMatchObject({ status: 402, code: "insufficient_balance" });
    expect(low.state.orders).toHaveLength(0);
    expect(low.state.balanceCents).toBe(4000);
  });

  it("rejects unavailable products", async () => {
    const { store, rawKey } = makeStore(10_000);
    const auth = await authenticateApiKey(store, rawKey);
    await expect(
      placeResellerOrder(store, auth, { productId: 9999 }, "order-key-0004")
    ).rejects.toMatchObject({ status: 404 });
  });
});
