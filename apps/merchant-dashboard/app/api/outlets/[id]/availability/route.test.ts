import { expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

const backendFetch = vi.hoisted(() => vi.fn())
vi.mock("@/lib/api/server", () => ({ backendFetch, BackendApiError: class extends Error {} }))
vi.mock("next/cache", () => ({ revalidateTag: vi.fn() }))

import { PUT } from "./route"

it("sends on everything the merchant said: how, until when and why", async () => {
  backendFetch.mockResolvedValue({})
  const body = { mode: "FORCE_CLOSED", until: "2027-01-02T09:00", reason: "Power cut" }
  await PUT(new NextRequest("http://localhost/api", { method: "PUT", body: JSON.stringify(body) }), { params: Promise.resolve({ id: "o1" }) })
  expect(backendFetch.mock.calls[0]![0]).toBe("/merchant/v1/outlets/o1/availability")
  expect(JSON.parse(backendFetch.mock.calls[0]![1].body)).toEqual(body)
})
