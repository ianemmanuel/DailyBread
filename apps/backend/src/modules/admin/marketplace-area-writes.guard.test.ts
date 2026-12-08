import { describe, expect, it } from "vitest"
import { readdirSync, readFileSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"

/*
 * Geography slice 5 guard (backend docs/geography/02-plan.md, slice 5): the
 * Go backend is the ONLY writer of MarketplaceArea and GeographyRevision
 * (Go ADR-0003 §11, "Go only, from creation"). No source under
 * apps/backend/src or packages/database/src may write them, through Prisma or
 * raw SQL, and no seed is an exception. Unit tests are exempt.
 */

const MODELS = ["marketplaceArea", "geographyRevision"]
const TABLES = ["MarketplaceArea", "GeographyRevision"]
const WRITE_METHODS = ["create", "createMany", "createManyAndReturn", "update", "updateMany", "updateManyAndReturn", "upsert", "delete", "deleteMany"]

const prismaWrite = new RegExp(`\\.(${MODELS.join("|")})\\s*\\.\\s*(${WRITE_METHODS.join("|")})\\s*\\(`, "g")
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

describe("MarketplaceArea and GeographyRevision writes are the Go backend's (geography slice 5)", () => {
  const files = ROOTS.flatMap((r) => sources(join(repoRoot, r)))
  const rel = (p: string) => relative(repoRoot, p).split(sep).join("/")

  it("walks both roots", () => {
    expect(files.length).toBeGreaterThan(100)
    expect(files.some((f) => rel(f).startsWith("packages/database/src/"))).toBe(true)
  })

  it("no Express or packages/database source writes them", () => {
    const offenders = files.flatMap((f) => writesIn(readFileSync(f, "utf8")).map((w) => `${rel(f)}: ${w}`))
    expect(offenders).toEqual([])
  })

  it("the patterns catch what they must and nothing else", () => {
    expect(writesIn(`await prisma.marketplaceArea\n  .update({ where: { id } })`)).toEqual(["prisma marketplaceArea.update"])
    expect(writesIn(`tx.geographyRevision.createMany({})`)).toEqual(["prisma geographyRevision.createMany"])
    expect(writesIn(`prisma.marketplaceArea.findMany({})`)).toEqual([])
    expect(writesIn(`DELETE FROM "GeographyRevision" WHERE true`)).toEqual([`SQL DELETE FROM "GeographyRevision"`])
    expect(writesIn(`INSERT INTO "MarketplaceArea" ("id") VALUES ($1)`)).toEqual([`SQL INSERT INTO "MarketplaceArea"`])
    expect(writesIn(`SELECT * FROM "MarketplaceArea"`)).toEqual([])
  })
})
