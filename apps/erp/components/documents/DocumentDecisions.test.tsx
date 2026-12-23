// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { button, cleanup, click, render } from "@/test/dom"
import { DocumentDecisions } from "./DocumentDecisions"

const refresh = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const fetchMock = vi.fn()
beforeEach(() => {
  refresh.mockReset()
  fetchMock.mockReset().mockResolvedValue({ ok: true, json: async () => ({ data: {} }) })
  vi.stubGlobal("fetch", fetchMock)
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const show = (can: { canDecide?: boolean; canInvalidate?: boolean }) =>
  render(<DocumentDecisions base="/api/merchants/documents/d1" name="Food licence" version={3} canDecide={!!can.canDecide} canInvalidate={!!can.canInvalidate} />)

describe("DocumentDecisions", () => {
  it("offers nothing to a viewer who may only look", () => {
    show({})
    for (const name of ["Approve", "Send back", "Invalidate"]) expect(button(name)).toBeNull()
  })

  it("approves the version that was on screen", async () => {
    show({ canDecide: true })
    await click(button("Approve"))
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe("/api/merchants/documents/d1/approve")
    expect(JSON.parse(init.body)).toEqual({ version: 3 })
    expect(refresh).toHaveBeenCalled()
  })

  it("does not send a document back without a reason", async () => {
    show({ canDecide: true })
    await click(button("Send back"))
    const confirm = [...document.querySelectorAll<HTMLButtonElement>("[role=dialog] button")].find((b) => b.textContent === "Send back")
    expect(confirm!.disabled).toBe(true)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("shows the document again when somebody else changed it", async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({ code: "DOCUMENT_CHANGED", message: "It changed" }) })
    show({ canDecide: true })
    await click(button("Approve"))
    expect(refresh).toHaveBeenCalled()
  })
})
