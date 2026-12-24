// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest"
import { act } from "react"
import { createRoot } from "react-dom/client"
import type { OutletProfile } from "@repo/types/merchant-app"

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const save = vi.fn<(...a: unknown[]) => Promise<unknown>>(async () => ({}))
vi.mock("@/lib/queries/profile", () => ({
  useMerchantFoodTags  : () => ({ data: { cuisines: [{ id: "c1", name: "Swahili" }, { id: "c2", name: "Indian" }], maxCuisines: 5 } }),
  useBusinessCategories: () => ({ data: { businessCategories: [], max: 5 } }),
  useSaveOutletProfile : () => ({ mutateAsync: save, isPending: false }),
}))

import { OutletProfileSection } from "./OutletProfileSection"

const none = { displayName: null, tagline: null, description: null, publicEmail: null, publicPhone: null, logoStorageKey: null, coverStorageKey: null }
const profile: OutletProfile = {
  outletId : "o1", updatedAt: "2026-12-24T10:00:00.000Z", images: {}, names: { c1: "Swahili", c2: "Indian" },
  overrides: { ...none, tagline: "At the airport", cuisines: [{ id: "c1", mode: "ADD" }], businessCategories: [] },
  inherited: { ...none, displayName: "Mama's", tagline: "Fresh", cuisineIds: ["c1"], businessCategoryIds: [] },
  effective: { ...none, displayName: "Mama's", tagline: "At the airport", cuisineIds: ["c1"], businessCategoryIds: [] },
  source   : { displayName: "MERCHANT", tagline: "OUTLET", description: "MERCHANT", publicEmail: "MERCHANT", publicPhone: "MERCHANT", logoStorageKey: "MERCHANT", coverStorageKey: "MERCHANT" },
}

async function render(p: OutletProfile | null) {
  const host = document.createElement("div")
  document.body.append(host)
  await act(async () => { createRoot(host).render(<OutletProfileSection profile={p} />) })
  return host
}
beforeEach(() => save.mockClear())

it("shows what is inherited as the placeholder and sends blanks as inherit", async () => {
  const host = await render(profile)
  const name = host.querySelector<HTMLInputElement>('[aria-label="Public name"]')!
  expect([name.value, name.placeholder]).toEqual(["", "Mama's"])

  await act(async () => { host.querySelector<HTMLButtonElement>('button[aria-pressed="false"]')!.click() }) // Indian
  await act(async () => { host.querySelector("form")!.requestSubmit() })
  // The stored ADD of what the business has since adopted is not sent back.
  expect(save).toHaveBeenCalledWith({ ...none, tagline: "At the airport", cuisines: [{ id: "c2", mode: "ADD" }], businessCategories: [], updatedAt: profile.updatedAt })
})

it("a profile that could not be read is not shown as an empty one", async () => {
  const host = await render(null)
  expect(host.querySelector("form")).toBeNull()
  expect(host.textContent).toContain("couldn't be loaded")
})
