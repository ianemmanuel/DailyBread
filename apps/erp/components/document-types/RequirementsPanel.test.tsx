// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { button, cleanup, click, jsonResponse, render, type } from "@/test/dom"
import type { DocumentTypeConfig, RequirementImpact, RequirementRule } from "@/types/document-type.types"
import { newTerms, termsProblem } from "./RequirementFields"
import { RequirementsPanel } from "./RequirementsPanel"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const calm = {
  merchants: 3, outlets: 7, loosensLaw: false, tightens: false, legalPolicy: false,
  effectiveFrom: "2027-01-02T09:00:00.000Z", earliestEffectiveFrom: "2027-01-02T09:00:00.000Z", justificationLength: 20,
}
let answer: Partial<RequirementImpact> = {}
const fetchMock = vi.fn()
beforeEach(() => {
  answer = { loosensLaw: true, legalPolicy: true }
  fetchMock.mockReset().mockImplementation(async (url: string) => jsonResponse(200, {
    data: url.endsWith("?preview=true") ? { ...calm, ...answer } : {},
  }))
  vi.stubGlobal("fetch", fetchMock)
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

function show(canChangeLaw: boolean, rule: Partial<RequirementRule> = {}) {
  const r = {
    id: "v1", ruleId: "r1", version: 1, city: null, merchantType: null, operatingFormat: null, isRequired: true, legallyMandatory: true, verificationMethod: "MANUAL",
    severity: "CRITICAL", requiresExpiry: true, expiryWarningDays: 30, gracePeriodDays: 0, enforcementAction: "SUSPEND_OUTLET", effectiveFrom: "2026-01-01T00:00:00.000Z",
    effectiveTo: null, state: "IN_FORCE", changeReason: null, createdByName: null, createdAt: "2026-01-01T00:00:00.000Z", ...rule,
  } as RequirementRule
  render(<RequirementsPanel documentType={{ id: "t1", scope: "OUTLET", status: "ACTIVE", requirements: [r] } as unknown as DocumentTypeConfig}
    merchantTypes={[]} cities={[]} operatingFormats={[]} canWrite canChangeLaw={canChangeLaw} />)
}
const sent = () => fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/end"))

describe("ending what the law requires", () => {
  it("is not offered without the legal policy permission", () => {
    show(false)
    expect(button("End")!.disabled).toBe(true)
  })

  it("needs the impact confirmed and a justification, and sends both", async () => {
    show(true)
    await click(button("End"))
    expect(document.body.textContent).toContain("It reaches 3 merchants and 7 outlets")
    await type(document.querySelector("#req-reason"), "The by-law was repealed in December")
    await click(button("End requirement"))
    expect(sent()).toHaveLength(0) // not confirmed
    await click(document.querySelector("[role=dialog] [role=checkbox]"))
    await type(document.querySelector("#req-reason"), "repealed")
    await click(button("End requirement"))
    expect(sent()).toHaveLength(0) // not justified
    await type(document.querySelector("#req-reason"), "The by-law was repealed in December")
    await click(button("End requirement"))
    expect(JSON.parse(sent()[0]![1].body)).toEqual({ reason: "The by-law was repealed in December", version: 1, acknowledgedImpact: { merchants: 3, outlets: 7 } })
  })

  it("asks for a plain reason when the law does not require it", async () => {
    answer = {}
    show(false, { legallyMandatory: false })
    await click(button("End"))
    await type(document.querySelector("#req-reason"), "Not needed")
    await click(button("End requirement"))
    expect(JSON.parse(sent()[0]![1].body)).toEqual({ reason: "Not needed", version: 1 })
    expect(sent()).toHaveLength(1)
  })
})

describe("asking more of merchants who trade today", () => {
  const changes = () => fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/requirements/r1"))
  const why     = "Inspectors found unlicensed kitchens"
  const open    = async () => {
    show(false, { legallyMandatory: false, enforcementAction: "WARN" })
    await click(button("Change"))
    await type(document.querySelector("#req-grace"), "3")
  }

  it("shows whom it reaches and from when, and changes nothing until that is confirmed and justified", async () => {
    answer = { tightens: true }
    await open()
    await type(document.querySelector("#req-reason"), "stricter")
    await click(button("Save new version"))
    expect(document.body.textContent).toContain("This can stop merchants who trade today")
    expect(document.body.textContent).toContain("It reaches 3 merchants and 7 outlets")
    await click(button("Save new version"))
    expect(document.body.textContent).toContain("Confirm whom this reaches first")
    await click([...document.querySelectorAll("[role=dialog] [role=checkbox]")].at(-1)!)
    await click(button("Save new version"))
    expect(document.body.textContent).toContain("at least 20 characters")
    expect(changes()).toHaveLength(0)
    await type(document.querySelector("#req-reason"), why)
    await click(button("Save new version"))
    expect(changes()).toHaveLength(1)
    expect(JSON.parse(changes()[0]![1].body)).toMatchObject({ version: 1, gracePeriodDays: 3, changeReason: why, acknowledgedImpact: { merchants: 3, outlets: 7 } })
  })

  it("asks again when the terms change after they were shown", async () => {
    answer = { tightens: true }
    await open()
    await type(document.querySelector("#req-reason"), why)
    await click(button("Save new version"))
    await click([...document.querySelectorAll("[role=dialog] [role=checkbox]")].at(-1)!)
    await type(document.querySelector("#req-grace"), "0")
    await click(button("Save new version"))
    expect(changes()).toHaveLength(0)
    expect([...document.querySelectorAll("[role=dialog] [role=checkbox]")].at(-1)!.getAttribute("aria-checked")).toBe("false")
  })

  it("saves a change that stops nobody at once", async () => {
    answer = {}
    await open()
    await type(document.querySelector("#req-reason"), "A shorter reminder")
    await click(button("Save new version"))
    expect(changes()).toHaveLength(1)
    expect(JSON.parse(changes()[0]![1].body).acknowledgedImpact).toBeUndefined()
  })
})

it("gives what the law requires no grace period", () => {
  expect(termsProblem({ ...newTerms, legallyMandatory: true, gracePeriodDays: "3" })).toMatch(/no grace period/)
  expect(termsProblem({ ...newTerms, gracePeriodDays: "3" })).toBeNull()
})
