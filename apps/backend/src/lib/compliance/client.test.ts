import { describe, expect, it, vi } from "vitest"
import { createComplianceClient, ComplianceUnavailableError, type ComplianceUnavailableCause } from "./client"

// A fake secret built at run time (no secret-shaped literal in the repository).
const secret  = "t".repeat(40)
const baseUrl = "http://go.test/"

const verdict = { status: "PENDING_DOCUMENTS", documents: [{ documentTypeId: "t1", name: "Health permit", status: "MISSING" }] }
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
  it("asks Go's internal route with the secret: GET to check, POST to recompute and hold", async () => {
    const { c, fetch } = client((url) => ok(url.endsWith("/hold") ? { status: "PENDING_DOCUMENTS" } : verdict))
    expect(await c.check("o 1")).toEqual(verdict)
    await c.recompute("o1")
    await c.hold("o1")
    const calls = fetch.mock.calls.map(([u, i]) => [String(u), (i as RequestInit).method])
    expect(calls).toEqual([
      ["http://go.test/internal/v1/compliance/outlets/o%201/clearance", "GET"],
      ["http://go.test/internal/v1/compliance/outlets/o1/clearance/recompute", "POST"],
      ["http://go.test/internal/v1/compliance/outlets/o1/clearance/hold", "POST"],
    ])
    expect((fetch.mock.calls[0]![1] as RequestInit).headers).toMatchObject({ "X-Internal-Secret": secret })
  })

  it("answers null for an outlet Go does not know", async () => {
    const { c } = client(() => new Response("{}", { status: 404 }))
    expect(await c.check("nope")).toBeNull()
    expect(await c.recompute("nope")).toBeNull()
  })
})

describe("compliance client: fails closed", () => {
  it("is unavailable when not configured", async () => {
    await unavailable(createComplianceClient({}).check("o1"), "NOT_CONFIGURED")
    await unavailable(createComplianceClient({ baseUrl }).hold("o1"), "NOT_CONFIGURED")
  })

  it("is unavailable on a network error, a timeout, a non-2xx answer or a body outside the contract", async () => {
    await unavailable(client(() => { throw new Error("down") }).c.hold("o1"), "NETWORK")
    await unavailable(client(() => { throw Object.assign(new Error("t"), { name: "TimeoutError" }) }).c.recompute("o1"), "TIMEOUT")
    await unavailable(client(() => new Response("x", { status: 500 })).c.recompute("o1"), "HTTP_STATUS")
    await unavailable(client(() => new Response("x", { status: 401 })).c.hold("o1"), "HTTP_STATUS")
    await unavailable(client(() => new Response("not json", { status: 200 })).c.check("o1"), "MALFORMED_RESPONSE")
    // A verdict that claims CLEARED with an unknown field is outside the contract, not approval.
    await unavailable(client(() => ok({ status: "CLEARED", documents: [], extra: 1 })).c.check("o1"), "MALFORMED_RESPONSE")
    await unavailable(client(() => ok({ status: "MAYBE", documents: [] })).c.check("o1"), "MALFORMED_RESPONSE")
    // A hold must be answered as held.
    await unavailable(client(() => ok({ status: "CLEARED" })).c.hold("o1"), "MALFORMED_RESPONSE")
  })
})
