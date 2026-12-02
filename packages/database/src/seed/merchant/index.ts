/**
 * MERCHANT REFERENCE DATA SEED
 * Idempotent — safe to run multiple times.
 *
 * Seeds the global catalogs only — merchant types (Restaurant, Bakery, ...) and
 * the food taxonomy (cuisines + dietary tags).
 * Deliberately NOT seeded here:
 *   - MerchantTypeCountry / CuisineCountry / DietaryTagCountry (which entries
 *     are available in which country)
 *   - DocumentTypeConfig / DocumentTypeMerchantType (per-country document
 *     requirements)
 * Both are live business/regulatory decisions that differ per market —
 * they belong behind the admin merchant-type and document-type endpoints,
 * not baked into a seed file.
 *
 * This file is dual-purpose:
 *   - Run directly:      `tsx src/seed/merchant/index.ts`
 *   - Imported by root:  `import { seedMerchant } from './merchant'`
 * It only connects/disconnects Prisma and calls process.exit when run
 * directly — when imported, the caller owns the Prisma lifecycle.
 */
import 'dotenv/config'
import { pathToFileURL } from 'node:url'
import { prisma } from '../../index'
import { seedMerchantTypes } from './merchant-types.seed'
import { seedFoodTags } from './food-tags.seed'

export async function seedMerchant() {
  console.log("🌱 Seeding DailyBread merchant reference data...\n")

  console.log("  [1/2] Merchant types...")
  const merchantTypeCount = await seedMerchantTypes()
  console.log(`        ✓ ${merchantTypeCount} merchant types`)

  console.log("  [2/2] Food taxonomy (cuisines + dietary tags)...")
  const foodTags = await seedFoodTags()
  console.log(`        ✓ ${foodTags.cuisines} cuisines, ${foodTags.dietaryTags} dietary tags`)

  console.log("\n✅ Merchant seed complete.")
}

const isMain = import.meta.url === pathToFileURL(process.argv[1] ?? '').href
if (isMain) {
  seedMerchant()
    .catch((err) => { console.error("❌ Merchant seed failed:", err); process.exit(1) })
    .finally(() => prisma.$disconnect())
}
