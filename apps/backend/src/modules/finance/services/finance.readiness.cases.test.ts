import { describe, it, expect, afterEach } from "vitest"
import { existsSync, readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { FINANCIAL_READINESS_REASON_LABELS } from "@repo/types/enums"
import {
  computeFinancialReadiness,
  type ReadinessInputs,
  type ReadinessAccountSnapshot,
  type ReadinessMethodInput,
} from "./finance.readiness.compute"

/*
 * The shared readiness fixture. The Go backend keeps a TEMPORARY read-only
 * copy of computeFinancialReadiness for the country launch checklist it
 * serves (Go ADR-0003 decision 10; removed when the Finance module moves to
 * Go). This file is what keeps the two equal:
 *
 *   finance.readiness.cases.json  — generated cases, EXPECTED values computed
 *                                   by this (authoritative) TypeScript rule
 *   Go: internal/modules/finance/internal/readiness/testdata/cases.json
 *                                 — a byte-for-byte copy; the Go test runs
 *                                   its port over every case
 *
 * Changing the rule: change compute.ts, regenerate with
 *   UPDATE_READINESS_CASES=1 npx vitest run finance.readiness.cases
 * and copy the JSON into the Go backend in the same piece of work (both
 * tests compare the two files whenever both repositories are present; CI
 * here has the Go backend at .go-backend).
 */

const CASES_FILE = resolve(__dirname, "finance.readiness.cases.json")
const GO_COPY = "internal/modules/finance/internal/readiness/testdata/cases.json"
const GO_REPOS = [
  resolve(__dirname, "../../../../../../.go-backend"), // CI checkout
  resolve(__dirname, "../../../../../../../backend"),  // the local workspace
]

interface Case {
  name      : string
  production: boolean
  inputs    : ReadinessInputs
  expected  : ReturnType<typeof computeFinancialReadiness>
}

// A small deterministic PRNG, so the generated set never changes by itself.
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

const STATUSES     = ["ACTIVE", "DRAFT", "SUSPENDED", "DISABLED"]
const ENVIRONMENTS = ["TEST", "LIVE"]
const CAPABILITIES = [
  "COLLECTION_CARD", "COLLECTION_MOBILE_MONEY", "COLLECTION_BANK_TRANSFER", "REFUND",
  "BANK_ACCOUNT_RESOLUTION", "PAYOUT_BANK", "PAYOUT_MOBILE_MONEY", "WEBHOOKS", "BANK_LIST",
]
const METHOD_TYPES = ["CARD", "MOBILE_MONEY", "BANK", "BANK_TRANSFER", "DIGITAL_WALLET", "CASH"]

function generate(): Omit<Case, "expected">[] {
  const r = rng(20261208)
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)]
  const chance = (p: number) => r() < p
  const healthy = chance

  const account = (production: boolean): ReadinessAccountSnapshot => ({
    status               : healthy(0.75) ? "ACTIVE" : pick(STATUSES),
    providerStatus       : chance(0.1) ? null : healthy(0.85) ? "ACTIVE" : "INACTIVE",
    environment          : healthy(0.8) ? (production ? "LIVE" : "TEST") : pick(ENVIRONMENTS),
    enabledCapabilities  : CAPABILITIES.filter(() => chance(0.45)),
    adapterAvailable     : healthy(0.85),
    credentialsResolvable: healthy(0.85),
  })
  // Methods may share one account object, as rows wired to the same account do.
  const methods = (pool: ReadinessAccountSnapshot[]): ReadinessMethodInput[] =>
    Array.from({ length: Math.floor(r() * 4) }, () => ({
      type   : pick(METHOD_TYPES),
      account: chance(0.15) ? null : pick(pool),
    }))

  const cases: Omit<Case, "expected">[] = [
    { name: "no config", production: false,
      inputs: { config: null, currency: null, inboundMethods: [], outboundMethods: [], bankVerificationAccount: null } },
  ]

  // A ready country per environment, then each with one thing broken.
  for (const production of [false, true]) {
    const env = production ? "LIVE" : "TEST"
    const ok = (caps: string[]): ReadinessAccountSnapshot => ({ status: "ACTIVE", providerStatus: "ACTIVE", environment: env,
      enabledCapabilities: caps, adapterAvailable: true, credentialsResolvable: true })
    const ready = (): ReadinessInputs => {
      const collect = ok(["COLLECTION_CARD", "COLLECTION_MOBILE_MONEY"])
      const pay = ok(["PAYOUT_BANK", "PAYOUT_MOBILE_MONEY"])
      return {
        config: { status: "ACTIVE", currencyCode: "KES", collectionsEnabled: true, payoutsEnabled: true, bankVerificationMode: "PROVIDER" },
        currency: { status: "ACTIVE" },
        inboundMethods: [{ type: "CARD", account: collect }, { type: "MOBILE_MONEY", account: collect }],
        outboundMethods: [{ type: "BANK", account: pay }],
        bankVerificationAccount: ok(["BANK_ACCOUNT_RESOLUTION", "BANK_LIST"]),
      }
    }
    const faults: [string, (i: ReadinessInputs) => void][] = [
      ["ready", () => {}],
      ["config draft", (i) => { i.config!.status = "DRAFT" }],
      ["no currency code", (i) => { i.config!.currencyCode = null }],
      ["currency row missing", (i) => { i.currency = null }],
      ["currency inactive", (i) => { i.currency!.status = "INACTIVE" }],
      ["collections off", (i) => { i.config!.collectionsEnabled = false }],
      ["payouts off", (i) => { i.config!.payoutsEnabled = false }],
      ["manual verification, no account", (i) => { i.config!.bankVerificationMode = "MANUAL"; i.bankVerificationAccount = null }],
      ["no verification account", (i) => { i.bankVerificationAccount = null }],
      ["verification lacks resolution", (i) => { i.bankVerificationAccount!.enabledCapabilities = ["BANK_LIST"] }],
      ["no inbound methods", (i) => { i.inboundMethods = [] }],
      ["no outbound methods", (i) => { i.outboundMethods = [] }],
      ["inbound unwired", (i) => { i.inboundMethods = i.inboundMethods.map((m) => ({ ...m, account: null })) }],
      ["outbound unwired", (i) => { i.outboundMethods = i.outboundMethods.map((m) => ({ ...m, account: null })) }],
      ["inbound type uncapable", (i) => { i.inboundMethods = [{ type: "CASH", account: i.inboundMethods[0].account }] }],
      ["payout account lacks capability", (i) => { i.outboundMethods[0].account!.enabledCapabilities = ["COLLECTION_CARD"] }],
      ["collection account suspended", (i) => { i.inboundMethods[0].account!.status = "SUSPENDED" }],
      ["provider inactive", (i) => { i.outboundMethods[0].account!.providerStatus = "INACTIVE" }],
      ["provider status unknown", (i) => { i.outboundMethods[0].account!.providerStatus = null }],
      ["wrong environment", (i) => { i.inboundMethods[0].account!.environment = production ? "TEST" : "LIVE" }],
      ["no adapter", (i) => { i.bankVerificationAccount!.adapterAvailable = false }],
      ["no credentials", (i) => { i.outboundMethods[0].account!.credentialsResolvable = false }],
      ["second inbound method healthy", (i) => {
        i.inboundMethods[0] = { type: "CARD", account: { ...i.inboundMethods[0].account!, adapterAvailable: false } }
      }],
    ]
    for (const [name, fault] of faults) {
      const inputs = ready()
      fault(inputs)
      cases.push({ name: `${env} ${name}`, production, inputs })
    }
  }

  for (let i = 0; i < 250; i++) {
    const production = chance(0.25)
    const pool = Array.from({ length: 1 + Math.floor(r() * 3) }, () => account(production))
    const currencyCode = chance(0.1) ? null : chance(0.5) ? "KES" : "UGX"
    cases.push({
      name      : `generated ${String(i).padStart(3, "0")}`,
      production,
      inputs    : {
        config: chance(0.05) ? null : {
          status              : healthy(0.8) ? "ACTIVE" : pick(STATUSES),
          currencyCode,
          collectionsEnabled  : healthy(0.85),
          payoutsEnabled      : healthy(0.85),
          bankVerificationMode: chance(0.6) ? "PROVIDER" : "MANUAL",
        },
        currency               : chance(0.1) ? null : { status: healthy(0.85) ? "ACTIVE" : "INACTIVE" },
        inboundMethods         : methods(pool),
        outboundMethods        : methods(pool),
        bankVerificationAccount: chance(0.2) ? null : pick(pool),
      },
    })
  }
  return cases
}

function compute(c: Omit<Case, "expected">): Case {
  process.env.NODE_ENV = c.production ? "production" : "test"
  return { ...c, expected: computeFinancialReadiness("country-1", c.inputs) }
}

// A Windows checkout may turn the files' line ends into CRLF.
const lf = (text: string) => text.split(String.fromCharCode(13, 10)).join(String.fromCharCode(10))

// One case per line: diffs stay readable and the file stays small.
const json = (cases: Case[]) => "[\n" + cases.map((c) => JSON.stringify(c)).join(",\n") + "\n]\n"

describe("finance.readiness.cases.json — the fixture the Go backend's copy is held to", () => {
  const nodeEnv = process.env.NODE_ENV
  afterEach(() => { process.env.NODE_ENV = nodeEnv })

  it("holds exactly what the TypeScript rule computes today", () => {
    const cases = generate().map(compute)
    if (process.env.UPDATE_READINESS_CASES) writeFileSync(CASES_FILE, json(cases))
    expect(lf(readFileSync(CASES_FILE, "utf8"))).toBe(json(cases))
  })

  it("produces every readiness reason, ready and not ready, in both environments", () => {
    const cases: Case[] = JSON.parse(readFileSync(CASES_FILE, "utf8"))
    const seen = new Set(cases.flatMap((c) => [
      ...c.expected.reasons, ...c.expected.collection.reasons,
      ...c.expected.payout.reasons, ...c.expected.bankVerification.reasons,
    ]))
    expect([...seen].sort()).toEqual(Object.keys(FINANCIAL_READINESS_REASON_LABELS).sort())
    for (const production of [false, true]) {
      const env = cases.filter((c) => c.production === production)
      expect(env.some((c) => c.expected.financiallyReady)).toBe(true)
      expect(env.some((c) => !c.expected.financiallyReady)).toBe(true)
    }
  })

  it("is the Go backend's copy, byte for byte, when the Go backend is checked out", () => {
    const goCopy = GO_REPOS.map((repo) => resolve(repo, GO_COPY)).find(existsSync)
    if (!goCopy) return // the Go copy lands with its own PR; its test compares the other way too
    expect(lf(readFileSync(goCopy, "utf8"))).toBe(lf(readFileSync(CASES_FILE, "utf8")))
  })
})
