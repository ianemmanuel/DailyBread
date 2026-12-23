import { describe, expect, it, vi } from "vitest"
import { createComplianceClient, ComplianceUnavailableError, type ComplianceUnavailableCause } from "./client"

// A fake secret built at run time (no secret-shaped literal in the repository).
const secret  = "t".repeat(40)
const baseUrl = "http://go.test/"

const verdict = { status: "PENDING_DOCUMENTS", documents: [{ documentTypeId: "t1", name: "Health permit", status: "MISSING" }],
  inspection: { required: true, valid: false, blocker: "INSPECTION_FAILED" } }
const ok = (data: unknown) => new Response(JSON.stringify({ status: "success", data }), { status: 200 })

function client(respond: (url: string, init: RequestInit) => Promise<Response> | Response, timeoutMs?: number) {
  const fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => respond(String(url), init!))
  return { fetch, c: createComplianceClient({ baseUrl, secret, fetch: fetch as unknown as typeof globalThis.fetch, timeoutMs }) }
}

async function unavailable(p: Promise<unknown>, reason: ComplianceUnavailableCause) {
  const err = await p.then(() => null, (e: unknown) => e)
  expect(err).toBeInstanceOf(ComplianceUnavailableError)
  expect((err as ComplianceUnavailableError).reason).toBe(reason)
}

describe("compliance client: requests", () => {
  it("asks Go's internal route with the secret, and only reads", async () => {
    const { c, fetch } = client(() => ok(verdict))
    expect(await c.check("o 1")).toEqual(verdict)
    const [url, init] = fetch.mock.calls[0]! as [string, RequestInit]
    expect([url, init.method, init.body]).toEqual(["http://go.test/internal/v1/compliance/outlets/o%201/clearance", "GET", undefined])
    expect(init.headers).toEqual({ "X-Internal-Secret": secret })
    expect(Object.keys(c)).toEqual(["check"])
  })

  it("answers null for an outlet Go does not know", async () => {
    const { c } = client(() => new Response("{}", { status: 404 }))
    expect(await c.check("nope")).toBeNull()
  })
})

describe("compliance client: fails closed", () => {
  it("is unavailable when not configured", async () => {
    await unavailable(createComplianceClient({}).check("o1"), "NOT_CONFIGURED")
    await unavailable(createComplianceClient({ baseUrl }).check("o1"), "NOT_CONFIGURED")
  })

  it("is unavailable on a network error, a timeout, a non-2xx answer or a body outside the contract", async () => {
    await unavailable(client(() => { throw new Error("down") }).c.check("o1"), "NETWORK")
    await unavailable(client(() => { throw Object.assign(new Error("t"), { name: "TimeoutError" }) }).c.check("o1"), "TIMEOUT")
    await unavailable(client(() => new Response("x", { status: 500 })).c.check("o1"), "HTTP_STATUS")
    await unavailable(client(() => new Response("x", { status: 401 })).c.check("o1"), "HTTP_STATUS")
    await unavailable(client(() => new Response("not json", { status: 200 })).c.check("o1"), "MALFORMED_RESPONSE")
    // A verdict that claims CLEARED with an unknown field is outside the contract, not approval.
    await unavailable(client(() => ok({ ...verdict, status: "CLEARED", extra: 1 })).c.check("o1"), "MALFORMED_RESPONSE")
    await unavailable(client(() => ok({ ...verdict, status: "MAYBE" })).c.check("o1"), "MALFORMED_RESPONSE")
  })
})
