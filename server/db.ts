
import { and, desc, eq, gte, isNull, or, sql } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { drizzle } from "drizzle-orm/mysql2";
import {
  InsertCustomerAccount,
  InsertOrder,
  InsertProduct,
  InsertUser,
  customerAccounts,
  orders,
  products,
  users,
  supplierProducts,
  supplierCategories,
  mediaFiles,
  referralRewards,
  wheelSpins,
} from "../drizzle/schema";
import { ENV } from "./_core/env";
import {
  APP_STORE_SECTION,
  MAX_APP_POINTS,
  appPointsTotalCents,
} from "@shared/points";

let _db: ReturnType<typeof drizzle> | null = null;

// Database connection
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

// ===============================
// DATABASE-BACKED MEDIA STORAGE
// ===============================

export async function saveStoredMedia(input: {
  storageKey: string;
  contentType: string;
  dataBase64: string;
}): Promise<void> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.insert(mediaFiles).values(input);
}

export async function getStoredMedia(storageKey: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db
    .select({
      contentType: mediaFiles.contentType,
      dataBase64: mediaFiles.dataBase64,
    })
    .from(mediaFiles)
    .where(eq(mediaFiles.storageKey, storageKey))
    .limit(1);
  return rows[0] ?? null;
}

// ===============================
// USERS
// ===============================

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  try {
    const values: InsertUser = { openId: user.openId };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }

    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = "admin";
      updateSet.role = "admin";
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db
    .select()
    .from(users)
    .where(eq(users.openId, openId))
    .limit(1);

  return result[0];
}

export async function getUserByEmail(email: string) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db
    .select()
    .from(users)
    .where(eq(users.email, email.toLowerCase()))
    .limit(1);

  return result[0];
}

export async function transferOwnership(
  currentOpenId: string,
  newOwnerEmail: string
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const target = await getUserByEmail(newOwnerEmail);
  if (!target) {
    return { transferred: false, reason: "target_not_found" as const };
  }

  if (target.openId === currentOpenId) {
    return { transferred: false, reason: "same_account" as const };
  }

  await db
    .update(users)
    .set({ role: "user" })
    .where(eq(users.openId, currentOpenId));

  await db
    .update(users)
    .set({ role: "admin" })
    .where(eq(users.openId, target.openId));

  return { transferred: true, targetEmail: target.email };
}

export async function claimFirstAdmin(openId: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const admins = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.role, "admin"))
    .limit(1);

  if (admins.length > 0) return false;

  await db
    .update(users)
    .set({ role: "admin" })
    .where(eq(users.openId, openId));

  return true;
}

export async function grantAdminByEmail(email: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const target = await getUserByEmail(email);
  if (!target) {
    return { granted: false, reason: "target_not_found" as const };
  }

  await db
    .update(users)
    .set({ role: "admin" })
    .where(eq(users.openId, target.openId));

  return { granted: true, targetEmail: target.email };
}

// ===============================
// CUSTOMERS
// ===============================

export async function getCustomerByEmail(email: string) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db
    .select()
    .from(customerAccounts)
    .where(eq(customerAccounts.email, email.toLowerCase()))
    .limit(1);

  return result[0];
}

export async function getCustomerById(id: number) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db
    .select()
    .from(customerAccounts)
    .where(eq(customerAccounts.id, id))
    .limit(1);

  return result[0];
}

export async function listCustomerBalances() {
  const db = await getDb();
  if (!db) return [];

  return db.select({
    id: customerAccounts.id,
    displayName: customerAccounts.displayName,
    email: customerAccounts.email,
    phone: customerAccounts.phone,
    balanceCents: customerAccounts.balanceCents,
    discountPercent: customerAccounts.discountPercent,
    lifetimeTopupCents: customerAccounts.lifetimeTopupCents,
    createdAt: customerAccounts.createdAt,
  }).from(customerAccounts).orderBy(desc(customerAccounts.createdAt));
}

/** Owner sets a reseller discount percent (validated 0-50 by caller). */
export async function setCustomerDiscountPercent(customerId: number, discountPercent: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const result = await db.update(customerAccounts)
    .set({ discountPercent })
    .where(eq(customerAccounts.id, customerId));
  if (Number(result[0].affectedRows ?? 0) === 0) {
    // MySQL reports 0 affected rows when the value is unchanged too;
    // confirm the customer exists before treating it as missing.
    const existing = await getCustomerById(customerId);
    if (!existing) return undefined;
    return existing;
  }
  return getCustomerById(customerId);
}

export async function createCustomer(input: InsertCustomerAccount) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const result = await db
    .insert(customerAccounts)
    .values({
      ...input,
      email: input.email.toLowerCase(),
      referralCode: input.referralCode ?? `R${randomBytes(6).toString("hex").toUpperCase()}`,
    });

  const created = await db
    .select()
    .from(customerAccounts)
    .where(eq(customerAccounts.id, Number(result[0].insertId)))
    .limit(1);

  return created[0];
}


export async function getCustomerByReferralCode(code: string) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(customerAccounts)
    .where(eq(customerAccounts.referralCode, code.trim().toUpperCase())).limit(1);
  return rows[0];
}

export async function attachCustomerReferral(customerId: number, referrerCustomerId: number) {
  const db = await getDb();
  if (!db || customerId === referrerCustomerId) return false;
  const result = await db.update(customerAccounts)
    .set({ referredByCustomerId: referrerCustomerId })
    .where(and(
      eq(customerAccounts.id, customerId),
      isNull(customerAccounts.referredByCustomerId),
      eq(customerAccounts.lifetimeTopupCents, 0),
    ));
  return Number(result[0].affectedRows ?? 0) > 0;
}

export async function getCustomerRewards(customerId: number) {
  const db = await getDb();
  if (!db) return { spins: [], referrals: [] };
  const [spins, referrals] = await Promise.all([
    db.select().from(wheelSpins).where(eq(wheelSpins.customerId, customerId)).orderBy(desc(wheelSpins.createdAt)),
    db.select().from(referralRewards).where(eq(referralRewards.referrerCustomerId, customerId)).orderBy(desc(referralRewards.createdAt)),
  ]);
  return { spins, referrals };
}

export async function spinAvailableWheel(customerId: number, spinId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db.transaction(async (tx) => {
    const rows = await tx.select().from(wheelSpins).where(and(
      eq(wheelSpins.id, spinId), eq(wheelSpins.customerId, customerId), eq(wheelSpins.status, "available")
    )).limit(1);
    const spin = rows[0];
    if (!spin) return null;
    const roll = Math.random();
    const discountPercent = roll < 0.05 ? 6 : roll < 0.55 ? 4 : 2;
    const discountCategory = Math.random() < 0.5 ? "التطبيقات" : "الألعاب";
    await tx.update(wheelSpins).set({ discountPercent, discountCategory, status: "used", spunAt: new Date() })
      .where(and(eq(wheelSpins.id, spinId), eq(wheelSpins.status, "available")));
    return { ...spin, discountPercent, discountCategory, status: "used" as const };
  });
}


export async function getUsableWheelReward(customerId: number, spinId: number, category: string) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(wheelSpins).where(and(
    eq(wheelSpins.id, spinId), eq(wheelSpins.customerId, customerId), eq(wheelSpins.status, "used"), isNull(wheelSpins.usedOrderId), eq(wheelSpins.discountCategory, category)
  )).limit(1);
  return rows[0] ?? null;
}

export async function markWheelRewardUsed(spinId: number, orderId: number) {
  const db = await getDb();
  if (!db) return;
  await db.update(wheelSpins).set({ usedOrderId: orderId }).where(and(eq(wheelSpins.id, spinId), isNull(wheelSpins.usedOrderId)));
}

export async function processConfirmedWalletTopup(orderId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db.transaction(async (tx) => {
    const order = (await tx.select().from(orders).where(eq(orders.id, orderId)).limit(1))[0];
    if (!order?.customerId) return { spinsCreated: 0, referralRewardCents: 0 };
    const customer = (await tx.select().from(customerAccounts).where(eq(customerAccounts.id, order.customerId)).limit(1))[0];
    if (!customer) return { spinsCreated: 0, referralRewardCents: 0 };
    const before = customer.lifetimeTopupCents ?? 0;
    const after = before + order.total;
    await tx.update(customerAccounts).set({ lifetimeTopupCents: after }).where(eq(customerAccounts.id, customer.id));
    const oldThreshold = Math.floor(before / 500);
    const newThreshold = Math.floor(after / 500);
    let spinsCreated = 0;
    for (let threshold = oldThreshold + 1; threshold <= newThreshold; threshold += 1) {
      await tx.insert(wheelSpins).values({ customerId: customer.id, triggerOrderId: order.id, thresholdNumber: threshold })
        .onDuplicateKeyUpdate({ set: { thresholdNumber: threshold } });
      spinsCreated += 1;
    }
    let referralRewardCents = 0;
    if (before < 1000 && after >= 1000 && customer.referredByCustomerId) {
      const existing = (await tx.select({ id: referralRewards.id }).from(referralRewards)
        .where(eq(referralRewards.referredCustomerId, customer.id)).limit(1))[0];
      if (!existing) {
        referralRewardCents = Math.floor(order.total * 0.04);
        if (referralRewardCents > 0) {
          await tx.update(customerAccounts).set({ balanceCents: sql`${customerAccounts.balanceCents} + ${referralRewardCents}` })
            .where(eq(customerAccounts.id, customer.referredByCustomerId));
          await tx.insert(referralRewards).values({ referrerCustomerId: customer.referredByCustomerId, referredCustomerId: customer.id, qualifyingOrderId: order.id, rewardCents: referralRewardCents });
        }
      }
    }
    return { spinsCreated, referralRewardCents };
  });
}

export async function spendCustomerBalance(
  customerId: number,
  amountCents: number
) {
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    throw new Error("Invalid balance amount");
  }

  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const result = await db
    .update(customerAccounts)
    .set({
      balanceCents: sql`${customerAccounts.balanceCents} - ${amountCents}`,
    })
    .where(
      and(
        eq(customerAccounts.id, customerId),
        gte(customerAccounts.balanceCents, amountCents)
      )
    );

  return Number(result[0].affectedRows ?? 0) > 0;
}

export async function addCustomerBalance(
  customerId: number,
  amountCents: number
) {
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    throw new Error("Invalid balance amount");
  }

  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  await db
    .update(customerAccounts)
    .set({
      balanceCents: sql`${customerAccounts.balanceCents} + ${amountCents}`,
    })
    .where(eq(customerAccounts.id, customerId));

  return getCustomerById(customerId);
}

export async function adjustCustomerBalance(customerId: number, deltaCents: number) {
  if (!Number.isInteger(deltaCents) || deltaCents === 0) {
    throw new Error("Invalid balance adjustment");
  }

  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const conditions = [eq(customerAccounts.id, customerId)];
  if (deltaCents < 0) {
    conditions.push(gte(customerAccounts.balanceCents, Math.abs(deltaCents)));
  }

  const result = await db.update(customerAccounts).set({
    balanceCents: sql`${customerAccounts.balanceCents} + ${deltaCents}`,
  }).where(and(...conditions));

  if (Number(result[0].affectedRows ?? 0) === 0) {
    throw new Error(deltaCents < 0 ? "لا يمكن إنقاص مبلغ أكبر من رصيد العميل" : "العميل غير موجود");
  }
  return getCustomerById(customerId);
}

export async function updateCustomerPassword(
  customerId: number,
  passwordHash: string
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  await db
    .update(customerAccounts)
    .set({ passwordHash })
    .where(eq(customerAccounts.id, customerId));

  return true;
}

// ===============================
// MANUAL STORE PRODUCTS
// ===============================

export async function listProducts() {
  const db = await getDb();
  if (!db) return [];

  return db
    .select()
    .from(products)
    .where(eq(products.isActive, true))
    .orderBy(desc(products.createdAt));
}

export async function listAllProducts() {
  const db = await getDb();
  if (!db) return [];

  return db.select().from(products).orderBy(desc(products.createdAt));
}

export async function createProduct(input: InsertProduct) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const result = await db.insert(products).values(input);
  const id = Number(result[0].insertId);

  const created = await db
    .select()
    .from(products)
    .where(eq(products.id, id))
    .limit(1);

  return created[0];
}

export async function updateProduct(
  id: number,
  input: Partial<InsertProduct>
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  await db.update(products).set(input).where(eq(products.id, id));

  const updated = await db
    .select()
    .from(products)
    .where(eq(products.id, id))
    .limit(1);

  return updated[0];
}

export async function deleteProduct(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  await db
    .update(products)
    .set({ isActive: false })
    .where(eq(products.id, id));

  return { success: true } as const;
}

// ===============================
// FAST4TOP SUPPLIER PRODUCTS
// ===============================

export type SupplierProductSyncInput = {
  externalId: string;
  name: string;
  category?: string | null;
  subcategory?: string | null;
  storeSection?: string | null;
  supplierPriceCents: number;
  quantity?: number | null;
  quantityValues?: unknown;
  requires?: unknown;
  productType?: string | null;
  imageUrl?: string | null;
  description?: string | null;
  available?: boolean;
};

function calculateSellingPrice(
  supplierPriceCents: number,
  markupPercent: number,
  baseQuantity = 1,
  points?: number | null
) {
  const base = Math.max(1, Math.trunc(Number(baseQuantity) || 1));
  const requestedPoints = Number(points);
  const units =
    Number.isSafeInteger(requestedPoints) && requestedPoints > 0
      ? requestedPoints
      : base;

  // Without owner-defined points the result must stay byte-for-byte identical
  // to the previous formula, so games and other sections never change.
  if (units === base) {
    return Math.round(
      (supplierPriceCents * (100 + markupPercent)) / 100
    );
  }

  return appPointsTotalCents(
    {
      supplierPriceCents,
      markupPercent,
      quantity: base,
    },
    units
  );
}

function isAutoPublishedGameProduct(item: {
  storeSection?: string | null;
  name?: string | null;
  category?: string | null;
  subcategory?: string | null;
}) {
  const source = [item.storeSection, item.name, item.category, item.subcategory]
    .filter(Boolean)
    .join(" ");

  // Only the game products explicitly requested by the owner are auto-published.
  // Their price and quantity still come exclusively from Fast4Top.
  return (
    item.storeSection === "الألعاب" &&
    /(pubg|ببجي|free\s*fire|فري\s*فاير)/i.test(source)
  );
}

export async function listSupplierProducts() {
  const db = await getDb();
  if (!db) return [];

  return db
    .select()
    .from(supplierProducts)
    .orderBy(desc(supplierProducts.createdAt));
}

export async function listAllSupplierProducts() {
  const db = await getDb();
  if (!db) return [];

  return db
    .select()
    .from(supplierProducts)
    .orderBy(desc(supplierProducts.createdAt));
}

export async function listApprovedSupplierProducts() {
  const db = await getDb();
  if (!db) return [];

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
}

export async function getSupplierProductById(id: number) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db
    .select()
    .from(supplierProducts)
    .where(eq(supplierProducts.id, id))
    .limit(1);

  return result[0];
}

export async function getSupplierProductByExternalId(externalId: string) {
  const db = await getDb();
  if (!db) return undefined;

  const result = await db
    .select()
    .from(supplierProducts)
    .where(eq(supplierProducts.externalId, externalId))
    .limit(1);

  return result[0];
}

export async function syncSupplierProducts(
  items: SupplierProductSyncInput[]
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  // Read the current catalog once instead of issuing one SELECT per supplier item.
  const existingRows = await db.select().from(supplierProducts);
  const existingByExternalId = new Map(
    existingRows.map((product) => [product.externalId, product])
  );

  let inserted = 0;
  let updated = 0;
  let skipped = 0;

  for (const item of items) {
    if (
      !item.externalId ||
      !item.name ||
      !Number.isInteger(item.supplierPriceCents) ||
      item.supplierPriceCents < 0
    ) {
      skipped++;
      continue;
    }

    const current = existingByExternalId.get(item.externalId);

    if (current) {
      const markup = current.markupPercent ?? 8;
      const isAvailable = item.available ?? current.available ?? true;
      const baseQuantity = item.quantity ?? current.quantity ?? 1;
      const autoPublishGame =
        isAvailable && isAutoPublishedGameProduct(item);

      // Refresh supplier data while preserving the owner's publication choices.
      await db
        .update(supplierProducts)
        .set({
          name: item.name,
          category: item.category ?? current.category,
          subcategory: item.subcategory ?? current.subcategory,
          // Correct products previously imported into Applications when the supplier now classifies them as Games.
          // Keep any other owner-selected folder unchanged.
          storeSection: current.storeSection === "التطبيقات" && item.storeSection === "الألعاب"
            ? "الألعاب"
            : current.storeSection || item.storeSection || null,
          supplierPriceCents: item.supplierPriceCents,
          sellingPriceCents: calculateSellingPrice(
            item.supplierPriceCents,
            markup,
            baseQuantity,
            current.points
          ),
          quantity: baseQuantity,
          // Quantity choices belong to Fast4Top; clear stale choices if the supplier no longer sends them.
          quantityValues: item.quantityValues ?? null,
          requires: item.requires ?? current.requires,
          productType: item.productType ?? current.productType,
          // Preserve an image uploaded by the store owner; only fill an empty image from Fast4Top.
          imageUrl: current.imageUrl || item.imageUrl || null,
          description: item.description ?? current.description,
          available: isAvailable,
          approved: autoPublishGame || current.approved,
          enabled: autoPublishGame || current.enabled,
          ownerSelected: autoPublishGame || current.ownerSelected,
        })
        .where(eq(supplierProducts.id, current.id));

      updated++;
      continue;
    }

    const markup = 8;

    // New supplier items remain hidden until selected, except the requested
    // available PUBG and Free Fire products, which are published automatically.
    const isAvailable = item.available ?? true;
    const autoPublishGame =
      isAvailable && isAutoPublishedGameProduct(item);
    await db.insert(supplierProducts).values({
      externalId: item.externalId,
      name: item.name,
      category: item.category ?? null,
      subcategory: item.subcategory ?? null,
      supplierPriceCents: item.supplierPriceCents,
      markupPercent: markup,
      sellingPriceCents: calculateSellingPrice(
        item.supplierPriceCents,
        markup
      ),
      quantity: item.quantity ?? 1,
      quantityValues: item.quantityValues ?? null,
      requires: item.requires ?? null,
      productType: item.productType ?? null,
      imageUrl: item.imageUrl ?? null,
      description: item.description ?? null,
      available: isAvailable,
      storeSection: item.storeSection ?? null,
      approved: autoPublishGame,
      enabled: autoPublishGame,
      ownerSelected: autoPublishGame,
    });

    inserted++;
  }

  return { inserted, updated, skipped, total: items.length };
}

export async function updateSupplierProductMarkup(
  id: number,
  markupPercent: number
) {
  if (
    !Number.isInteger(markupPercent) ||
    markupPercent < 0 ||
    markupPercent > 1000
  ) {
    throw new Error("Markup must be an integer between 0 and 1000");
  }

  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const current = await getSupplierProductById(id);
  if (!current) throw new Error("Supplier product not found");

  const sellingPriceCents = calculateSellingPrice(
    current.supplierPriceCents,
    markupPercent
  );

  await db
    .update(supplierProducts)
    .set({
      markupPercent,
      sellingPriceCents,
    })
    .where(eq(supplierProducts.id, id));

  return getSupplierProductById(id);
}

export async function setSupplierProductImage(id: number, imageUrl: string | null) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(supplierProducts).set({ imageUrl }).where(eq(supplierProducts.id, id));
  return getSupplierProductById(id);
}

export async function setSupplierProductStoreSection(id: number, storeSection: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(supplierProducts).set({ storeSection }).where(eq(supplierProducts.id, id));
  return getSupplierProductById(id);
}

export async function moveSupplierFolderProducts(fromSection: string, toSection: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  if (fromSection === toSection) return { moved: 0, fromSection, toSection };
  const where = fromSection === "خدمات رقمية"
    ? or(eq(supplierProducts.storeSection, fromSection), isNull(supplierProducts.storeSection))
    : eq(supplierProducts.storeSection, fromSection);
  const result = await db.update(supplierProducts)
    .set({ storeSection: toSection })
    .where(where);
  return { moved: Number(result[0].affectedRows ?? 0), fromSection, toSection };
}

export async function setSupplierProductApproval(
  id: number,
  approved: boolean
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  await db
    .update(supplierProducts)
    .set({ approved })
    .where(eq(supplierProducts.id, id));

  return getSupplierProductById(id);
}

export async function listSupplierCategoryOverrides() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(supplierCategories).orderBy(supplierCategories.sourceName);
}

export async function saveSupplierCategoryOverride(input: {
  sourceName: string;
  displayName: string;
  imageUrl?: string | null;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.insert(supplierCategories).values({
    sourceName: input.sourceName,
    displayName: input.displayName,
    imageUrl: input.imageUrl ?? null,
  }).onDuplicateKeyUpdate({
    set: { displayName: input.displayName, imageUrl: input.imageUrl ?? null },
  });
  return { success: true };
}

export async function setSupplierCategoryEnabled(
  categoryName: string,
  enabled: boolean
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  if (enabled) {
    await db.update(supplierProducts).set({ enabled: true }).where(and(
      eq(supplierProducts.subcategory, categoryName),
      eq(supplierProducts.ownerSelected, true),
      eq(supplierProducts.approved, true),
      eq(supplierProducts.available, true)
    ));
  } else {
    await db.update(supplierProducts).set({ enabled: false })
      .where(eq(supplierProducts.subcategory, categoryName));
  }

  return { category: categoryName, enabled };
}

export async function setSupplierProductSelection(id: number, selected: boolean) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db.update(supplierProducts)
    .set({ ownerSelected: selected, approved: selected, enabled: selected })
    .where(eq(supplierProducts.id, id));
  return getSupplierProductById(id);
}

export async function setSupplierProductEnabled(
  id: number,
  enabled: boolean
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  await db
    .update(supplierProducts)
    .set({ enabled })
    .where(eq(supplierProducts.id, id));

  return getSupplierProductById(id);
}

/**
 * حفظ عدد نقاط منتج تطبيق وإعادة احتساب سعره من سعر المورد وسعر النقطة المعتمد.
 * مقصور على منتجات قسم التطبيقات، ولا يمس الألعاب أو بقية الأقسام.
 */
export async function setSupplierProductPoints(
  id: number,
  points: number
) {
  if (
    !Number.isSafeInteger(points) ||
    points < 1 ||
    points > MAX_APP_POINTS
  ) {
    throw new Error(
      `عدد النقاط يجب أن يكون رقمًا صحيحًا بين 1 و ${MAX_APP_POINTS.toLocaleString("en-US")}`
    );
  }

  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const current = await getSupplierProductById(id);
  if (!current) throw new Error("المنتج غير موجود");

  if (current.storeSection !== APP_STORE_SECTION) {
    throw new Error("تعديل عدد النقاط متاح لمنتجات قسم التطبيقات فقط");
  }

  const sellingPriceCents = calculateSellingPrice(
    current.supplierPriceCents,
    current.markupPercent ?? 8,
    current.quantity ?? 1,
    points
  );

  if (
    !Number.isSafeInteger(sellingPriceCents) ||
    sellingPriceCents <= 0 ||
    sellingPriceCents > 10_000_000
  ) {
    throw new Error("السعر الناتج عن عدد النقاط غير صالح");
  }

  await db
    .update(supplierProducts)
    .set({ points, sellingPriceCents })
    .where(eq(supplierProducts.id, id));

  return getSupplierProductById(id);
}

// ===============================
// ORDERS
// ===============================

export async function createOrder(input: InsertOrder) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  await db.insert(orders).values(input);

  const created = await db
    .select()
    .from(orders)
    .where(eq(orders.orderNumber, input.orderNumber))
    .limit(1);

  return created[0];
}

export async function listOrders() {
  const db = await getDb();
  if (!db) return [];

  return db.select().from(orders).orderBy(desc(orders.createdAt));
}

export async function listCustomerOrders(customerId: number) {
  const db = await getDb();
  if (!db) return [];

  return db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      items: orders.items,
      total: orders.total,
      paymentStatus: orders.paymentStatus,
      executionStatus: orders.executionStatus,
      ownerNote: orders.ownerNote,
      supplierOrderId: orders.supplierOrderId,
      supplierStatus: orders.supplierStatus,
      supplierAttempts: orders.supplierAttempts,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .where(eq(orders.customerId, customerId))
    .orderBy(desc(orders.createdAt));
}

export async function updateOrderStatus(
  id: number,
  input: {
    paymentStatus?: "pending" | "confirmed" | "rejected";
    executionStatus?: "pending" | "manual_processing" | "completed" | "failed";
    ownerNote?: string | null;
  }
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const current = await db
    .select()
    .from(orders)
    .where(eq(orders.id, id))
    .limit(1);

  await db.update(orders).set(input).where(eq(orders.id, id));

  const updated = await db
    .select()
    .from(orders)
    .where(eq(orders.id, id))
    .limit(1);

  if (
    current[0] &&
    current[0].paymentStatus !== "confirmed" &&
    input.paymentStatus === "confirmed" &&
    current[0].customerId
  ) {
    try {
      const items = JSON.parse(current[0].items) as Array<{
        category?: string;
      }>;

      if (items.some((item) => item.category === "تعبئة الرصيد")) {
        await addCustomerBalance(
          current[0].customerId,
          current[0].total
        );
        await processConfirmedWalletTopup(current[0].id);
      }
    } catch {
      // Preserve status update for legacy malformed orders.
    }
  }

  return updated[0];
}

// ===============================
// FAST4TOP SUPPLIER ORDERS
// ===============================

export async function listPendingSupplierOrders() {
  const db = await getDb();
  if (!db) return [];

  return db
    .select()
    .from(orders)
    .where(
      and(
        eq(orders.paymentStatus, "confirmed"),
        sql`${orders.supplierStatus} in ('wait', 'accept', 'sending', 'retry')`
      )
    )
    .orderBy(orders.createdAt);
}

export async function updateSupplierOrder(
  id: number,
  input: {
    supplierOrderId?: string | null;
    supplierStatus?: string | null;
    supplierAttempts?: number;
    supplierLastError?: string | null;
    supplierRefunded?: boolean;
    executionStatus?: "pending" | "manual_processing" | "completed" | "failed";
    ownerNote?: string | null;
  }
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  await db.update(orders).set(input).where(eq(orders.id, id));

  const updated = await db
    .select()
    .from(orders)
    .where(eq(orders.id, id))
    .limit(1);

  return updated[0];
}

export async function finalizeSupplierOrder(
  id: number,
  result: {
    status: "accept" | "reject" | "wait";
    supplierOrderId?: string | null;
    note?: string | null;
  }
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  if (result.status === "reject") {
    await db.transaction(async (tx) => {
      const currentResult = await tx
        .select()
        .from(orders)
        .where(eq(orders.id, id))
        .limit(1);

      const current = currentResult[0];
      if (!current) return;

      const note =
        result.note ?? "تم رفض الطلب من Fast4Top";

      const claim = await tx
        .update(orders)
        .set({
          supplierOrderId:
            result.supplierOrderId ?? current.supplierOrderId,
          supplierStatus: "reject",
          supplierLastError: note,
          supplierRefunded: true,
          executionStatus: "failed",
          ownerNote: note,
        })
        .where(
          and(
            eq(orders.id, id),
            eq(orders.supplierRefunded, false)
          )
        );

      if (
        Number(claim[0].affectedRows ?? 0) > 0 &&
        current.customerId
      ) {
        await tx
          .update(customerAccounts)
          .set({
            balanceCents: sql`${customerAccounts.balanceCents} + ${current.total}`,
          })
          .where(eq(customerAccounts.id, current.customerId));
      }
    });
  } else if (result.status === "accept") {
    await db
      .update(orders)
      .set({
        supplierOrderId:
          result.supplierOrderId ?? null,
        supplierStatus: "accept",
        supplierLastError: null,
        executionStatus: "manual_processing",
        ownerNote: result.note ?? "تم قبول الطلب لدى Fast4Top",
      })
      .where(eq(orders.id, id));
  } else {
    await db
      .update(orders)
      .set({
        supplierOrderId:
          result.supplierOrderId ?? null,
        supplierStatus: "wait",
        supplierLastError: null,
        executionStatus: "manual_processing",
        ownerNote: result.note ?? "الطلب قيد التنفيذ لدى Fast4Top",
      })
            .where(eq(orders.id, id));
  }
}
