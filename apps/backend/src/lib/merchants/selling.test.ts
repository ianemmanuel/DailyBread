import { describe, expect, it, vi } from "vitest"
import { askSelling, SellingUnavailableError } from "./selling"

// A fake secret built at run time (no secret-shaped literal in the repository).
const secret = "t".repeat(40)

function go(respond: (ids: string[]) => Promise<Response> | Response) {
  const fetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => respond(JSON.parse(init!.body as string).merchantIds))
  return { fetch, config: { baseUrl: "http://go.test/", secret, fetch: fetch as unknown as typeof globalThis.fetch } }
}
const ok = (data: unknown) => new Response(JSON.stringify({ status: "success", message: "x", data }), { status: 200 })

describe("askSelling", () => {
  it("asks Go with the internal secret, each merchant once, in batches", async () => {
    const { fetch, config } = go((ids) => ok({ merchantIds: ids.filter((id) => id !== "m1") }))
    const ids = Array.from({ length: 250 }, (_, i) => `m${i}`)
    const found = await askSelling(config, [...ids, "m0"])
    expect(found.size).toBe(249)
    expect(found.has("m1")).toBe(false)
    expect(fetch).toHaveBeenCalledTimes(2)
    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe("http://go.test/internal/v1/merchants/selling")
    expect((init!.headers as Record<string, string>)["X-Internal-Secret"]).toBe(secret)
  })

  it("asks nothing about nobody", async () => {
    const { fetch, config } = go(() => ok({ merchantIds: [] }))
    expect((await askSelling(config, [])).size).toBe(0)
    expect(fetch).not.toHaveBeenCalled()
  })

  it.each([
    ["not configured", "NOT_CONFIGURED", () => askSelling({}, ["m1"])],
    ["a refusal", "HTTP_STATUS", () => askSelling(go(() => new Response("{}", { status: 503 })).config, ["m1"])],
    ["the network", "NETWORK", () => askSelling(go(() => Promise.reject(new TypeError("down"))).config, ["m1"])],
    ["another body", "MALFORMED_RESPONSE", () => askSelling(go(() => ok({ merchants: [] })).config, ["m1"])],
  ])("fails closed on %s", async (_name, reason, ask) => {
    const err = await ask().then(() => null, (e: unknown) => e)
    expect(err).toBeInstanceOf(SellingUnavailableError)
    expect((err as SellingUnavailableError).reason).toBe(reason)
  })
})
