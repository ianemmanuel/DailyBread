// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { button, cleanup, click, jsonResponse, render, type } from "@/test/dom"
import type { PermissionOptions } from "@/types"

const refresh = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import { PermissionEditor } from "./PermissionEditor"

const POOL = [
  { key: "merchants:meals:read",     module: "merchants", description: "Read meals" },
  { key: "merchants:meals:moderate", module: "merchants", description: "Moderate meals" },
  { key: "merchants:outlets:read",   module: "merchants", description: "Read outlets" },
  { key: "reports:sales:read",     module: "reports", description: "Sales reports" },
]

function optionsWith(overrides: Partial<PermissionOptions> = {}): PermissionOptions {
  return {
    target: {
      id: "t-1", firstName: "Grace", lastName: "Hopper", email: "g@example.test", status: "active",
      role: { id: "r", name: "merchant_ops", displayName: "Merchant Ops" }, scope: null, scopeLabel: "Kenya",
    },
    pool       : POOL,
    grants     : ["merchants:meals:read"],
    staleGrants: [],
    setup      : null,
    delegation : { allowed: true, code: null, message: null, movable: ["merchants:meals:read", "merchants:meals:moderate"] },
    recovery   : { allowed: false, code: "FORBIDDEN", message: null, movable: [] },
    ...overrides,
  }
}

const fetchSpy = vi.fn()
beforeEach(() => { fetchSpy.mockReset(); refresh.mockReset(); vi.stubGlobal("fetch", fetchSpy) })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const box = (key: string) => {
  const label = [...document.querySelectorAll("label")].find((l) => l.textContent?.includes(key.split(":").slice(1).join(":")))
  return label?.querySelector<HTMLButtonElement>("[role=checkbox]") ?? null
}

describe("PermissionEditor", () => {
  it("shows the current grants checked and locks keys the server did not list as movable", () => {
    render(<PermissionEditor options={optionsWith()} />)
    expect(box("merchants:meals:read")?.getAttribute("aria-checked")).toBe("true")
    expect(box("merchants:meals:moderate")?.disabled).toBe(false)
    expect(box("merchants:outlets:read")?.disabled).toBe(true)
    expect(button("Review changes")?.disabled).toBe(true)
  })

  it("search narrows the list by key, module or description", async () => {
    render(<PermissionEditor options={optionsWith()} />)
    await type(document.querySelector("input[type=search]"), "sales")
    expect(box("reports:sales:read")).not.toBeNull()
    expect(box("merchants:meals:read")).toBeNull()
    await type(document.querySelector("input[type=search]"), "nothing-like-this")
    expect(document.body.textContent).toContain("No permissions match your search.")
  })

  it("saves the selected keys through the delegation route", async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse(200, { data: { updated: 2 } }))
    const onSaved = vi.fn()
    render(<PermissionEditor options={optionsWith()} onSaved={onSaved} />)
    await click(box("merchants:meals:moderate"))
    await click(button("Review changes"))
    await click(button("Confirm and save"))
    const [url, init] = fetchSpy.mock.calls[0]!
    expect(url).toBe("/api/identity/users/t-1/permissions")
    expect(JSON.parse(init.body).permissionKeys.sort()).toEqual(["merchants:meals:moderate", "merchants:meals:read"])
    expect(onSaved).toHaveBeenCalled()
    expect(refresh).toHaveBeenCalled()
  })

  it("shows the backend's refusal and does not report success", async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse(403, { message: "You can only grant or remove permissions you hold yourself" }))
    const onSaved = vi.fn()
    render(<PermissionEditor options={optionsWith()} onSaved={onSaved} />)
    await click(box("merchants:meals:moderate"))
    await click(button("Review changes"))
    await click(button("Confirm and save"))
    expect(document.querySelector("[role=alert]")?.textContent).toBe("You can only grant or remove permissions you hold yourself")
    expect(onSaved).not.toHaveBeenCalled()
  })

  it("sends the grants it started from, so the backend can refuse a stale save", async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse(200, { data: { updated: 2 } }))
    render(<PermissionEditor options={optionsWith()} />)
    await click(box("merchants:meals:moderate"))
    await click(button("Review changes"))
    await click(button("Confirm and save"))
    expect(JSON.parse(fetchSpy.mock.calls[0]![1].body).expectedGrants).toEqual(["merchants:meals:read"])
  })

  it("a setup someone else completed: says so, keeps the selection and offers the latest state", async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse(409, {
      code: "PERMISSION_SETUP_COMPLETED", message: "Someone else has already set up this administrator's permissions — reload to see them",
    }))
    const onSaved = vi.fn()
    render(<PermissionEditor options={optionsWith({ grants: [] })} onSaved={onSaved} />)
    await click(box("merchants:meals:moderate"))
    await click(button("Review changes"))
    await click(button("Confirm and save"))
    expect(document.querySelector("[role=alert]")?.textContent).toContain("Someone else has already set up")
    expect(onSaved).not.toHaveBeenCalled()
    expect(refresh).not.toHaveBeenCalled()
    await click(button("Load latest"))
    expect(refresh).toHaveBeenCalled()
    await click(button("Back"))
    expect(box("merchants:meals:moderate")?.getAttribute("aria-checked")).toBe("true")
  })

  it("an ordinary refusal offers no reload", async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse(403, { code: "PERMISSION_NOT_HELD", message: "Not yours to grant" }))
    render(<PermissionEditor options={optionsWith()} />)
    await click(box("merchants:meals:moderate"))
    await click(button("Review changes"))
    await click(button("Confirm and save"))
    expect(button("Load latest")).toBeNull()
  })

  it("review spells out every change, with its description, before anything is sent", async () => {
    render(<PermissionEditor options={optionsWith({ staleGrants: ["old:thing:read"], grants: ["merchants:meals:read", "old:thing:read"] })} />)
    await click(box("merchants:meals:moderate"))
    await click(box("merchants:meals:read"))
    await click(button("Review changes"))
    const added   = document.querySelector("[aria-label='Permissions to add']")!
    const removed = document.querySelector("[aria-label='Permissions to remove']")!
    expect(added.textContent).toContain("Adding 1 permission")
    expect(added.textContent).toContain("Meals · Moderate")
    expect(added.textContent).toContain("Moderate meals")
    expect(added.textContent).toContain("merchants:meals:moderate")
    expect(removed.textContent).toContain("Removing 2 permissions")
    expect(removed.textContent).toContain("Read meals")
    expect(removed.textContent).toContain("No longer part of this role")
    expect(fetchSpy).not.toHaveBeenCalled()
    await click(button("Back"))
    expect(box("merchants:meals:moderate")?.getAttribute("aria-checked")).toBe("true")
  })

  it("cancel discards the selection without saving", async () => {
    const onCancel = vi.fn()
    render(<PermissionEditor options={optionsWith()} onCancel={onCancel} />)
    await click(box("merchants:meals:moderate"))
    await click(button("Cancel"))
    expect(box("merchants:meals:moderate")?.getAttribute("aria-checked")).toBe("false")
    expect(fetchSpy).not.toHaveBeenCalled()
    expect(onCancel).toHaveBeenCalled()
  })

  it("recovery needs an explicit confirmation and posts to the recovery route", async () => {
    fetchSpy.mockResolvedValueOnce(jsonResponse(200, { data: { updated: 1 } }))
    render(<PermissionEditor options={optionsWith({
      delegation: { allowed: false, code: "ROLE_NOT_MANAGEABLE", message: null, movable: [] },
      recovery  : { allowed: true, code: null, message: null, movable: POOL.map((p) => p.key) },
    })} />)
    await click(box("merchants:outlets:read"))
    await click(button("Review changes"))
    expect(fetchSpy).not.toHaveBeenCalled()
    await click(button("Confirm and assign"))
    expect(fetchSpy.mock.calls[0]![0]).toBe("/api/identity/users/t-1/permissions/recovery")
  })

  it("explains when neither authority applies", () => {
    render(<PermissionEditor options={optionsWith({
      delegation: { allowed: false, code: "SCOPE_FORBIDDEN", message: "This administrator is outside your scope", movable: [] },
    })} />)
    expect(document.body.textContent).toContain("This administrator is outside your scope")
    expect(document.querySelector("[role=checkbox]")).toBeNull()
  })
})
