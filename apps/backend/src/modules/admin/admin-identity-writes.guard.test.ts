import { describe, expect, it } from "vitest"
import { readdirSync, readFileSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"

/*
 * 8F-2 cutover guard (8F plan §7, cutover runbook §3.4): the Go backend is the
 * ONLY writer of the admin identity tables and the permission catalog. No
 * source under apps/backend/src or packages/database/src may write them,
 * through Prisma or raw SQL. Unit tests are exempt (they never reach a
 * database); dev smoke scripts live outside src.
 *
 * The Express identity services and the admin webhook were deleted on the
 * day of the switch (runbook §10), so there is no exception.
 */

const PRISMA_MODELS = [
  "adminUser", "adminUserScope", "adminUserPermission", "adminPermissionSetup",
  "adminPermission", "adminRole", "adminRolePermission",
]
const TABLES = [
  "AdminUser", "AdminUserScope", "AdminUserPermission", "AdminPermissionSetup",
  "AdminPermission", "AdminRole", "AdminRolePermission",
]
const WRITE_METHODS = ["create", "createMany", "createManyAndReturn", "update", "updateMany", "updateManyAndReturn", "upsert", "delete", "deleteMany"]

// `prisma.adminUser.update(`, `tx.adminUser\n  .upsert(` — the model name ends at a word boundary.
const prismaWrite = new RegExp(
  `\\.(${PRISMA_MODELS.join("|")})\\s*\\.\\s*(${WRITE_METHODS.join("|")})\\s*\\(`, "g",
)
// INSERT INTO "AdminUser" / UPDATE "AdminRole" / DELETE FROM "AdminUserScope" — the closing quote ends the name.
const rawWrite = new RegExp(`(INSERT\\s+INTO|UPDATE|DELETE\\s+FROM)\\s+\\\\?"(${TABLES.join("|")})\\\\?"`, "gi")

const repoRoot = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..", "..", "..", "..")
const ROOTS = ["apps/backend/src", "packages/database/src"]

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name)
    if (e.isDirectory()) return e.name === "node_modules" || e.name === "generated" ? [] : sources(p)
    return /\.(ts|tsx|mts|js|mjs|sql)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : []
  })
}

function writesIn(src: string): string[] {
  return [
    ...[...src.matchAll(prismaWrite)].map((m) => `prisma ${m[1]}.${m[2]}`),
    ...[...src.matchAll(rawWrite)].map((m) => `SQL ${m[1].toUpperCase()} "${m[2]}"`),
  ]
}

describe("admin identity writes are the Go backend's (8F-2)", () => {
  const files = ROOTS.flatMap((r) => sources(join(repoRoot, r)))
  const rel = (p: string) => relative(repoRoot, p).split(sep).join("/")

  it("walks both roots", () => {
    expect(files.length).toBeGreaterThan(100)
    expect(files.some((f) => rel(f).startsWith("packages/database/src/"))).toBe(true)
  })

  it("no Express or packages/database source writes the admin identity tables or the catalog", () => {
    const offenders = files
      .flatMap((f) => writesIn(readFileSync(f, "utf8")).map((w) => `${rel(f)}: ${w}`))
    expect(offenders).toEqual([])
  })

  it("the patterns catch what they must and nothing else", () => {
    expect(writesIn(`void prisma.adminUser\n    .update({ where: { id } })`)).toEqual(["prisma adminUser.update"])
    expect(writesIn(`tx.adminRolePermission.deleteMany({})`)).toEqual(["prisma adminRolePermission.deleteMany"])
    expect(writesIn(`prisma.adminUser.findMany({})`)).toEqual([])
    expect(writesIn(`prisma.adminUserX.update({})`)).toEqual([])
    expect(writesIn(`UPDATE "AdminUser" SET "x" = 1`)).toEqual([`SQL UPDATE "AdminUser"`])
    expect(writesIn(`insert into "AdminUserScope" ("id")`)).toEqual([`SQL INSERT INTO "AdminUserScope"`])
    expect(writesIn(`SELECT * FROM "AdminUser"`)).toEqual([])
    expect(writesIn(`UPDATE "AdminUserFoo" SET`)).toEqual([])
  })
})
