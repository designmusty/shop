/**
 * Demo seed for the Swiss Marketplace sandbox.
 *
 * Run: `npx prisma db seed`   (registered via `prisma.seed` in package.json)
 *
 * Idempotency: every record is upserted by a stable natural key (email for
 * users, ownerId for stores, (storeId, sku) for products). Re-running the
 * seed is safe and produces the same state.
 *
 * Pricing: after products are upserted, the seed calls the pricing service
 * for each product inside the same transaction. Products land with
 * `calculatedPriceCents` populated and one row in `MarginAuditLog` each.
 *
 * After FIX-F: margin lives ONLY on Product.marginRateBps. Store-level and
 * platform-level margin no longer exist. Each seed product carries its own
 * rate (defaulting to 1500 bps = 15% for Store A and 1800 bps = 18% for
 * Store B unless explicitly overridden below).
 *
 * What this seed deliberately does NOT do:
 *   - Hash passwords. The demo users cannot log in.
 *   - Create translations (ProductTranslation / StoreTranslation).
 *   - Create couriers, orders, or import batches.
 */

import { PrismaClient, type Prisma } from "@prisma/client";
import { recomputeProductPriceWithin } from "../src/server/pricing/service";

const prisma = new PrismaClient();

// Default rates applied when a SeedProduct does not specify its own.
const DEFAULT_MARGIN_BPS_A = 1500; // 15% — store A's standard markup
const DEFAULT_MARGIN_BPS_B = 1800; // 18% — store B's standard markup

// ---------------------------------------------------------------------------
// Data definitions (literal — no randomness; reproducible)
// ---------------------------------------------------------------------------

const DEMO_USERS = [
  { email: "owner-a@swiss-marketplace.local", name: "Demo Owner — Épicerie du Lac" },
  { email: "owner-b@swiss-marketplace.local", name: "Demo Owner — Bio Markt Zürich" },
] as const;

const STORE_A = {
  ownerEmail: DEMO_USERS[0].email,
  name: "Épicerie du Lac",
  description: "Petite épicerie de quartier au bord du lac.",
  addressLine1: "Avenue de la Gare 12",
  postalCode: "1003",
  city: "Lausanne",
  country: "CH",
  currency: "CHF",
} as const;

const STORE_B = {
  ownerEmail: DEMO_USERS[1].email,
  name: "Bio Markt Zürich",
  description: "Bio-Lebensmittel und nachhaltige Produkte.",
  addressLine1: "Bahnhofstrasse 47",
  postalCode: "8001",
  city: "Zürich",
  country: "CH",
  currency: "CHF",
} as const;

type SeedProduct = {
  storeKey: "A" | "B";
  sku: string;
  name: string;
  description: string;
  basePriceCents: number;
  discountPriceCents?: number;
  marginRateBps?: number;
  ean?: string;
  stockMode: "SOFT" | "MANUAL" | "UNTRACKED";
  stockOnHand?: number;
  lowStockThreshold?: number;
  isBio?: boolean;
  isHalal?: boolean;
};

// ---------------------------------------------------------------------------
// Placeholder image URLs (Phase 6 — temporary)
// ---------------------------------------------------------------------------
//
// Plan called for Unsplash CDN. We use LoremFlickr (keyword-based food
// CDN) instead because Unsplash requires literal photo IDs whose freshness
// can't be verified at codegen time; broken images would degrade the demo.
// LoremFlickr: deterministic via `?lock=<n>`, returns Creative Commons
// food photos by keyword. Domain whitelisted in next.config.mjs.
//
// Phase 8 replaces this with owner-uploaded images served from our storage.
//
// SKU prefix → search keyword. Falls back to "food" if unmatched.
const SKU_PREFIX_TO_KEYWORD: ReadonlyArray<readonly [RegExp, string]> = [
  [/^[AB]-PAIN-|^[AB]-BROT-/, "bread"],
  [/^[AB]-CROISSANT-/, "croissant"],
  [/^[AB]-LAIT-|^[AB]-MILCH-/, "milk"],
  [/^[AB]-BEURRE-|^[AB]-BUTTER-/, "butter"],
  [/^[AB]-OEUFS-|^[AB]-EIER-/, "eggs"],
  [/^[AB]-RIZ-|^[AB]-REIS-/, "rice"],
  [/^[AB]-PATES-|^[AB]-PASTA-/, "pasta"],
  [/^[AB]-HUILE-|^[AB]-OEL-/, "olive,oil"],
  [/^[AB]-CAFE-|^[AB]-KAFFEE-/, "coffee"],
  [/^[AB]-CHOCO-|^[AB]-SCHOKO-/, "chocolate"],
  [/^[AB]-EAU-|^[AB]-WASSER-/, "water,bottle"],
  [/^[AB]-JUS-|^[AB]-SAFT-/, "orange,juice"],
  [/^[AB]-POMMES-|^[AB]-APFEL-/, "apple"],
  [/^[AB]-BANANES-/, "banana"],
  [/^[AB]-CAROTTES-|^[AB]-KAROTTE-/, "carrot"],
  [/^[AB]-KARTOFFEL-/, "potato"],
  [/^[AB]-FROMAGE-|^[AB]-KAESE-/, "cheese"],
  [/^[AB]-YAOURT-|^[AB]-JOGHURT-/, "yogurt"],
  [/^[AB]-SEL-/, "salt"],
  [/^[AB]-SUCRE-|^[AB]-ZUCKER-/, "sugar"],
  [/^[AB]-HONIG-/, "honey"],
  [/^[AB]-MUESLI-/, "muesli,cereal"],
  [/^[AB]-MEHL-/, "flour"],
];

/**
 * Deterministic placeholder image URL for a product, derived from its SKU.
 * Same SKU → same image across reseeds (LoremFlickr `?lock=<n>`).
 */
function placeholderImageUrl(sku: string): string {
  const match = SKU_PREFIX_TO_KEYWORD.find(([re]) => re.test(sku));
  const keyword = match ? match[1] : "food";

  // Stable numeric lock from SKU — same SKU returns same photo.
  let hash = 0;
  for (let i = 0; i < sku.length; i += 1) {
    hash = (hash * 31 + sku.charCodeAt(i)) >>> 0;
  }
  const lock = (hash % 1000) + 1;

  return `https://loremflickr.com/600/400/${keyword}/all?lock=${lock}`;
}

const PRODUCTS: ReadonlyArray<SeedProduct> = [
  // ----- Store A: Épicerie du Lac (20 products) -----
  { storeKey: "A", sku: "A-PAIN-001", name: "Pain complet", description: "Pain complet artisanal, 500g.", basePriceCents: 380, ean: "7610200000017", stockMode: "MANUAL", stockOnHand: 12, lowStockThreshold: 3 },
  { storeKey: "A", sku: "A-CROISSANT-001", name: "Croissant au beurre", description: "Croissant au beurre, pièce.", basePriceCents: 180, stockMode: "MANUAL", stockOnHand: 20, lowStockThreshold: 5 },
  { storeKey: "A", sku: "A-LAIT-001", name: "Lait entier 1L", description: "Lait entier UHT, 1 litre.", basePriceCents: 165, ean: "7610200000024", stockMode: "SOFT", stockOnHand: 48, lowStockThreshold: 10 },
  { storeKey: "A", sku: "A-LAIT-002", name: "Lait bio 1L", description: "Lait entier bio, 1 litre.", basePriceCents: 215, ean: "7610200000031", stockMode: "SOFT", stockOnHand: 24, lowStockThreshold: 6, isBio: true },
  { storeKey: "A", sku: "A-BEURRE-001", name: "Beurre de cuisine 250g", description: "Beurre de cuisine, 250 grammes.", basePriceCents: 295, ean: "7610200000048", stockMode: "SOFT", stockOnHand: 30 },
  { storeKey: "A", sku: "A-OEUFS-001", name: "Œufs élevés au sol (6)", description: "6 œufs de poules élevées au sol.", basePriceCents: 320, discountPriceCents: 280, ean: "7610200000055", stockMode: "SOFT", stockOnHand: 18 },
  { storeKey: "A", sku: "A-RIZ-001", name: "Riz basmati 1kg", description: "Riz basmati premium, 1 kg.", basePriceCents: 545, ean: "7610200000062", stockMode: "SOFT", stockOnHand: 22, isHalal: true },
  { storeKey: "A", sku: "A-PATES-001", name: "Spaghetti 500g", description: "Spaghetti de blé dur, 500g.", basePriceCents: 215, ean: "7610200000079", stockMode: "SOFT", stockOnHand: 60 },
  { storeKey: "A", sku: "A-HUILE-001", name: "Huile d'olive extra vierge 500ml", description: "Huile d'olive extra vierge, 500ml.", basePriceCents: 1290, marginRateBps: 1000, ean: "7610200000086", stockMode: "SOFT", stockOnHand: 14 },
  { storeKey: "A", sku: "A-CAFE-001", name: "Café moulu 250g", description: "Café arabica moulu, 250g.", basePriceCents: 695, ean: "7610200000093", stockMode: "SOFT", stockOnHand: 32 },
  { storeKey: "A", sku: "A-CHOCO-001", name: "Chocolat noir 100g", description: "Tablette de chocolat noir 70%, 100g.", basePriceCents: 285, ean: "7610200000109", stockMode: "SOFT", stockOnHand: 40 },
  { storeKey: "A", sku: "A-EAU-001", name: "Eau minérale 1.5L", description: "Bouteille d'eau minérale, 1.5 litres.", basePriceCents: 95, stockMode: "SOFT", stockOnHand: 96 },
  { storeKey: "A", sku: "A-JUS-001", name: "Jus d'orange pressée 1L", description: "Jus d'orange 100% pressé, 1L.", basePriceCents: 425, discountPriceCents: 350, stockMode: "MANUAL", stockOnHand: 8, lowStockThreshold: 3 },
  { storeKey: "A", sku: "A-POMMES-001", name: "Pommes Gala 1kg", description: "Pommes Gala, 1 kg.", basePriceCents: 285, stockMode: "MANUAL", stockOnHand: 25 },
  { storeKey: "A", sku: "A-BANANES-001", name: "Bananes 1kg", description: "Bananes équitables, 1 kg.", basePriceCents: 245, stockMode: "MANUAL", stockOnHand: 30 },
  { storeKey: "A", sku: "A-CAROTTES-001", name: "Carottes 1kg", description: "Carottes de Suisse, 1 kg.", basePriceCents: 195, stockMode: "MANUAL", stockOnHand: 18 },
  { storeKey: "A", sku: "A-FROMAGE-001", name: "Gruyère AOP 200g", description: "Gruyère AOP affiné, 200g.", basePriceCents: 685, ean: "7610200000116", stockMode: "SOFT", stockOnHand: 12, lowStockThreshold: 4 },
  { storeKey: "A", sku: "A-YAOURT-001", name: "Yaourt nature 500g", description: "Yaourt nature au lait entier, 500g.", basePriceCents: 245, ean: "7610200000123", stockMode: "SOFT", stockOnHand: 28 },
  { storeKey: "A", sku: "A-SEL-001", name: "Sel fin 1kg", description: "Sel de cuisine fin, 1 kg.", basePriceCents: 145, stockMode: "UNTRACKED" },
  { storeKey: "A", sku: "A-SUCRE-001", name: "Sucre cristallisé 1kg", description: "Sucre cristallisé blanc, 1 kg.", basePriceCents: 195, ean: "7610200000130", stockMode: "SOFT", stockOnHand: 35 },

  // ----- Store B: Bio Markt Zürich (20 products) -----
  { storeKey: "B", sku: "B-BROT-001", name: "Bio Vollkornbrot", description: "Bio Vollkornbrot, 500g.", basePriceCents: 520, ean: "7610300000010", stockMode: "MANUAL", stockOnHand: 10, lowStockThreshold: 3, isBio: true },
  { storeKey: "B", sku: "B-MILCH-001", name: "Bio Vollmilch 1L", description: "Bio Vollmilch, 1 Liter.", basePriceCents: 245, ean: "7610300000027", stockMode: "SOFT", stockOnHand: 36, lowStockThreshold: 8, isBio: true },
  { storeKey: "B", sku: "B-EIER-001", name: "Bio Eier (6 Stück)", description: "6 Bio Eier aus Freilandhaltung.", basePriceCents: 480, ean: "7610300000034", stockMode: "SOFT", stockOnHand: 20, isBio: true },
  { storeKey: "B", sku: "B-BUTTER-001", name: "Bio Butter 250g", description: "Bio Süssrahmbutter, 250g.", basePriceCents: 425, ean: "7610300000041", stockMode: "SOFT", stockOnHand: 18, isBio: true },
  { storeKey: "B", sku: "B-KAESE-001", name: "Bio Greyerzer 200g", description: "Bio Greyerzer AOP, 200g.", basePriceCents: 895, ean: "7610300000058", stockMode: "SOFT", stockOnHand: 14, lowStockThreshold: 4, isBio: true },
  { storeKey: "B", sku: "B-APFEL-001", name: "Bio Äpfel 1kg", description: "Bio Schweizer Äpfel, 1 kg.", basePriceCents: 395, stockMode: "MANUAL", stockOnHand: 22, isBio: true },
  { storeKey: "B", sku: "B-KAROTTE-001", name: "Bio Karotten 1kg", description: "Bio Karotten aus der Schweiz, 1 kg.", basePriceCents: 285, stockMode: "MANUAL", stockOnHand: 28, isBio: true },
  { storeKey: "B", sku: "B-KARTOFFEL-001", name: "Bio Kartoffeln 2kg", description: "Bio Kartoffeln festkochend, 2 kg.", basePriceCents: 425, stockMode: "MANUAL", stockOnHand: 16, isBio: true },
  { storeKey: "B", sku: "B-REIS-001", name: "Bio Basmati Reis 1kg", description: "Bio Basmati Reis, 1 kg.", basePriceCents: 795, ean: "7610300000065", stockMode: "SOFT", stockOnHand: 18, isBio: true, isHalal: true },
  { storeKey: "B", sku: "B-PASTA-001", name: "Bio Spaghetti 500g", description: "Bio Spaghetti aus Hartweizen, 500g.", basePriceCents: 345, ean: "7610300000072", stockMode: "SOFT", stockOnHand: 40, isBio: true },
  { storeKey: "B", sku: "B-OEL-001", name: "Bio Olivenöl extra vergine 500ml", description: "Bio Olivenöl extra vergine, 500ml.", basePriceCents: 1895, marginRateBps: 2200, ean: "7610300000089", stockMode: "SOFT", stockOnHand: 10, isBio: true },
  { storeKey: "B", sku: "B-KAFFEE-001", name: "Bio Kaffee gemahlen 250g", description: "Bio Arabica Kaffee gemahlen, 250g.", basePriceCents: 985, discountPriceCents: 850, ean: "7610300000096", stockMode: "SOFT", stockOnHand: 22, isBio: true },
  { storeKey: "B", sku: "B-SCHOKO-001", name: "Bio Dunkle Schokolade 100g", description: "Bio dunkle Schokolade 75% Kakao, 100g.", basePriceCents: 395, ean: "7610300000102", stockMode: "SOFT", stockOnHand: 30, isBio: true },
  { storeKey: "B", sku: "B-WASSER-001", name: "Mineralwasser 1.5L", description: "Schweizer Mineralwasser, 1.5 Liter.", basePriceCents: 145, stockMode: "SOFT", stockOnHand: 72 },
  { storeKey: "B", sku: "B-SAFT-001", name: "Bio Orangensaft 1L", description: "Bio Orangensaft frisch gepresst, 1L.", basePriceCents: 595, stockMode: "MANUAL", stockOnHand: 6, lowStockThreshold: 2, isBio: true },
  { storeKey: "B", sku: "B-JOGHURT-001", name: "Bio Joghurt natur 500g", description: "Bio Joghurt natur, 500g.", basePriceCents: 345, ean: "7610300000119", stockMode: "SOFT", stockOnHand: 24, isBio: true },
  { storeKey: "B", sku: "B-HONIG-001", name: "Bio Schweizer Honig 500g", description: "Bio Schweizer Blütenhonig, 500g.", basePriceCents: 1295, ean: "7610300000126", stockMode: "SOFT", stockOnHand: 12, isBio: true },
  { storeKey: "B", sku: "B-MUESLI-001", name: "Bio Müesli 750g", description: "Bio Birchermüesli, 750g.", basePriceCents: 685, ean: "7610300000133", stockMode: "SOFT", stockOnHand: 20, isBio: true },
  { storeKey: "B", sku: "B-MEHL-001", name: "Bio Weissmehl 1kg", description: "Bio Weissmehl Type 550, 1 kg.", basePriceCents: 245, stockMode: "SOFT", stockOnHand: 32, isBio: true },
  { storeKey: "B", sku: "B-ZUCKER-001", name: "Bio Rohrzucker 1kg", description: "Bio Rohrzucker, 1 kg.", basePriceCents: 395, stockMode: "UNTRACKED", isBio: true },
];

// ---------------------------------------------------------------------------
// Seed execution
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  console.warn("[seed] starting");

  // 1. PlatformConfig singleton. Holds platform-wide non-margin settings.
  const platform = await prisma.platformConfig.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      defaultDeliveryFeeCents: 500,
    },
    update: {},
  });
  console.warn(
    `[seed] PlatformConfig ready: ${platform.id} (delivery fee ${platform.defaultDeliveryFeeCents} cents)`,
  );

  // 2. Demo users (store owners). No password hashes — cannot log in.
  const userIdByEmail = new Map<string, string>();
  for (const u of DEMO_USERS) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      create: {
        email: u.email,
        name: u.name,
        role: "STORE_OWNER",
        isActive: true,
      },
      update: { name: u.name, role: "STORE_OWNER" },
    });
    userIdByEmail.set(u.email, user.id);
    console.warn(`[seed] User ready: ${u.email}`);
  }

  // 3. Stores. Idempotency key: ownerId (Store.ownerId is @unique).
  const storeAOwnerId = userIdByEmail.get(STORE_A.ownerEmail);
  const storeBOwnerId = userIdByEmail.get(STORE_B.ownerEmail);
  if (!storeAOwnerId || !storeBOwnerId) {
    throw new Error("[seed] demo owner upsert did not return an id");
  }

  const storeA = await prisma.store.upsert({
    where: { ownerId: storeAOwnerId },
    create: { ownerId: storeAOwnerId, ...storeAData() },
    update: storeAData(),
  });
  const storeB = await prisma.store.upsert({
    where: { ownerId: storeBOwnerId },
    create: { ownerId: storeBOwnerId, ...storeBData() },
    update: storeBData(),
  });

  console.warn(`[seed] Store A: ${storeA.id} (${storeA.city})`);
  console.warn(`[seed] Store B: ${storeB.id} (${storeB.city})`);

  // 4. Products.
  const storeIdByKey = { A: storeA.id, B: storeB.id } as const;
  const productIds = await seedProducts(storeIdByKey);
  console.warn(`[seed] Products upserted: ${productIds.length}`);

  // 5. Run the pricing engine on each product inside ONE transaction.
  await prisma.$transaction(async (tx) => {
    for (const productId of productIds) {
      const result = await recomputeProductPriceWithin(tx, {
        productId,
        actor: "system:seed",
        reason: "initial seed",
      });
      const finalChf = (result.pricing.final.amountMinor / 100).toFixed(2);
      console.warn(
        `[seed]   priced ${productId}: ${finalChf} CHF (${result.pricing.marginAppliedBps} bps${result.pricing.wasDiscounted ? ", discount" : ""})`,
      );
    }
  });

  console.warn("[seed] complete");
}

// Helpers ---------------------------------------------------------------------

function storeAData() {
  return {
    name: STORE_A.name,
    description: STORE_A.description,
    addressLine1: STORE_A.addressLine1,
    postalCode: STORE_A.postalCode,
    city: STORE_A.city,
    country: STORE_A.country,
    currency: STORE_A.currency,
    isActive: true,
  };
}

function storeBData() {
  return {
    name: STORE_B.name,
    description: STORE_B.description,
    addressLine1: STORE_B.addressLine1,
    postalCode: STORE_B.postalCode,
    city: STORE_B.city,
    country: STORE_B.country,
    currency: STORE_B.currency,
    isActive: true,
  };
}

async function seedProducts(
  storeIdByKey: Readonly<Record<"A" | "B", string>>,
): Promise<string[]> {
  const ids: string[] = [];

  for (const p of PRODUCTS) {
    const storeId = storeIdByKey[p.storeKey];
    const defaultBps = p.storeKey === "A" ? DEFAULT_MARGIN_BPS_A : DEFAULT_MARGIN_BPS_B;
    const marginRateBps = p.marginRateBps ?? defaultBps;

    const data: Prisma.ProductUncheckedCreateInput = {
      storeId,
      sku: p.sku,
      name: p.name,
      description: p.description,
      basePriceCents: p.basePriceCents,
      // priceCents is a legacy field kept in sync by the pricing service.
      // We set it equal to basePriceCents before the pricing service runs
      // and overwrites it with calculatedPriceCents.
      priceCents: p.basePriceCents,
      discountPriceCents: p.discountPriceCents ?? null,
      marginRateBps,
      ean: p.ean ?? null,
      stockMode: p.stockMode,
      stockOnHand: p.stockOnHand ?? null,
      stockReserved: 0,
      lowStockThreshold: p.lowStockThreshold ?? null,
      isBio: p.isBio ?? false,
      isHalal: p.isHalal ?? false,
      imageUrl: placeholderImageUrl(p.sku),
      isActive: true,
    };

    const existing = await prisma.product.findFirst({
      where: { storeId, sku: p.sku },
      select: { id: true },
    });

    if (existing) {
      const updated = await prisma.product.update({
        where: { id: existing.id },
        data: {
          name: data.name,
          description: data.description,
          basePriceCents: data.basePriceCents,
          discountPriceCents: data.discountPriceCents,
          marginRateBps: data.marginRateBps,
          ean: data.ean,
          stockMode: data.stockMode,
          stockOnHand: data.stockOnHand,
          lowStockThreshold: data.lowStockThreshold,
          isBio: data.isBio,
          isHalal: data.isHalal,
          imageUrl: data.imageUrl,
          isActive: data.isActive,
          // priceCents intentionally NOT updated here; pricing service writes it.
        },
      });
      ids.push(updated.id);
    } else {
      const created = await prisma.product.create({ data });
      ids.push(created.id);
    }
  }

  return ids;
}

main()
  .catch((err) => {
    console.error("[seed] FAILED:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
