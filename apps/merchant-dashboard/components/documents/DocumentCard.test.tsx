// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import type { MerchantAccountDocumentStatusRow } from "@repo/types/merchant-app"
import { DocumentCard } from "./DocumentCard"

const clientFetch = vi.hoisted(() => vi.fn())
const put = vi.hoisted(() => vi.fn())
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/lib/onboarding/upload", () => ({ validateFile: () => null, uploadToPresignedUrl: put }))
vi.mock("@/lib/api/client", () => ({ clientFetch }))
vi.mock("@/lib/queries/documents", () => ({ useDocumentsChanged: () => async () => {}, useDocumentVersions: () => ({ data: undefined }) }))
vi.mock("@/components/applications/DocumentPreviewSheet", () => ({ DocumentPreviewSheet: () => null }))
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let root: Root
function show(row: Partial<MerchantAccountDocumentStatusRow>) {
  root = createRoot(document.body.appendChild(document.createElement("div")))
  const full = { documentTypeId: "t1", documentTypeName: "Licence", isRequired: true, requiresExpiry: false, actionStatus: "MISSING", currentDocument: null, pendingDocument: null, ...row } as MerchantAccountDocumentStatusRow
  act(() => root.render(<DocumentCard api="/api/account-documents" row={full} />))
}
async function choose() {
  const input = document.querySelector<HTMLInputElement>("input[type=file]")!
  Object.defineProperty(input, "files", { value: [new File(["x"], "a.pdf", { type: "application/pdf" })] })
  await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })) })
}
const buttons = (name: string) => [...document.querySelectorAll("button")].filter((b) => b.textContent?.trim() === name)
const doc = (d: object) => ({ id: "d1", version: 1, status: "APPROVED", expiryDate: null, revisionNotes: null, rejectionReason: null, ...d }) as MerchantAccountDocumentStatusRow["currentDocument"]

beforeEach(() => {
  put.mockReset()
  clientFetch.mockReset().mockImplementation(async (url: string) => (url.endsWith("/presign") ? { uploadUrl: "https://storage.test/put", uploadId: "u1" } : {}))
})
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = "" })

it("asks for the expiry date a document needs before uploading it", async () => {
  show({ requiresExpiry: true })
  await choose()
  expect(clientFetch).not.toHaveBeenCalled()
  const date = document.querySelector<HTMLInputElement>("input[type=date]")!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(date, "2030-01-01")
    date.dispatchEvent(new Event("input", { bubbles: true }))
  })
  await act(async () => { buttons("Upload").at(-1)!.click() })
  expect(JSON.parse(clientFetch.mock.calls[1]![1].body)).toMatchObject({ documentTypeId: "t1", uploadId: "u1", expiryDate: "2030-01-01T00:00:00.000Z" })
})

it("says what will be asked for and from when, and takes the document before then", async () => {
  const change = { effectiveFrom: "2030-03-04T09:30:00.000Z", legallyMandatory: true, requiresExpiry: true, enforcementAction: "SUSPEND_OUTLET", met: false, deadline: "2030-03-04T09:30:00.000Z" } as const
  show({ isRequired: false, actionStatus: "NOT_UPLOADED", upcomingChange: change })
  const text = () => document.body.textContent
  expect(text()).toContain(`Required by law from ${new Date(change.effectiveFrom).toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}. Upload it now`)
  expect(text()).not.toContain("You cannot take orders")
  await choose()
  expect(document.querySelector("input[type=date]")).not.toBeNull()
  act(() => root.unmount())
  document.body.innerHTML = ""
  show({ actionStatus: "APPROVED", currentDocument: doc({}), upcomingChange: { ...change, legallyMandatory: false, met: true } })
  expect(text()).toContain("Stricter rules apply from")
  expect(text()).toContain("Your approved document meets this.")
})

it("registers the upload by its id, and claims nothing about the file", async () => {
  show({})
  await choose()
  expect(put).toHaveBeenCalledTimes(1)
  // The address is asked for this file's exact length.
  expect(JSON.parse(clientFetch.mock.calls[0]![1].body)).toEqual({ documentTypeId: "t1", fileType: "application/pdf", fileSize: 1 })
  const [url, init] = clientFetch.mock.calls[1]!
  expect(url).toBe("/api/account-documents/upsert")
  expect(JSON.parse(init.body)).toEqual({ documentTypeId: "t1", uploadId: "u1", documentName: "a.pdf" })
})

it("keeps the document in force on screen while its renewal waits", () => {
  show({ actionStatus: "APPROVED", currentDocument: doc({ expiryDate: "2030-01-31T00:00:00.000Z" }), pendingDocument: doc({ id: "d2", version: 2, status: "PENDING" }) })
  expect(document.body.textContent).toContain("Valid until")
  expect(document.body.textContent).toContain("Replacement pending review")
})

it("shows why a first upload was sent back", () => {
  show({ actionStatus: "REJECTED", currentDocument: doc({ status: "REJECTED", revisionNotes: "The stamp cannot be read" }) })
  expect(document.body.textContent).toContain("The stamp cannot be read")
  expect(document.body.textContent).not.toContain("Your replacement was sent back")
})

it("asks for a replacement when an approved document lacks the expiry date it must have", () => {
  show({ requiresExpiry: true, actionStatus: "EXPIRY_MISSING", currentDocument: doc({}) })
  expect(document.body.textContent).toContain("Expiry date missing: replace it")
})
