// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { button, cleanup, render } from "@/test/dom"
import type { DocumentTypeConfig } from "@/types/document-type.types"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

import { DocumentScopeAction } from "./DocumentScopeAction"

/* A scope changes only while no document was uploaded. An unknown count (null: Finance could not answer) is not none. */
describe("DocumentScopeAction", () => {
  afterEach(cleanup)
  const offered = (documentCount: number | null) => {
    render(<DocumentScopeAction lawful={false} documentType={{ id: "d-1", name: "Permit", scope: "OUTLET", documentCount } as DocumentTypeConfig} />)
    return button("Move to merchant scope") !== null
  }
  it("is offered when there is none", () => expect(offered(0)).toBe(true))
  it("is not offered when there are some", () => expect(offered(2)).toBe(false))
  it("is not offered when the number is unknown", () => expect(offered(null)).toBe(false))
})
