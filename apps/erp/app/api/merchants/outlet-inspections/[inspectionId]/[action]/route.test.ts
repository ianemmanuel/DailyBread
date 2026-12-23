import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

/* The inspections list (outlets/inspections/page.tsx) is cached under this tag: an inspection acted on must not stay on it as it was. */
const LIST_TAG = "outlet-inspections-admin"

const calls: string[] = []
vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ getToken: async () => "token" }) }))
vi.mock("next/cache", () => ({ revalidateTag: (tag: string, profile: unknown) => calls.push(`${tag} ${JSON.stringify(profile)}`) }))

import { POST } from "./route"

const act = (action: string) =>
  POST(new NextRequest(`http://erp.test/api/merchants/outlet-inspections/i1/${action}`, { method: "POST", body: "{}" }), {
    params: Promise.resolve({ inspectionId: "i1", action }),
  })

function answer(status: number) {
  const fetch = vi.fn(async (url: string) => {
    calls.push(`sent ${new URL(url, "http://go.test").pathname.split("/").pop()}`)
    return Response.json({}, { status })
  })
  vi.stubGlobal("fetch", fetch)
  return fetch
}

beforeEach(() => { calls.length = 0 })
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe("acting on an inspection and the cached inspections list", () => {
  it.each(["start", "record", "cancel"])("%s expires the list, once the server has done it", async (action) => {
    answer(200)
    expect((await act(action)).status).toBe(200)
    expect(calls[0]).toBe(`sent ${action}`)
    expect(calls.slice(1)).toContain(`${LIST_TAG} {"expire":0}`)
  })

  it.each(["start", "record", "cancel"])("a refused %s expires nothing", async (action) => {
    answer(409)
    expect((await act(action)).status).toBe(409)
    expect(calls).toEqual([`sent ${action}`])
  })

  it("a call that never got an answer expires nothing", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("unreachable")))
    expect((await act("start")).status).toBe(500)
    expect(calls).toEqual([])
  })

  it("an unknown action is not sent and expires nothing", async () => {
    const fetch = answer(200)
    expect((await act("photos")).status).toBe(400)
    expect(fetch).not.toHaveBeenCalled()
    expect(calls).toEqual([])
  })
})
