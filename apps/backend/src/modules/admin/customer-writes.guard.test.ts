import { describe, expect, it } from "vitest"
import { readdirSync, readFileSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"

/*
 * Customer Management Part 1 guard (Go backend docs/table-ownership.md): the Go
 * backend writes ConsumerAccount. Until Part 2 moves the address book, Express
 * keeps ONE column of it, countryId, the hint a first address leaves. No source
 * under apps/backend/src or packages/database/src may write anything else of it,
 * through Prisma or raw SQL. Unit tests are exempt.
 */

const MODELS = ["consumerAccount"]
const TABLES = ["ConsumerAccount"]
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

/** The columns an update of ConsumerAccount sets, read off its `data: { … }`. */
function columnsSet(src: string): string[] {
  return [...src.matchAll(/\.consumerAccount\s*\.\s*update(?:Many)?\s*\(\s*\{[\s\S]*?data\s*:\s*\{([^}]*)\}/g)]
    .flatMap((m) => m[1]!.split(",").map((f) => f.split(":")[0]!.trim()).filter(Boolean))
}

describe("ConsumerAccount is the Go backend's, but for countryId (Customer Management Part 1)", () => {
  const files = ROOTS.flatMap((r) => sources(join(repoRoot, r)))
  const rel = (p: string) => relative(repoRoot, p).split(sep).join("/")

  it("walks both roots", () => {
    expect(files.length).toBeGreaterThan(100)
    expect(files.some((f) => rel(f).startsWith("packages/database/src/"))).toBe(true)
  })

  it("only the address book writes it, and only countryId", () => {
    const offenders = files.flatMap((f) => writesIn(readFileSync(f, "utf8")).map((w) => `${rel(f)}: ${w}`))
    const ADDRESS_BOOK = "apps/backend/src/modules/customer/services/customer.address.service.ts"
    expect([...new Set(offenders)]).toEqual([`${ADDRESS_BOOK}: prisma consumerAccount.updateMany`])
    const src = readFileSync(join(repoRoot, ADDRESS_BOOK), "utf8")
    expect(columnsSet(src)).toEqual(writesIn(src).map(() => "countryId"))
  })

  it("the patterns catch what they must and nothing else", () => {
    expect(writesIn(`tx.consumerAccount\n  .create({})`)).toEqual(["prisma consumerAccount.create"])
    expect(writesIn(`prisma.consumerAccount.findUnique({})`)).toEqual([])
    expect(writesIn(`UPDATE "ConsumerAccount" SET "phone" = $1`)).toEqual([`SQL UPDATE "ConsumerAccount"`])
    expect(columnsSet(`db.consumerAccount.update({ where: { id }, data: { countryId, phone: null } })`)).toEqual(["countryId", "phone"])
  })
})
