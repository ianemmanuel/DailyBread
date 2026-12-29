// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { button, cleanup, click, jsonResponse, render, type } from "@/test/dom"

const refresh = vi.fn(), push = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push }) }))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock("sonner", () => ({ toast }))

import { CuisineFieldsForm } from "./CuisineFieldsForm"
import { CuisineImageForm } from "./CuisineImageForm"
import { FoodTagStatusActions } from "./FoodTagStatusActions"
import type { CuisineDetail } from "@/types/food-tag.types"

const T = "2026-12-01T08:00:00.000Z"
const thai: CuisineDetail = {
  id: "c1", code: "THAI", slug: "thai", name: "Thai", description: null, status: "ACTIVE", countryCount: 1, merchantCount: 2, updatedAt: T, image: null, countries: [],
}
const stale = () => jsonResponse(409, { code: "CATALOGUE_CHANGED", message: "This changed since you opened it. Reload and make your change again." })

const fetchMock = vi.fn()
const sent = (n = -1) => { const [url, init] = fetchMock.mock.calls.at(n)!; return { url, method: init.method, body: JSON.parse(init.body) } }

beforeEach(() => {
  vi.clearAllMocks()
  fetchMock.mockReset().mockImplementation(async () => jsonResponse(200, { data: { id: "c2" } }))
  vi.stubGlobal("fetch", fetchMock)
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe("a cuisine's fields", () => {
  it("keep what was typed when someone else changed the cuisine first", async () => {
    fetchMock.mockImplementation(async () => stale())
    render(<CuisineFieldsForm cuisine={thai} />)
    const name = document.querySelector<HTMLInputElement>("#cuisine-name")!
    await type(name, "Thai food")
    await click(button("Save changes"))
    expect(sent()).toEqual({ url: "/api/catalogue/cuisines/c1", method: "PATCH", body: { name: "Thai food", description: "", expectedUpdatedAt: T } })
    expect(document.querySelector('[role="alert"]')!.textContent).toContain("Reload")
    expect(name.value).toBe("Thai food")
    // The page is not refreshed under them: that would arm the form with a version they never saw.
    expect(refresh).not.toHaveBeenCalled()
  })

  it("lead to the picture once it is created", async () => {
    render(<CuisineFieldsForm />)
    await type(document.querySelector<HTMLInputElement>("#cuisine-name")!, "Lao")
    await click(button("Add cuisine"))
    expect(push).toHaveBeenCalledWith("/food-tags/cuisines/c2/edit")
  })
})

it("a suspension carries the version, and shows the current state when that is old", async () => {
  fetchMock.mockImplementation(async () => stale())
  render(<FoodTagStatusActions kind="cuisines" singular="cuisine" tag={thai} />)
  await click(button("Suspend"))
  await click([...document.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button')].at(-1)!)
  expect(sent().body).toEqual({ status: "SUSPENDED", expectedUpdatedAt: T })
  expect(toast.error).toHaveBeenCalledTimes(1)
  expect(refresh).toHaveBeenCalledTimes(1)
})

describe("a cuisine's picture", () => {
  it("is removed at the version it was seen at", async () => {
    render(<CuisineImageForm id="c1" version={T} currentUrl="https://media.example/x.webp" currentAlt="A bowl" />)
    await click(button("Remove"))
    expect(sent()).toEqual({ url: "/api/catalogue/cuisines/c1/image", method: "DELETE", body: { expectedUpdatedAt: T } })
  })

  it("stays when a new one does not reach storage", async () => {
    vi.stubGlobal("Image", class { width = 1200; height = 1200; onload: null | (() => void) = null; set src(_: string) { queueMicrotask(() => this.onload?.()) } })
    URL.createObjectURL = () => "blob:x"
    fetchMock.mockImplementation(async (url: string) =>
      url.startsWith("/api") ? jsonResponse(201, { data: { uploadId: "u1", uploadUrl: "https://storage.example/u1" } }) : jsonResponse(500, {}))
    render(<CuisineImageForm id="c1" version={T} currentUrl={null} currentAlt={null} />)
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
    Object.defineProperty(input, "files", { value: [new File(["x"], "a.png", { type: "image/png" })] })
    input.dispatchEvent(new Event("change", { bubbles: true }))
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith("The upload did not complete. The picture is unchanged."))
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(["/api/catalogue/cuisines/c1/image/uploads", "https://storage.example/u1"])
  })
})
