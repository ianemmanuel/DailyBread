import { describe, expect, it } from "vitest"
import { readdirSync, readFileSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"
import { ADMIN_V1_MOUNTS } from "@/modules/admin/routes/v1"
import merchantV1 from "@/modules/merchant/routes/v1"

/*
 * Merchant PLAN Part 3 guard: the Go backend's Compliance is the single writer
 * of documents, requirements, cases, waivers and inspections, and of the
 * suspension records. No Express source writes them, no Express route serves
 * them, no Express job touches them.
 *
 * Reads that stay until Part 4 (Go docs/table-ownership.md): the admin
 * session's Compliance dot, an outlet's readiness, and Finance's look-up of
 * the PAYOUT_ACCOUNT document type.
 */

const TABLES = [
  "MerchantDocument", "OutletDocument", "DocumentTypeConfig", "DocumentTypeMerchantType", "OutletDocumentInheritance",
  "DocumentRequirement", "ApplicationRequirementSet", "DocumentDecision", "MerchantComplianceCase", "MerchantComplianceWaiver",
  "OutletInspection", "InspectionEvidence", "MerchantSuspension", "OutletSuspension",
]
const WRITES = "create|createMany|createManyAndReturn|update|updateMany|updateManyAndReturn|upsert|delete|deleteMany"

/** Development data: Finance's seed adds the kind of proof a country asks for. */
const SEEDS = new Map([["packages/database/src/seed/finance/payout-verification.seed.ts", "DocumentTypeConfig"]])

const repoRoot = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..", "..", "..", "..")

/** The relation fields that lead to a Compliance table, from the Prisma schema: a nested write through one is a write to it. */
const RELATIONS = [...readFileSync(join(repoRoot, "packages/database/prisma/schema.prisma"), "utf8")
  .matchAll(new RegExp(`^\\s+(\\w+)\\s+(${TABLES.join("|")})(\\[\\])?(?=[\\s?])`, "gm"))]
  .map(([, field, table, list]) => ({ field: field!, table: table!, list: !!list }))
/** Linking or unlinking writes the row on the many side only. */
const NESTED = "create|createMany|connectOrCreate|update|updateMany|upsert|delete|deleteMany"
const LINKS  = "connect|disconnect|set"

/** Each Compliance table src writes, by Prisma or raw SQL. */
export function complianceWrites(src: string): string[] {
  const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1")
  /** A write method called on what precedes it: .update( or ["update"]( */
  const write = `\\s*(?:\\??\\.\\s*(?:${WRITES})|(?:\\?\\.)?\\[\\s*["'\`](?:${WRITES})["'\`]\\s*\\])\\s*\\(`
  const lower = code.toLowerCase()
  return TABLES.filter((t) => {
    if (RELATIONS.some((r) => r.table === t && code.includes(r.field) && new RegExp(`\\b${r.field}\\s*:\\s*\\{\\s*(?:${r.list ? `${NESTED}|${LINKS}` : NESTED})\\s*:`).test(code))) return true
    if (!lower.includes(t.toLowerCase())) return false // every pattern below names the model or the table
    const model = t[0]!.toLowerCase() + t.slice(1)
    const access = `(?:\\.\\s*${model}\\b|\\[\\s*["'\`]${model}["'\`]\\s*\\])` // .model or ["model"]
    // Names the model was given: const { model } = db, const { model: name } = db, const name = db.model
    const names = [
      ...[...code.matchAll(new RegExp(`\\{[^{}]*\\b${model}\\b\\s*(?::\\s*(\\w+))?[^{}]*\\}\\s*(?::[^=;]+)?=[^=>]`, "g"))].map((m) => m[1] ?? model),
      ...[...code.matchAll(new RegExp(`\\b(\\w+)\\s*(?::[^=;]+)?=\\s*[\\w.()]*${access}(?!\\s*(?:\\??\\.|\\[|\\())`, "g"))].map((m) => m[1]!),
    ]
    return new RegExp(access + write).test(code)
      || names.some((n) => new RegExp(`(?<![\\w.])${n}${write}`).test(code))
      || new RegExp(`(INSERT\\s+INTO|UPDATE|DELETE\\s+FROM|MERGE\\s+INTO|TRUNCATE(\\s+TABLE)?)\\s+(ONLY\\s+)?(\\\\?"?\\w+\\\\?"?\\s*\\.\\s*)?\\\\?"${t}\\\\?"`, "i").test(code)
  })
}

const rel = (p: string) => relative(repoRoot, p).split(sep).join("/")

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name)
    if (e.isDirectory()) return e.name === "node_modules" || e.name === "generated" ? [] : sources(p)
    return /\.(ts|tsx|mts|js|mjs|sql)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : []
  })
}

interface Layer { route?: { path: string }; handle?: { stack?: Layer[] }; regexp?: RegExp }

describe("documents and compliance are the Go backend's (merchant PLAN Part 3)", () => {
  it("no Express source writes a Compliance table or a suspension", () => {
    const files = ["apps/backend/src", "packages/database/src"].flatMap((r) => sources(join(repoRoot, r)))
    expect(files.length).toBeGreaterThan(100)
    const offenders = files.flatMap((f) => complianceWrites(readFileSync(f, "utf8"))
      .filter((t) => SEEDS.get(rel(f)) !== t)
      .map((t) => `${rel(f)} writes ${t}`))
    expect(offenders).toEqual([])
  })

  it("the ERP's document, compliance and inspection routes are gone; Finance's reminder stays", () => {
    const routes = ADMIN_V1_MOUNTS.flatMap(([prefix, router]) =>
      (router as unknown as { stack: Layer[] }).stack.flatMap((l) => (l.route ? [prefix + l.route.path] : [])))
    expect(routes.length).toBeGreaterThan(20)
    expect(routes.filter((r) => /document|compliance|inspection/i.test(r)))
      .toEqual(["/merchants/compliance/merchant/:merchantId/notify-payout"])
  })

  it("the merchant's document and inspection routes are gone", () => {
    const paths = (ls: Layer[]): string[] => ls.flatMap((l) => (l.route ? [l.route.path] : paths(l.handle?.stack ?? [])))
    const all = paths((merchantV1 as unknown as { stack: Layer[] }).stack)
    expect(all).toContain("/:id/operating-hours")
    expect(all.filter((p) => /document|inspection|presign|upsert/i.test(p) && !/payout|proof|image|media/i.test(p))).toEqual([])
  })

  it("no document or compliance job is left", () => {
    expect(readdirSync(join(repoRoot, "apps/backend/src/jobs/merchant")).filter((f) => /document|compliance|expiry/.test(f))).toEqual([])
  })

  it("knows the relations that lead to a Compliance table", () => {
    expect(RELATIONS.length).toBeGreaterThan(TABLES.length)
    expect(RELATIONS.map((r) => r.table)).toEqual(expect.arrayContaining(["MerchantDocument", "OutletDocument", "MerchantSuspension", "OutletSuspension"]))
  })

  it.each([
    [`prisma.merchantAccount.update({ where: { id }, data: { documents: { create: { storageKey } } } })`, "MerchantDocument"],
    [`tx.outlet.update({ data: { suspensions: { updateMany: { where: {}, data: {} } } } })`, "OutletSuspension"],
    [`tx.merchantAccount.update({ data: { documents: { connect: [{ id }] } } })`, "MerchantDocument"],
    [`prisma["merchantDocument"].update({})`, "MerchantDocument"],
    [`prisma['outletDocument']["deleteMany"]({})`, "OutletDocument"],
    [`prisma.merchantDocument["create"]({})`, "MerchantDocument"],
    [`prisma.merchantDocument?.update({})`, "MerchantDocument"],
    [`const { merchantDocument } = prisma; await merchantDocument.update({})`, "MerchantDocument"],
    [`const { user, outletInspection: visits } = tx\nawait visits.create({})`, "OutletInspection"],
    [`const docs = prisma.outletDocument\nawait docs.upsert({})`, "OutletDocument"],
    ["await prisma.$executeRaw`UPDATE public.\"OutletDocument\" SET x = 1`", "OutletDocument"],
    [`await db.query("DELETE FROM \\"public\\".\\"DocumentDecision\\"")`, "DocumentDecision"],
    ["prisma.$executeRaw`INSERT INTO \"public\" . \"DocumentRequirement\" (x) VALUES (1)`", "DocumentRequirement"],
  ])("catches %s", (src, table) => expect(complianceWrites(src)).toContain(table))

  it.each([
    `const { merchantDocument } = prisma; await merchantDocument.findMany({})`,
    `prisma["merchantDocument"].findMany({})`,
    `prisma.merchantAccount.findMany({ include: { documents: { where: { status: "APPROVED" } } } })`,
    `prisma.merchantAccount.findFirst({ where: { suspensions: { none: { liftedAt: null } } } })`,
    `const docs = await prisma.merchantDocument.findMany({}); other.update({})`,
    "prisma.$queryRaw`SELECT 1 FROM public.\"OutletDocument\" FOR UPDATE`",
  ])("leaves a read alone: %s", (src) => expect(complianceWrites(src)).toEqual([]))

  it("the patterns catch what they must and nothing else", () => {
    expect(complianceWrites(`await tx.merchantDocument\n  .updateMany({})`)).toEqual(["MerchantDocument"])
    expect(complianceWrites("await prisma.$executeRaw`UPDATE \"OutletInspection\" SET x = 1`")).toEqual(["OutletInspection"])
    expect(complianceWrites(`prisma.outletSuspension.create({})`)).toEqual(["OutletSuspension"])
    expect(complianceWrites(`prisma.merchantDocument.findMany({}); prisma.payoutAccountProof.create({}) // prisma.outletDocument.delete()`)).toEqual([])
  })
})
