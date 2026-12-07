/**
 * ADMIN INFRASTRUCTURE SEED
 * Idempotent — safe to run multiple times.
 *
 * Action reasons only. Since the 8F-2 cutover (2026-12-05) the permission
 * catalog (permissions, roles, role pools), the super admins' grants and the
 * system actor (SYSTEM_USER_ID) are written by the Go backend's catalog sync:
 * `task admincatalog -- sync -apply` in ../backend (Go ADR-0002 §3.4). A new
 * key is added to the Go catalog first, then used here.
 *
 * This file is dual-purpose:
 *   - Run directly:      `tsx src/seed/admin/index.ts` (targeted re-seed of admin only)
 *   - Imported by root:  `import { seedAdmin } from './admin'` in src/seed/index.ts
 * It only connects/disconnects Prisma and calls process.exit when run directly —
 * when imported, the caller owns the Prisma lifecycle.
 */
import 'dotenv/config'
import { pathToFileURL } from 'node:url'
import { prisma } from '../../index'
import { seedActionReasons } from './action-reasons.seed'
// TODO: wire these in once their data files exist
// import { seedFeatureFlags } from './feature-flags.seed'
// import { seedSystemSettings } from './system-settings.seed'

export async function seedAdmin() {
  console.log("🌱 Seeding DailyBread admin infrastructure...\n")

  console.log("  [1/1] Action reasons...")
  const reasonCount = await seedActionReasons()
  console.log(`        ✓ ${reasonCount} action reasons`)

  // console.log("  Feature flags + system settings...")
  // await seedFeatureFlags()
  // await seedSystemSettings()

  console.log("\n✅ Admin seed complete.")
}

// Only run + disconnect when this file is the process entrypoint
// (i.e. `tsx src/seed/admin/index.ts`), never when imported.
const isMain = import.meta.url === pathToFileURL(process.argv[1] ?? '').href
if (isMain) {
  seedAdmin()
    .catch((err) => { console.error("❌ Admin seed failed:", err); process.exit(1) })
    .finally(() => prisma.$disconnect())
}