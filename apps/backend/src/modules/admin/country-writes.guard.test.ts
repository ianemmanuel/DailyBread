import { describe, expect, it } from "vitest"
import { readdirSync, readFileSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"

/*
 * Geography slice 4 guard (backend docs/geography/02-plan.md, slice 4): the Go
 * backend is the ONLY runtime writer of Country (activate, deactivate, the two
 * readiness milestones, the inspection policy, C4–C10). No source under
 * apps/backend/src or packages/database/src may write it, through Prisma or
 * raw SQL. Express still READS Country. Unit tests are exempt.
 *
 * Two exceptions, both bootstrap seeds run by `pnpm db:seed` (never by a
 * server), and both limited to reference-data columns that no Go route writes
 * (backend docs/table-ownership.md, "Go only: Country"):
 *   - seed/geography/countries.seed.ts — upserts the 193-country dataset:
 *     name, slug, currency, currencySymbol, phoneCode, timezones; `status`
 *     (INACTIVE) only when it creates a row;
 *   - seed/finance/backfill-country-currency.seed.ts — fills a null
 *     currencyCode.
 * Neither may touch the columns Go owns (checked below).
 */

const MODELS = ["country"]
const TABLES = ["Country"]
const WRITE_METHODS = ["create", "createMany", "createManyAndReturn", "update", "updateMany", "updateManyAndReturn", "upsert", "delete", "deleteMany"]

const prismaWrite = new RegExp(`\\.(${MODELS.join("|")})\\s*\\.\\s*(${WRITE_METHODS.join("|")})\\s*\\(`, "g")
const rawWrite = new RegExp(`(INSERT\\s+INTO|UPDATE|DELETE\\s+FROM)\\s+\\\\?"(${TABLES.join("|")})\\\\?"`, "gi")

const SEED_EXCEPTIONS: Record<string, string[]> = {
  "packages/database/src/seed/geography/countries.seed.ts": ["prisma country.upsert"],
  "packages/database/src/seed/finance/backfill-country-currency.seed.ts": ["prisma country.update"],
}
// The columns Go's country writes own; a seed exception must not name them.
const GO_COLUMNS = /readyForMerchantOnboarding|merchantOnboardingReady|readyForCustomerOperations|customerOperationsReady|outletInspectionPolicy/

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

describe("Country writes are the Go backend's (geography slice 4)", () => {
  const files = ROOTS.flatMap((r) => sources(join(repoRoot, r)))
  const rel = (p: string) => relative(repoRoot, p).split(sep).join("/")

  it("walks both roots", () => {
    expect(files.length).toBeGreaterThan(100)
    expect(files.some((f) => rel(f).startsWith("packages/database/src/"))).toBe(true)
  })

  it("no Express or packages/database source writes Country, but the two bootstrap seeds", () => {
    const offenders: string[] = []
    const seen: Record<string, string[]> = {}
    for (const f of files) {
      const writes = writesIn(readFileSync(f, "utf8"))
      if (writes.length === 0) continue
      const r = rel(f)
      if (r in SEED_EXCEPTIONS) {
        seen[r] = writes
        continue
      }
      offenders.push(...writes.map((w) => `${r}: ${w}`))
    }
    expect(offenders).toEqual([])
    // The exceptions are exactly what they say (no vacuous pass, no extra write).
    expect(seen).toEqual(SEED_EXCEPTIONS)
  })

  it("the seed exceptions never name a column Go owns", () => {
    for (const f of Object.keys(SEED_EXCEPTIONS)) {
      expect(GO_COLUMNS.test(readFileSync(join(repoRoot, f), "utf8")), f).toBe(false)
    }
  })

  it("the patterns catch what they must and nothing else", () => {
    expect(writesIn(`await prisma.country\n  .update({ where: { id } })`)).toEqual(["prisma country.update"])
    expect(writesIn(`tx.country.upsert({})`)).toEqual(["prisma country.upsert"])
    expect(writesIn(`prisma.country.findMany({})`)).toEqual([])
    expect(writesIn(`prisma.countryPaymentMethod.update({})`)).toEqual([])
    expect(writesIn(`UPDATE "Country" SET "status" = 'ACTIVE'`)).toEqual([`SQL UPDATE "Country"`])
    expect(writesIn(`UPDATE "CountryFinancialConfig" SET`)).toEqual([])
    expect(writesIn(`SELECT * FROM "Country"`)).toEqual([])
  })
})
