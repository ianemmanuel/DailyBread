import { describe, expect, it } from "vitest"
import { readdirSync, readFileSync } from "node:fs"
import { join, relative, sep } from "node:path"
import { fileURLToPath } from "node:url"

/*
 * Customer Management guard (Go backend docs/table-ownership.md): the Go backend is
 * the only writer of who the customers are, their addresses and their markets. No
 * source under apps/backend/src or packages/database/src may write any of it, through
 * Prisma (a nested write too) or raw SQL. Unit tests are exempt.
 */

const MODELS = ["consumerAccount", "consumerAddress", "consumerMarket"]
const TABLES = ["ConsumerAccount", "ConsumerAddress", "ConsumerMarket"]
const WRITE_METHODS = ["create", "createMany", "createManyAndReturn", "update", "updateMany", "updateManyAndReturn", "upsert", "delete", "deleteMany"]

const prismaWrite = new RegExp(`\\.(${MODELS.join("|")})\\s*\\.\\s*(${WRITE_METHODS.join("|")})\\s*\\(`, "g")
/** The relations other models reach them by (schema.prisma). */
const RELATIONS = ["consumer", "customerAddresses", "consumerMarkets", "consumerAccount", "defaultForMarkets", "defaultAddress", "recreatedAs", "recreatedFrom"]
const nestedWrite = new RegExp(`\\b(${RELATIONS.join("|")})\\s*:\\s*\\{\\s*(create|createMany|connectOrCreate|update|updateMany|upsert|delete|deleteMany)\\s*:`, "g")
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
    ...[...src.matchAll(nestedWrite)].map((m) => `nested ${m[1]}.${m[2]}`),
    ...[...src.matchAll(rawWrite)].map((m) => `SQL ${m[1].toUpperCase()} "${m[2]}"`),
  ]
}

describe("customers, their addresses and their markets are the Go backend's (Customer Management Part 2)", () => {
  const files = ROOTS.flatMap((r) => sources(join(repoRoot, r)))
  const rel = (p: string) => relative(repoRoot, p).split(sep).join("/")

  it("walks both roots", () => {
    expect(files.length).toBeGreaterThan(100)
    expect(files.some((f) => rel(f).startsWith("packages/database/src/"))).toBe(true)
  })

  it("nothing writes them", () => {
    expect(files.flatMap((f) => writesIn(readFileSync(f, "utf8")).map((w) => `${rel(f)}: ${w}`))).toEqual([])
  })

  it("nothing serves them, or signs a customer in to", () => {
    const routes = files.filter((f) => rel(f).startsWith("apps/backend/src/modules/customer/")).map((f) => readFileSync(f, "utf8")).join("\n")
    expect([...routes.matchAll(/\.(get|post|put|patch|delete)\s*\(\s*"([^"]+)"/g)].map((m) => `${m[1]} ${m[2]}`)).toEqual(["get /hero-promotion"])
    expect(routes).not.toMatch(/customerAuthChain|verifyCustomerToken/)
  })

  it("the patterns catch what they must and nothing else", () => {
    expect(writesIn(`tx.consumerAccount\n  .create({})`)).toEqual(["prisma consumerAccount.create"])
    expect(writesIn(`prisma.consumerAccount.findUnique({})`)).toEqual([])
    expect(writesIn(`UPDATE "ConsumerAccount" SET "phone" = $1`)).toEqual([`SQL UPDATE "ConsumerAccount"`])
    for (const model of MODELS) expect(writesIn(`tx.${model}.updateMany({})`)).toEqual([`prisma ${model}.updateMany`])
    for (const table of TABLES) expect(writesIn(`DELETE FROM "${table}" WHERE`)).toEqual([`SQL DELETE FROM "${table}"`])
    expect(writesIn(`data: { consumer: { create: { email } } }`)).toEqual(["nested consumer.create"])
    expect(writesIn(`data: { consumer: { connect: { id } } }`)).toEqual([])
  })
})
