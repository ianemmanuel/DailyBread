import { describe, expect, it } from "vitest"
import { readdirSync, readFileSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"

/*
 * Geography slice 6 guard (backend docs/geography/02-plan.md, slice 6): the
 * Go backend is the ONLY writer of OperationalZone
 * (Go ADR-0003 §11, "Go only, from creation"). No source under
 * apps/backend/src or packages/database/src may write them, through Prisma or
 * raw SQL, and no seed is an exception. Unit tests are exempt.
 */

const MODELS = ["operationalZone"]
const TABLES = ["OperationalZone"]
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

describe("OperationalZone writes are the Go backend's (geography slice 6)", () => {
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
    expect(writesIn(`await prisma.operationalZone\n  .update({ where: { id } })`)).toEqual(["prisma operationalZone.update"])
    expect(writesIn(`tx.operationalZone.createMany({})`)).toEqual(["prisma operationalZone.createMany"])
    expect(writesIn(`prisma.operationalZone.findMany({})`)).toEqual([])
    expect(writesIn(`prisma.zone.update({})`)).toEqual([]) // another table's name (the legacy Zone, dropped in slice 12) is not matched
    expect(writesIn(`DELETE FROM "OperationalZone" WHERE true`)).toEqual([`SQL DELETE FROM "OperationalZone"`])
    expect(writesIn(`INSERT INTO "OperationalZone" ("id") VALUES ($1)`)).toEqual([`SQL INSERT INTO "OperationalZone"`])
    expect(writesIn(`UPDATE "Zone" SET "name" = $1`)).toEqual([])
    expect(writesIn(`SELECT * FROM "OperationalZone"`)).toEqual([])
  })
})
