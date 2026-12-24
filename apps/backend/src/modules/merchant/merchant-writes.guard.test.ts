import { describe, expect, it } from "vitest"
import { readdirSync, readFileSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"

/*
 * Merchant Management guard (Go backend docs/merchant/PLAN.md 1.10, 2.8): the
 * Go backend is the ONLY writer of membership, invitations, suspension records,
 * legal entities, merchant and outlet applications, their review record,
 * appeals, operating formats, opening hours, availability overrides and
 * readiness policies. No source under apps/backend/src or
 * packages/database/src may write them, through Prisma or raw SQL. Express
 * READS MerchantMember (loadMerchantContext). Unit tests are exempt.
 */

const MODELS = ["merchantMember", "merchantMemberOutlet", "merchantInvitation", "merchantInvitationOutlet",
  "merchantSuspension", "outletSuspension", "legalEntity",
  "merchantApplication", "outletApplication", "reviewCase", "reviewSubmission", "reviewDecision", "reviewRevisionItem", "reviewAssignment",
  "merchantAppeal", "operatingFormat", "operatingFormatCountry",
  "outletOperatingHours", "merchantOperatingHours", "outletAvailabilityOverride", "outletReadinessPolicy"]
const TABLES = ["MerchantMember", "MerchantMemberOutlet", "MerchantInvitation", "MerchantInvitationOutlet",
  "MerchantSuspension", "OutletSuspension", "LegalEntity",
  "MerchantApplication", "OutletApplication", "ReviewCase", "ReviewSubmission", "ReviewDecision", "ReviewRevisionItem", "ReviewAssignment",
  "MerchantAppeal", "OperatingFormat", "OperatingFormatCountry",
  "OutletOperatingHours", "MerchantOperatingHours", "OutletAvailabilityOverride", "OutletReadinessPolicy"]
const WRITE_METHODS = ["create", "createMany", "createManyAndReturn", "update", "updateMany", "updateManyAndReturn", "upsert", "delete", "deleteMany"]

const prismaWrite = new RegExp(`\\.(${MODELS.join("|")})\\s*\\.\\s*(${WRITE_METHODS.join("|")})\\s*\\(`, "g")
const rawWrite = new RegExp(`(INSERT\\s+INTO|UPDATE|DELETE\\s+FROM)\\s+\\\\?"(${TABLES.join("|")})\\\\?"`, "gi")

// An account is born only from an approved application; Express still updates
// its commission and payout hold.
const accountBirth = /\.merchantAccount\s*\.\s*(create|createMany|createManyAndReturn|upsert|delete|deleteMany)\s*\(/g

const repoRoot = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..", "..", "..", "..")
const FORMAT_SEED = "packages/database/src/seed/merchant/business-taxonomy.seed.ts"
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
    ...[...src.matchAll(accountBirth)].map((m) => `prisma merchantAccount.${m[1]}`),
    ...[...src.matchAll(rawWrite)].map((m) => `SQL ${m[1].toUpperCase()} "${m[2]}"`),
  ]
}

describe("Merchant membership, suspension, legal-entity, application, review and appeal writes are the Go backend's", () => {
  const files = ROOTS.flatMap((r) => sources(join(repoRoot, r)))
  const rel = (p: string) => relative(repoRoot, p).split(sep).join("/")

  it("walks both roots", () => {
    expect(files.length).toBeGreaterThan(100)
    expect(files.some((f) => rel(f).startsWith("packages/database/src/"))).toBe(true)
  })

  it("no Express or packages/database source writes them", () => {
    const offenders: string[] = []
    for (const f of files) {
      for (const w of writesIn(readFileSync(f, "utf8"))) {
        // The bootstrap seed creates a missing format and never changes one.
        if (rel(f) === FORMAT_SEED && w === "prisma operatingFormat.upsert") continue
        offenders.push(`${rel(f)}: ${w}`)
      }
    }
    expect(offenders).toEqual([])
  })

  it("the format seed only creates", () => {
    const src = readFileSync(join(repoRoot, FORMAT_SEED), "utf8")
    expect(src.slice(src.indexOf("operatingFormat.upsert"))).toMatch(/update: \{\},/)
  })

  it("the patterns catch what they must and nothing else", () => {
    expect(writesIn(`await prisma.merchantMember\n  .update({ where: { id } })`)).toEqual(["prisma merchantMember.update"])
    expect(writesIn(`tx.legalEntity.create({})`)).toEqual(["prisma legalEntity.create"])
    expect(writesIn(`prisma.merchantMember.findFirst({})`)).toEqual([])
    expect(writesIn(`prisma.merchantMemberFoo.update({})`)).toEqual([])
    expect(writesIn(`UPDATE "OutletSuspension" SET "liftedAt" = now()`)).toEqual([`SQL UPDATE "OutletSuspension"`])
    expect(writesIn(`INSERT INTO \\"MerchantInvitation\\" (id)`)).toEqual([`SQL INSERT INTO "MerchantInvitation"`])
    expect(writesIn(`SELECT * FROM "MerchantMember"`)).toEqual([])
    expect(writesIn(`tx.merchantAccount.create({})`)).toEqual(["prisma merchantAccount.create"])
    expect(writesIn(`tx.merchantAccount.update({})`)).toEqual([])
    expect(writesIn(`tx.merchantAppeal.updateMany({})`)).toEqual(["prisma merchantAppeal.updateMany"])
    expect(writesIn(`SELECT "status" FROM "MerchantApplication" WHERE "id" = $1 FOR UPDATE`)).toEqual([])
  })
})
