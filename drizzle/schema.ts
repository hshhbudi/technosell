import {
  boolean,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  mediumtext,
  text,
  timestamp,
  varchar,
  uniqueIndex,
  index,
} from "drizzle-orm/mysql-core";

/**
 * Core user table
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Customer accounts
 */
export const customerAccounts = mysqlTable("customer_accounts", {
  id: int("id").autoincrement().primaryKey(),
  displayName: varchar("displayName", { length: 120 }).notNull(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  passwordHash: varchar("passwordHash", { length: 255 }).notNull(),
  phone: varchar("phone", { length: 40 }),
  freeFireId: varchar("freeFireId", { length: 120 }),
  pubgId: varchar("pubgId", { length: 120 }),
  pubgServerId: varchar("pubgServerId", { length: 120 }),
  takaId: varchar("takaId", { length: 120 }),
  bigoId: varchar("bigoId", { length: 120 }),
  balanceCents: int("balanceCents").default(0).notNull(),
  // Reseller discount percent (0-50), set by owner; 0 = normal prices.
  discountPercent: int("discountPercent").default(0).notNull(),
  referralCode: varchar("referralCode", { length: 24 }).unique(),
  referredByCustomerId: int("referredByCustomerId"),
  lifetimeTopupCents: int("lifetimeTopupCents").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type CustomerAccount = typeof customerAccounts.$inferSelect;
export type InsertCustomerAccount = typeof customerAccounts.$inferInsert;

export const referralRewards = mysqlTable("referral_rewards", {
  id: int("id").autoincrement().primaryKey(),
  referrerCustomerId: int("referrerCustomerId").notNull(),
  referredCustomerId: int("referredCustomerId").notNull().unique(),
  qualifyingOrderId: int("qualifyingOrderId").notNull().unique(),
  rewardCents: int("rewardCents").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const wheelSpins = mysqlTable("wheel_spins", {
  id: int("id").autoincrement().primaryKey(),
  customerId: int("customerId").notNull(),
  triggerOrderId: int("triggerOrderId").notNull(),
  thresholdNumber: int("thresholdNumber").notNull(),
  discountPercent: int("discountPercent"),
  discountCategory: varchar("discountCategory", { length: 24 }),
  status: mysqlEnum("status", ["available", "used"]).notNull().default("available"),
  usedOrderId: int("usedOrderId"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  spunAt: timestamp("spunAt"),
}, (table) => ({
  customerThresholdUnique: uniqueIndex("wheel_customer_threshold_unique").on(table.customerId, table.thresholdNumber),
}));

export type ReferralReward = typeof referralRewards.$inferSelect;
export type WheelSpin = typeof wheelSpins.$inferSelect;

/**
 * Manual store products
 * This table remains unchanged.
 */
export const products = mysqlTable("products", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 180 }).notNull(),
  category: varchar("category", { length: 80 }).notNull(),
  description: text("description"),
  price: int("price").notNull(),
  priceTry: int("priceTry"),
  priceUsdCents: int("priceUsdCents"),
  oldPrice: int("oldPrice"),
  stock: int("stock").notNull().default(0),
  isDigital: boolean("isDigital").notNull().default(false),
  tag: varchar("tag", { length: 60 }),
  imageUrl: varchar("imageUrl", { length: 500 }),
  fulfillmentUrl: varchar("fulfillmentUrl", { length: 500 }),
  isActive: boolean("isActive").notNull().default(true),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Product = typeof products.$inferSelect;
export type InsertProduct = typeof products.$inferInsert;

/**
 * Orders
 * Existing supplier order fields are preserved.
 */
export const orders = mysqlTable("orders", {
  id: int("id").autoincrement().primaryKey(),
  customerId: int("customerId"),
  orderNumber: varchar("orderNumber", { length: 32 }).notNull().unique(),
  items: text("items").notNull(),
  total: int("total").notNull(),
  // Reseller-discount snapshot at order time (owner margin visibility).
  originalTotalCents: int("originalTotalCents"),
  discountPercent: int("discountPercent").default(0).notNull(),
  discountCents: int("discountCents").default(0).notNull(),
  customerName: varchar("customerName", { length: 160 }).notNull(),
  phone: varchar("phone", { length: 40 }).notNull(),
  playerId: varchar("playerId", { length: 120 }),
  serverId: varchar("serverId", { length: 120 }),
  paymentMethod: mysqlEnum("paymentMethod", ["shamcash", "other"])
    .notNull()
    .default("shamcash"),
  paymentReference: varchar("paymentReference", { length: 160 }),
  paymentProofUrl: varchar("paymentProofUrl", { length: 600 }),
  paymentStatus: mysqlEnum("paymentStatus", ["pending", "confirmed", "rejected"])
    .notNull()
    .default("pending"),
  executionStatus: mysqlEnum("executionStatus", [
    "pending",
    "manual_processing",
    "completed",
    "failed",
  ])
    .notNull()
    .default("pending"),
  ownerNote: text("ownerNote"),
  supplierOrderUuid: varchar("supplierOrderUuid", { length: 36 }),
  supplierOrderId: varchar("supplierOrderId", { length: 100 }),
  supplierStatus: varchar("supplierStatus", { length: 32 }),
  supplierAttempts: int("supplierAttempts").notNull().default(0),
  supplierLastError: text("supplierLastError"),
  supplierRefunded: boolean("supplierRefunded").notNull().default(false),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Order = typeof orders.$inferSelect;
export type InsertOrder = typeof orders.$inferInsert;

/**
 * Fast4Top supplier products
 * Separate from manually managed store products.
 */
export const supplierProducts = mysqlTable(
  "supplier_products",
  {
    id: int("id").autoincrement().primaryKey(),

    externalId: varchar("externalId", { length: 100 }).notNull(),

    name: varchar("name", { length: 255 }).notNull(),
    category: varchar("category", { length: 100 }),
    subcategory: varchar("subcategory", { length: 100 }),
    storeSection: varchar("storeSection", { length: 50 }),

    // Original supplier price in USD cents
    supplierPriceCents: int("supplierPriceCents").notNull(),

    // Editable profit percentage; default is 8%
    markupPercent: int("markupPercent").notNull().default(8),

    // Final customer selling price in USD cents
    sellingPriceCents: int("sellingPriceCents").notNull(),

    quantity: int("quantity").default(1),

    quantityValues: json("quantityValues"),

    // App products only: owner-controlled points count.
    // Null keeps Fast4Top's minimum quantity as the default points value.
    points: int("points"),

    requires: json("requires"),

    productType: varchar("productType", { length: 100 }),

    imageUrl: text("imageUrl"),
    description: text("description"),

    available: boolean("available").notNull().default(true),

    // Owner approval and visibility are separate controls
    approved: boolean("approved").notNull().default(false),
    enabled: boolean("enabled").notNull().default(false),
    ownerSelected: boolean("ownerSelected").notNull().default(false),

    createdAt: timestamp("createdAt").defaultNow().notNull(),

    updatedAt: timestamp("updatedAt")
      .defaultNow()
      .onUpdateNow()
      .notNull(),
  },
  (table) => ({
    externalIdUnique: uniqueIndex("supplier_products_external_id_unique").on(
      table.externalId
    ),
  })
);

export const supplierCategories = mysqlTable("supplier_categories", {
  id: int("id").autoincrement().primaryKey(),
  sourceName: varchar("sourceName", { length: 255 }).notNull().unique(),
  displayName: varchar("displayName", { length: 255 }).notNull(),
  imageUrl: text("imageUrl"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type SupplierCategory = typeof supplierCategories.$inferSelect;

export type SupplierProduct = typeof supplierProducts.$inferSelect;
export type InsertSupplierProduct = typeof supplierProducts.$inferInsert;


/**
 * Persistent uploads stored in the existing MySQL database.
 * This replaces the retired Manus/Forge object storage dependency.
 */
export const mediaFiles = mysqlTable("media_files", {
  id: int("id").autoincrement().primaryKey(),
  storageKey: varchar("storageKey", { length: 255 }).notNull().unique(),
  contentType: varchar("contentType", { length: 100 }).notNull(),
  dataBase64: mediumtext("dataBase64").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type MediaFile = typeof mediaFiles.$inferSelect;

/**
 * Balance / gift cards (بطاقات الرصيد).
 * Only the SHA-256 hash of a card code is stored; the plaintext code is
 * returned once at generation time for printing and never persisted.
 */
export const balanceCardBatches = mysqlTable("balance_card_batches", {
  id: int("id").autoincrement().primaryKey(),
  label: varchar("label", { length: 120 }).notNull(),
  amountCents: int("amountCents").notNull(),
  quantity: int("quantity").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const balanceCards = mysqlTable(
  "balance_cards",
  {
    id: int("id").autoincrement().primaryKey(),
    codeHash: varchar("codeHash", { length: 64 }).notNull().unique(),
    last4: varchar("last4", { length: 4 }).notNull(),
    amountCents: int("amountCents").notNull(),
    status: mysqlEnum("status", ["active", "redeemed", "cancelled"])
      .notNull()
      .default("active"),
    batchId: int("batchId").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    redeemedByCustomerId: int("redeemedByCustomerId"),
    redeemedAt: timestamp("redeemedAt"),
    cancelledAt: timestamp("cancelledAt"),
  },
  (table) => ({
    statusIndex: index("balance_cards_status_idx").on(table.status),
    batchIndex: index("balance_cards_batch_idx").on(table.batchId),
    last4Index: index("balance_cards_last4_idx").on(table.last4),
  })
);

export type BalanceCardBatch = typeof balanceCardBatches.$inferSelect;
export type BalanceCard = typeof balanceCards.$inferSelect;

/**
 * Reseller API keys (API الوكلاء).
 * A key belongs to a customer/reseller account and spends that account's
 * balance. Only the SHA-256 hash is stored; plaintext is shown once.
 */
export const apiKeys = mysqlTable(
  "api_keys",
  {
    id: int("id").autoincrement().primaryKey(),
    customerId: int("customerId").notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    keyHash: varchar("keyHash", { length: 64 }).notNull().unique(),
    last4: varchar("last4", { length: 4 }).notNull(),
    status: mysqlEnum("status", ["active", "revoked"])
      .notNull()
      .default("active"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    lastUsedAt: timestamp("lastUsedAt"),
    revokedAt: timestamp("revokedAt"),
  },
  (table) => ({
    customerIndex: index("api_keys_customer_idx").on(table.customerId),
    statusIndex: index("api_keys_status_idx").on(table.status),
  })
);

export type ApiKey = typeof apiKeys.$inferSelect;

/** Idempotency records for POST /api/v1/orders (one order per key+key). */
export const apiIdempotencyKeys = mysqlTable(
  "api_idempotency_keys",
  {
    id: int("id").autoincrement().primaryKey(),
    apiKeyId: int("apiKeyId").notNull(),
    idempotencyKey: varchar("idempotencyKey", { length: 128 }).notNull(),
    requestHash: varchar("requestHash", { length: 64 }).notNull(),
    orderId: int("orderId").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => ({
    keyIdemUnique: uniqueIndex("api_idem_key_unique").on(
      table.apiKeyId,
      table.idempotencyKey
    ),
  })
);

export type ApiIdempotencyKey = typeof apiIdempotencyKeys.$inferSelect;
