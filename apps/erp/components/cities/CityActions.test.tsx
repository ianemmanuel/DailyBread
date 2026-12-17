// @vitest-environment jsdom
import { useState } from "react"
import { act } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { button, byText, cleanup, click, jsonResponse, render, type } from "@/test/dom"

const refresh = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import { CityActions } from "./CityActions"

type Version = { name: string; updatedAt: string }
const V1: Version = { name: "Old Name", updatedAt: "2026-12-17T10:00:00.000Z" }
const V2: Version = { name: "Other Admin Name", updatedAt: "2026-12-17T10:05:00.000Z" }

// What the page does on router.refresh(): the server component re-renders with the latest city.
let setLatest: (v: Version) => void = () => {}
function Harness() {
  const [v, setV] = useState<Version>(V1)
  setLatest = setV
  return <CityActions canWrite city={{ id: "c-1", name: v.name, latitude: 1.5, longitude: 36.5, status: "ACTIVE", updatedAt: v.updatedAt }} />
}
const showLatest = (v: Version) => act(() => setLatest(v))

const fetchSpy = vi.fn()
beforeEach(() => { fetchSpy.mockReset(); refresh.mockReset(); vi.stubGlobal("fetch", fetchSpy) })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const nameInput = () => document.querySelector<HTMLInputElement>("[role=alertdialog] input")
const dialog = () => document.querySelector("[role=alertdialog]")
const saveButton = () => button("Save changes") ?? button("Save")
const staleBody = { status: "error", code: "CONCURRENT_MODIFICATION", message: "This city was changed by someone else just now. Reload and try again" }

describe("CityActions edit form", () => {
  it("seeds from the city when it opens and sends that version as expectedUpdatedAt", async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse(200, { status: "success" }))
    render(<Harness />)
    await click(button("Edit Old Name"))
    expect(nameInput()?.value).toBe("Old Name")
    await type(nameInput(), "New Name")
    await click(saveButton())
    const body = JSON.parse(fetchSpy.mock.calls[0][1].body)
    expect(body).toMatchObject({ expectedUpdatedAt: V1.updatedAt, name: "New Name" })
  })

  it("after a stale-write conflict and refresh, reopening shows the latest values and no old error", async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse(409, staleBody))
    render(<Harness />)
    await click(button("Edit Old Name"))
    await type(nameInput(), "My Edit")
    await click(saveButton())

    expect(refresh).toHaveBeenCalledTimes(1)
    expect(dialog()).toBeNull()
    await showLatest(V2) // the refreshed page

    await click(button("Edit Other Admin Name"))
    expect(nameInput()?.value).toBe("Other Admin Name") // not "My Edit", not "Old Name"
    expect(byText("This city was changed by someone else just now. Reload and try again")).toBeNull()
    expect(document.querySelector("[role=alertdialog] .text-destructive")).toBeNull()

    // Saving now sends the latest version with the latest (unchanged) values: nothing stale is re-sent.
    fetchSpy.mockResolvedValueOnce(jsonResponse(200, { status: "success" }))
    await click(saveButton())
    expect(JSON.parse(fetchSpy.mock.calls[1][1].body)).toMatchObject({ expectedUpdatedAt: V2.updatedAt, name: "Other Admin Name" })
  })

  it("clears a previous validation error when the dialog is opened again", async () => {
    render(<Harness />)
    await click(button("Edit Old Name"))
    await type(nameInput(), "")
    await click(saveButton())
    expect(byText("Name is required.")).not.toBeNull()
    await click(button("Cancel"))
    await click(button("Edit Old Name"))
    expect(byText("Name is required.")).toBeNull()
    expect(nameInput()?.value).toBe("Old Name")
  })

  it("does not overwrite what is typed when the city changes under an open form; saving is blocked until the latest values are loaded", async () => {
    render(<Harness />)
    await click(button("Edit Old Name"))
    await type(nameInput(), "Half typed")
    await showLatest(V2)

    expect(nameInput()?.value).toBe("Half typed") // user input is not overwritten
    expect(document.querySelector("[role=alert]")?.textContent).toContain("changed by someone else")
    expect(saveButton()?.disabled).toBe(true)
    expect(fetchSpy).not.toHaveBeenCalled()

    await click(button("Load latest values"))
    expect(nameInput()?.value).toBe("Other Admin Name")
    expect(document.querySelector("[role=alert]")).toBeNull()
    expect(saveButton()?.disabled).toBe(false)
  })
})
