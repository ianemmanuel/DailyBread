import { describe, expect, it } from "vitest"
import { readdirSync, readFileSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"

/*
 * Geography slice 11 guard (backend docs/geography/02-plan.md, slice 11): the Go
 * backend is the ONLY runtime writer of City (create, update, activate,
 * deactivate). No source under apps/backend/src or packages/database/src may
 * write it, through Prisma or raw SQL. Express still READS City (scope checks,
 * outlet and document-type validation, the legacy zone and market-signal
 * routes until slice 12). Unit tests are exempt. There is no seed exception: the
 * seeds under packages/database/src do not write City.
 */

const MODELS = ["city"]
const TABLES = ["City"]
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

describe("City writes are the Go backend's (geography slice 11)", () => {
  const files = ROOTS.flatMap((r) => sources(join(repoRoot, r)))
  const rel = (p: string) => relative(repoRoot, p).split(sep).join("/")

  it("walks both roots", () => {
    expect(files.length).toBeGreaterThan(100)
    expect(files.some((f) => rel(f).startsWith("packages/database/src/"))).toBe(true)
  })

  it("no Express or packages/database source writes City", () => {
    const offenders: string[] = []
    for (const f of files) {
      for (const w of writesIn(readFileSync(f, "utf8"))) offenders.push(`${rel(f)}: ${w}`)
    }
    expect(offenders).toEqual([])
  })

  it("the patterns catch what they must and nothing else", () => {
    expect(writesIn(`await prisma.city\n  .update({ where: { id } })`)).toEqual(["prisma city.update"])
    expect(writesIn(`tx.city.upsert({})`)).toEqual(["prisma city.upsert"])
    expect(writesIn(`prisma.city.findMany({})`)).toEqual([])
    expect(writesIn(`prisma.cityFoo.update({})`)).toEqual([])
    expect(writesIn(`UPDATE "City" SET "status" = 'ACTIVE'`)).toEqual([`SQL UPDATE "City"`])
    expect(writesIn(`INSERT INTO \\"City\\" (id)`)).toEqual([`SQL INSERT INTO "City"`])
    expect(writesIn(`UPDATE "CityFoo" SET`)).toEqual([])
    expect(writesIn(`SELECT * FROM "City"`)).toEqual([])
  })
})
