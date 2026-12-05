/*
 * READ-ONLY CHECK (8F-2 cutover, CI): every AdminPermissions value the ERP and
 * the Express backend check (@repo/types) is an ACTIVE AdminPermission key in
 * the database. Since the cutover the catalog is the Go backend's
 * (`admincatalog sync -apply`, Go ADR-0002 §3.4; this repo's ADR-0004 §7 is
 * superseded): a key is added there first, then used here. CI runs this after
 * building the database and applying the Go catalog.
 *
 *   pnpm --filter backend exec tsx scripts/checks/admin-permissions-in-catalog.ts
 */
import { prisma } from "@repo/db"
import { AdminPermissions } from "@repo/types/enums"

async function main() {
  const keys = [...new Set(Object.values(AdminPermissions) as string[])]
  const active = new Set(
    (await prisma.adminPermission.findMany({ where: { isActive: true }, select: { key: true } })).map((p) => p.key),
  )
  const missing = keys.filter((k) => !active.has(k)).sort()
  if (missing.length > 0) {
    console.error(`✗ ${missing.length} AdminPermissions key(s) are not active in the catalog (add them to the Go catalog first):`)
    for (const k of missing) console.error(`  - ${k}`)
    process.exitCode = 1
    return
  }
  console.log(`✓ all ${keys.length} AdminPermissions keys are active catalog keys`)
}

main()
  .catch((err) => { console.error(err); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())
