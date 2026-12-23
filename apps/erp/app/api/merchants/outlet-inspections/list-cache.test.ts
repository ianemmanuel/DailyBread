import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

/*
 * The inspections list (outlets/inspections/page.tsx) is cached under this tag.
 * Scheduling, waiving and reassigning change what it shows. Starting, recording
 * and cancelling are tested beside their own route.
 */
const LIST = `outlet-inspections-admin {"expire":0}`

const calls: string[] = []
vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ getToken: async () => "token" }) }))
vi.mock("next/cache", () => ({ revalidateTag: (tag: string, profile: unknown) => calls.push(`${tag} ${JSON.stringify(profile)}`) }))

import { GET as detail, PATCH as reassign } from "./[inspectionId]/route"
import { POST as schedule } from "../outlets/[outletId]/inspections/route"
import { POST as waive } from "../outlets/[outletId]/inspections/waive/route"

const req = (method: string) => new NextRequest("http://erp.test/api", { method, ...(method === "GET" ? {} : { body: "{}" }) })
const outlet     = { params: Promise.resolve({ outletId: "o1" }) }
const inspection = { params: Promise.resolve({ inspectionId: "i1" }) }

const ACTIONS = [
  ["scheduling",  () => schedule(req("POST"), outlet),      "POST /admin/v1/merchants/outlets/o1/inspections"],
  ["waiving",     () => waive(req("POST"), outlet),         "POST /admin/v1/merchants/outlets/o1/inspections/waive"],
  ["reassigning", () => reassign(req("PATCH"), inspection), "PATCH /admin/v1/merchants/outlet-inspections/i1"],
] as const

/** The server's answer; the call it was sent is recorded, so the order is seen. */
const answer = (status: number) => vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
  calls.push(`${init.method} ${url.slice(url.indexOf("/admin/"))}`)
  return Response.json({}, { status })
}))

beforeEach(() => { calls.length = 0 })
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

describe("changing an inspection and the cached inspections list", () => {
  it.each(ACTIONS)("%s expires the list, once the server has done it", async (_name, act, sent) => {
    answer(200)
    expect((await act()).status).toBe(200)
    expect(calls[0]).toBe(sent)
    expect(calls.slice(1)).toContain(LIST)
  })

  it.each(ACTIONS)("%s that is refused expires nothing", async (_name, act, sent) => {
    answer(409)
    expect((await act()).status).toBe(409)
    expect(calls).toEqual([sent])
  })

  it.each(ACTIONS)("%s that never got an answer expires nothing", async (_name, act) => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("unreachable")))
    expect((await act()).status).toBe(500)
    expect(calls).toEqual([])
  })

  it("reading one inspection expires nothing", async () => {
    answer(200)
    expect((await detail(req("GET"), inspection)).status).toBe(200)
    expect(calls).toEqual(["GET /admin/v1/merchants/outlet-inspections/i1"])
  })
})
