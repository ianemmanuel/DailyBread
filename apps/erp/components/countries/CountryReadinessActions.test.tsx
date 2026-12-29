// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest"
import { cleanup, render } from "@/test/dom"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
import { CountryReadinessActions } from "./CountryReadinessActions"

const country = {
  countrySlug: "kenya", countryName: "Kenya", readyForMerchantOnboarding: true, readyForCustomerOperations: false,
  checklistReady: true, hasInboundPaymentMethod: true, allergensApproved: true, canWrite: true, isGlobal: true,
}
const customers = () => [...document.querySelectorAll("button")].at(-1) as HTMLButtonElement
afterEach(cleanup)

it("opens a country to customers only with an approved allergen list", () => {
  render(<CountryReadinessActions {...country} />)
  expect(customers().disabled).toBe(false)
  cleanup()
  render(<CountryReadinessActions {...country} allergensApproved={false} />)
  expect(customers().disabled).toBe(true)
  expect(document.body.textContent).toContain("Approve this country's allergen list first.")
})

it("leaves an open country open, and says the review is missing", () => {
  render(<CountryReadinessActions {...country} readyForCustomerOperations allergensApproved={false} />)
  expect(customers().disabled).toBe(false)
  expect(customers().textContent).toBe("Mark not ready")
  expect(document.body.textContent).toContain("Open without an approved allergen list")
})
