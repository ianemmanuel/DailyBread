import { describe, expect, it } from "vitest"
import { assertApplicationEditable, replacePlan } from "./applicationDocument.rules"

const current = { id: "d1", storageKey: "k1", version: 2 }

describe("replacing an application's document", () => {
  it("overwrites only while the application was never submitted", () => {
    expect(replacePlan(false, null)).toEqual({ kind: "CREATE" })
    expect(replacePlan(true, null)).toEqual({ kind: "CREATE" })
    expect(replacePlan(false, current)).toEqual({ kind: "OVERWRITE", id: "d1", discardKey: "k1" })
  })
  it("keeps what a reviewer has seen: a new version, and no file to delete", () => {
    expect(replacePlan(true, current)).toEqual({ kind: "SUPERSEDE", id: "d1", version: 3 })
  })
  it("allows changes in a draft or a revision only", () => {
    for (const s of ["DRAFT", "NEEDS_REVISION"]) expect(() => assertApplicationEditable(s)).not.toThrow()
    for (const s of ["SUBMITTED", "UNDER_REVIEW", "APPROVED", "REJECTED", "WITHDRAWN"]) {
      expect(() => assertApplicationEditable(s)).toThrowError(expect.objectContaining({ code: "APPLICATION_NOT_EDITABLE" }))
    }
  })
})
