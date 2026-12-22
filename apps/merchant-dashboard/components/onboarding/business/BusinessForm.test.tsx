// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { MerchantApplicationDetail } from "@repo/types/merchant-app"
import { BusinessForm } from "./BusinessForm"

const push = vi.fn()
const refresh = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/components/onboarding/documents/DocumentsSection", () => ({ DocumentsSection: () => null }))
vi.mock("./ChangeScopeDialog", () => ({ ChangeScopeDialog: () => <button type="button">Change</button> }))
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root
const fetchMock = vi.fn()
const button = (name: string) => [...document.querySelectorAll("button")].filter((b) => b.textContent?.trim() === name).at(-1)
const click = (name: string) => act(async () => { button(name)!.click() })

function show(patch: Partial<MerchantApplicationDetail>) {
  const host = document.body.appendChild(document.createElement("div"))
  root = createRoot(host)
  const application = { id: "a1", status: "DRAFT", canWithdraw: true, ...patch } as MerchantApplicationDetail
  act(() => root.render(<QueryClientProvider client={new QueryClient()}><BusinessForm application={application} /></QueryClientProvider>))
}

beforeEach(() => {
  push.mockReset(); refresh.mockReset()
  fetchMock.mockReset().mockImplementation(async () => new Response(JSON.stringify({ data: {} }), { status: 200, headers: { "Content-Type": "application/json" } }))
  vi.stubGlobal("fetch", fetchMock)
})
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; vi.unstubAllGlobals() })

describe("withdrawing a draft", () => {
  it("asks first, then withdraws and shows the application's status", async () => {
    show({})
    await click("Withdraw application")
    expect(fetchMock).not.toHaveBeenCalled()
    await click("Withdraw")
    // One request, and not the form's own save.
    expect(fetchMock.mock.calls.map(([url, init]) => [url, init.method])).toEqual([["/api/onboarding/application/withdraw", "POST"]])
    expect(push).toHaveBeenCalledWith("/application/status")
  })

  it("stays on the form when the backend refuses", async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ message: "No", code: "INVALID_STATUS" }), { status: 409, headers: { "Content-Type": "application/json" } }))
    show({})
    await click("Withdraw application")
    await click("Withdraw")
    expect(push).not.toHaveBeenCalled()
  })

  it("is offered only when the backend allows it", () => {
    show({ status: "NEEDS_REVISION" as MerchantApplicationDetail["status"], canWithdraw: false })
    expect(button("Withdraw application")).toBeUndefined()
  })
})
