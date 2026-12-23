import { describe, expect, it } from "vitest"
import type { RequirementRule } from "@repo/types/admin-app"
import { SET_REASON, appliesTo, calendarDay, typeNecessity } from "./labels"

const rule = (r: Partial<RequirementRule>) => ({ state: "IN_FORCE", isRequired: true, legallyMandatory: false, city: null, merchantType: null, operatingFormat: null, ...r }) as RequirementRule

describe("document labels", () => {
  it("reads what a document asks from its rules in force only", () => {
    expect(typeNecessity({ requirements: [] }).label).toBe("Not asked for")
    expect(typeNecessity({ requirements: [rule({ state: "SCHEDULED" })] }).label).toBe("Not asked for")
    expect(typeNecessity({ requirements: [rule({ legallyMandatory: true })] }).label).toBe("Required by law")
    expect(typeNecessity({ requirements: [rule({}), rule({ isRequired: false })] }).label).toBe("Depends")
  })

  it("names who a rule asks", () => {
    expect(appliesTo(rule({}))).toBe("Everyone in the country")
    expect(appliesTo(rule({ merchantType: { id: "1", name: "Bakery" }, city: { id: "2", name: "Nairobi" } }))).toBe("Bakery · Nairobi")
  })

  it("says in words why a set of requirements was fixed", () => {
    expect(SET_REASON.BACKFILL).toBe("Fixed when this record was introduced")
    expect(SET_REASON.SCOPE_CHANGED).toBe("Fixed again because the business or outlet details changed")
  })

  it("shows an expiry as the day it states, wherever it is read", () => {
    expect(calendarDay("2027-01-31T00:00:00.000Z")).toBe("31 Jan 2027")
  })
})
