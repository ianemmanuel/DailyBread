import { describe, expect, it } from "vitest"
import { readdirSync, readFileSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"

/*
 * Geography slice 7 guard (backend docs/geography/02-plan.md, slice 7): the
 * Go backend is the ONLY writer of GeographicRestriction
 * (Go ADR-0003 §11, "Go only, from creation"). No source under
 * apps/backend/src or packages/database/src may write them, through Prisma or
 * raw SQL, and no seed is an exception. Unit tests are exempt.
 */

const MODELS = ["geographicRestriction"]
const TABLES = ["GeographicRestriction"]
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

describe("GeographicRestriction writes are the Go backend's (geography slice 7)", () => {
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
    expect(writesIn(`await prisma.geographicRestriction\n  .update({ where: { id } })`)).toEqual(["prisma geographicRestriction.update"])
    expect(writesIn(`tx.geographicRestriction.createMany({})`)).toEqual(["prisma geographicRestriction.createMany"])
    expect(writesIn(`prisma.geographicRestriction.findMany({})`)).toEqual([])
    expect(writesIn(`prisma.marketplaceArea.update({})`)).toEqual([]) // another table
    expect(writesIn(`DELETE FROM "GeographicRestriction" WHERE true`)).toEqual([`SQL DELETE FROM "GeographicRestriction"`])
    expect(writesIn(`INSERT INTO "GeographicRestriction" ("id") VALUES ($1)`)).toEqual([`SQL INSERT INTO "GeographicRestriction"`])
    expect(writesIn(`UPDATE "OperationalZone" SET "name" = $1`)).toEqual([])
    expect(writesIn(`SELECT * FROM "GeographicRestriction"`)).toEqual([])
  })
})
