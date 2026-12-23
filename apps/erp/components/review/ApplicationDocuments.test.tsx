// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest"
import { button, cleanup, render } from "@/test/dom"
import type { ApplicationDocument } from "@/types/review.types"
import { ApplicationDocuments } from "./ApplicationDocuments"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
afterEach(cleanup)

const docs = [{ id: "d1", documentTypeId: "t1", documentType: { id: "t1", name: "Licence" }, status: "PENDING", version: 1, createdAt: "2026-12-01T00:00:00.000Z" }] as ApplicationDocument[]
const show = (canReadDocuments: boolean, approved: boolean) =>
  render(<ApplicationDocuments kind="merchant" docs={docs} canDecide={false} canReadDocuments={canReadDocuments} approved={approved} />)

it("lets an application's reviewer open its files, not their history", () => {
  show(false, false)
  expect(button("Open")).not.toBeNull()
  expect(button("History")).toBeNull()
})

it("closes them once the application is approved: they are the merchant's then", () => {
  show(false, true)
  expect(button("Open")).toBeNull()
  expect(button("History")).toBeNull()
})

it("keeps both for who may read documents", () => {
  show(true, true)
  expect(button("Open")).not.toBeNull()
  expect(button("History")).not.toBeNull()
})
