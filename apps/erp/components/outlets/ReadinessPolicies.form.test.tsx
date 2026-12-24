// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest"
import { act } from "react"
import type { OutletReadinessPolicy } from "@repo/types/admin-app"
import { button, byText, cleanup, click, render, type } from "@/test/dom"

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
import { ReadinessPolicies } from "./ReadinessPolicies"

const LAW = "ZZ Payments Act 2020, s. 4"
const policy = (over: Partial<OutletReadinessPolicy>): OutletReadinessPolicy => ({
  id: "p1", countryId: "ke", cityId: null, merchantTypeId: null, operatingFormatId: null, activation: null, finance: "REVIEW", catalogue: null,
  inspection: null, reason: "Pilot", financeLegalBasis: null, endedAt: null, createdAt: "", updatedAt: "v1", ...over,
})
const open = async (p: OutletReadinessPolicy) => {
  render(<ReadinessPolicies country={{ id: "ke", name: "Kenya" }} policies={[p]} canManage
    fallback={{ activation: "AUTOMATIC", finance: "ADVISORY", catalogue: "REQUIRED" }}
    choices={{ cities: [], merchantTypes: [], operatingFormats: [] }} />)
  await click(button("Edit the policy for All of Kenya"))
}
const basis = () => document.querySelector<HTMLTextAreaElement>("#policy-legal-basis")
const saved = async () => {
  const sent = vi.fn<typeof fetch>(async () => new Response("{}", { status: 200 }))
  vi.stubGlobal("fetch", sent)
  await type(document.querySelector("#policy-reason"), "Reviewed")
  await act(async () => { document.querySelector<HTMLFormElement>("#readiness-policy")!.requestSubmit() })
  return JSON.parse(String(sent.mock.calls[0]?.[1]?.body ?? "null"))
}

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it("asks for the law only where a payout account is required, and sends it", async () => {
  await open(policy({ finance: "REQUIRED", financeLegalBasis: LAW }))
  expect(byText(LAW, "textarea")).not.toBeNull()
  expect(basis()!.required).toBe(true)
  expect(await saved()).toMatchObject({ finance: "REQUIRED", financeLegalBasis: LAW, updatedAt: "v1" })
})

it("cannot be saved without it", async () => {
  await open(policy({ finance: "REQUIRED", financeLegalBasis: LAW }))
  await type(basis(), "")
  expect(await saved()).toBeNull()
})

it("claims no law for a review", async () => {
  await open(policy({ finance: "REVIEW" }))
  expect(basis()).toBeNull()
  expect(await saved()).toMatchObject({ finance: "REVIEW", financeLegalBasis: null })
})
