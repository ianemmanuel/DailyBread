import { describe, expect, it } from "vitest"
import { readdirSync, readFileSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"

/*
 * Merchant PLAN 1.7 / 1.8 guard: the Go backend is the single writer of the
 * merchant PROFILE and of the OUTLET's identity, location, delivery terms,
 * review status, primary flag and — through Compliance alone — clearance.
 *
 * What Express may still write, and nothing else (the documented column split,
 * backend docs/table-ownership.md):
 *
 *   MerchantProfile.staleNotifiedAt   the stale-flag sweep's "already notified" mark
 *   Outlet.merchantDisabledAt,
 *   Outlet.temporarilyClosedUntil     the merchant's availability
 *   Outlet.adminStatus                the interim compliance marker (the expiry
 *                                     cron's suspension and its lift on approval)
 *
 * Outlet.clearanceStatus / clearanceUpdatedAt are written by NO Express source:
 * the document workflows only ask Go's Compliance to hold and recompute
 * (src/lib/compliance). Unit tests are exempt.
 */

const WRITE_METHODS = ["create", "createMany", "createManyAndReturn", "update", "updateMany", "updateManyAndReturn", "upsert", "delete", "deleteMany"]
const prismaWrite = (model: string) => new RegExp(`\\.${model}\\s*\\.\\s*(${WRITE_METHODS.join("|")})\\s*\\(`, "g")
const rawWrite = (table: string) => new RegExp(`(INSERT\\s+INTO|UPDATE|DELETE\\s+FROM)\\s+\\\\?"${table}\\\\?"`, "gi")

const ALLOWED = {
  merchantProfile: new Set(["staleNotifiedAt"]),
  outlet         : new Set(["merchantDisabledAt", "temporarilyClosedUntil", "adminStatus"]),
}

const repoRoot = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..", "..", "..", "..")
const ROOTS = ["apps/backend/src", "packages/database/src"]

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name)
    if (e.isDirectory()) return e.name === "node_modules" || e.name === "generated" ? [] : sources(p)
    return /\.(ts|tsx|mts|js|mjs|sql)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : []
  })
}

const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1")

/** The text of the object literal after `data:` in the call that starts at `from`. */
function dataLiteral(src: string, from: number): string | null {
  const m = /\bdata\s*:\s*\{/.exec(src.slice(from))
  if (!m) return null
  let i = from + m.index + m[0].length - 1
  const start = i
  let depth = 0
  for (; i < src.length; i++) {
    if (src[i] === "{") depth++
    else if (src[i] === "}" && --depth === 0) return src.slice(start, i + 1)
  }
  return null
}

/** Every property written by the Prisma writes to `model` in src, or "?" when unreadable. */
export function writtenColumns(src: string, model: "merchantProfile" | "outlet"): string[] {
  const code = stripComments(src)
  const out: string[] = []
  for (const m of code.matchAll(prismaWrite(model))) {
    if (m[1] === "delete" || m[1] === "deleteMany") { out.push(`${m[1]}`); continue }
    const lit = dataLiteral(code, m.index!)
    if (lit === null) { out.push("?"); continue }
    // Property names: an identifier followed by a colon, plus shorthand and spreads.
    for (const k of lit.matchAll(/([A-Za-z_][A-Za-z0-9_]*)\s*:/g)) out.push(k[1]!)
    for (const k of lit.matchAll(/[{,]\s*([A-Za-z_][A-Za-z0-9_]*)\s*(?=[,}])/g)) out.push(k[1]!)
    if (/\.\.\./.test(lit)) out.push("...spread")
  }
  return out
}

describe("profile and outlet writes are the Go backend's (merchant PLAN 1.7, 1.8)", () => {
  const files = ROOTS.flatMap((r) => sources(join(repoRoot, r)))
  const rel = (p: string) => relative(repoRoot, p).split(sep).join("/")

  it("walks both roots", () => {
    expect(files.length).toBeGreaterThan(100)
    expect(files.some((f) => rel(f).startsWith("packages/database/src/"))).toBe(true)
  })

  for (const model of ["merchantProfile", "outlet"] as const) {
    it(`Express writes only the documented ${model} columns`, () => {
      const offenders: string[] = []
      for (const f of files) {
        const src = readFileSync(f, "utf8")
        for (const c of writtenColumns(src, model)) {
          if (!ALLOWED[model].has(c)) offenders.push(`${rel(f)}: prisma ${model} writes ${c}`)
        }
      }
      expect(offenders).toEqual([])
    })
  }

  it("no Express source writes either table through raw SQL", () => {
    const offenders: string[] = []
    for (const f of files) {
      const src = readFileSync(f, "utf8")
      for (const t of ["MerchantProfile", "Outlet"]) {
        for (const m of src.matchAll(rawWrite(t))) offenders.push(`${rel(f)}: SQL ${m[1]!.toUpperCase()} "${t}"`)
      }
    }
    expect(offenders).toEqual([])
  })

  it("nothing writes the clearance columns (only Go's Compliance does)", () => {
    const offenders: string[] = []
    for (const f of files) {
      const src = stripComments(readFileSync(f, "utf8"))
      for (const m of src.matchAll(/\bdata\s*:\s*\{[^}]*\bclearance(Status|UpdatedAt)\b/g)) offenders.push(`${rel(f)}: ${m[0].slice(0, 40)}`)
    }
    expect(offenders).toEqual([])
  })

  it("the patterns catch what they must and nothing else", () => {
    expect(writtenColumns(`prisma.outlet.update({ where: { id }, data: { name: "x", adminStatus: "A" } })`, "outlet")).toEqual(["name", "adminStatus"])
    expect(writtenColumns(`tx.outlet\n.create({ data: { merchantId, cityId } })`, "outlet")).toEqual(["merchantId", "cityId"])
    expect(writtenColumns(`prisma.outlet.update({ where: { id }, data: { ...(x ? { name } : {}) } })`, "outlet")).toContain("...spread")
    expect(writtenColumns(`prisma.outlet.delete({ where: { id } })`, "outlet")).toEqual(["delete"])
    expect(writtenColumns(`prisma.outlet.update({ where: { id }, // data: { name: 1 }\n data: { merchantDisabledAt: null } })`, "outlet")).toEqual(["merchantDisabledAt"])
    expect(writtenColumns(`prisma.outlet.findMany({ where: { name: "x" } })`, "outlet")).toEqual([])
    expect(writtenColumns(`prisma.outletDocument.update({ data: { status: 1 } })`, "outlet")).toEqual([])
    expect(writtenColumns(`prisma.merchantProfile.update({ data: { isPublished: true } })`, "merchantProfile")).toEqual(["isPublished"])
  })
})
