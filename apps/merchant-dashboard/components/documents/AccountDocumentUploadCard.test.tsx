// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import type { MerchantAccountDocumentStatusRow } from "@repo/types/merchant-app"
import { AccountDocumentUploadCard } from "./AccountDocumentUploadCard"

const upsert = vi.fn()
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/lib/onboarding/upload", () => ({ validateFile: () => null, uploadToPresignedUrl: vi.fn() }))
vi.mock("@/lib/queries/account-documents", () => ({
  usePresignAccountUpload : () => ({ mutateAsync: async () => ({ uploadUrl: "u", storageKey: "k" }) }),
  useUpsertAccountDocument: () => ({ mutateAsync: upsert }),
}))
vi.mock("@/components/applications/DocumentPreviewSheet", () => ({ DocumentPreviewSheet: () => null }))
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root
async function choose(requiresExpiry: boolean) {
  root = createRoot(document.body.appendChild(document.createElement("div")))
  const row = { documentTypeId: "t1", documentTypeName: "Licence", isRequired: true, requiresExpiry, actionStatus: "MISSING", currentDocument: null } as MerchantAccountDocumentStatusRow
  act(() => root.render(<AccountDocumentUploadCard row={row} />))
  const input = document.querySelector<HTMLInputElement>("input[type=file]")!
  Object.defineProperty(input, "files", { value: [new File(["x"], "a.pdf", { type: "application/pdf" })] })
  await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })) })
}
const submit = () => [...document.querySelectorAll("button")].filter((b) => b.textContent?.trim() === "Upload").at(-1)!

beforeEach(() => { upsert.mockReset().mockResolvedValue({}) })
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = "" })

it("asks for the expiry date a document needs before uploading it", async () => {
  await choose(true)
  expect(upsert).not.toHaveBeenCalled()
  expect(submit().disabled).toBe(true)
  const date = document.querySelector<HTMLInputElement>("input[type=date]")!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(date, "2030-01-01")
    date.dispatchEvent(new Event("input", { bubbles: true }))
  })
  await act(async () => { submit().click() })
  expect(upsert.mock.calls[0]![0]).toMatchObject({ documentTypeId: "t1", expiryDate: "2030-01-01T00:00:00.000Z" })
})

it("uploads at once when there is no expiry to give", async () => {
  await choose(false)
  expect(upsert).toHaveBeenCalledTimes(1)
})
