import { describe, expect, it } from "vitest"
import type { ApplicationTimelineEntry } from "@repo/types/merchant-app"
import { formatDay, isOpen, latest, revisionSubject } from "./applications"
import { onboardingRouteForState } from "./onboarding/lifecycle"

const entry = (event: ApplicationTimelineEntry["event"], message: string): ApplicationTimelineEntry =>
  ({ event, message, at: "2026-12-01T23:30:00.000Z", items: [] })
const item = { target: "GENERAL" as const, field: null, documentTypeId: null, documentTypeName: null, message: "m" }

describe("applications", () => {
  it("acts on the latest request, not the first", () => {
    const timeline = [entry("SUBMITTED", ""), entry("REVISION_REQUESTED", "first"), entry("RESUBMITTED", ""), entry("REVISION_REQUESTED", "second")]
    expect(latest(timeline, "REVISION_REQUESTED")?.message).toBe("second")
    expect(latest(timeline, "REJECTED")).toBeNull()
  })

  it("names what a change is about, and never shows a raw field key", () => {
    expect(revisionSubject({ ...item, target: "DOCUMENT", documentTypeName: "Health permit" })).toBe("Health permit")
    expect(revisionSubject({ ...item, target: "FIELD", field: "taxId" })).toBe("Tax ID")
    expect(revisionSubject({ ...item, target: "FIELD", field: "someNewField" })).toBe("Your details")
    expect(revisionSubject(item)).toBeNull()
  })

  it("counts finished applications as closed", () => {
    expect(["DRAFT", "SUBMITTED", "UNDER_REVIEW", "NEEDS_REVISION"].every(isOpen)).toBe(true)
    expect(["APPROVED", "REJECTED", "WITHDRAWN"].some(isOpen)).toBe(false)
  })

  it("prints one date whatever the reader's timezone", () => {
    expect(formatDay("2026-12-01T23:30:00.000Z")).toBe("1 Dec 2026")
  })

  it("sends a withdrawn applicant to the status page, where they may start again", () => {
    expect(onboardingRouteForState("WITHDRAWN")).toBe("/application/status")
  })
})
