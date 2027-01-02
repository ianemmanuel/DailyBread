// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { AdminPermissions } from "@repo/types/admin-app"
import { toast } from "sonner"
import { button, byText, cleanup, click, jsonResponse, render, type } from "@/test/dom"
import { closedHow, customerName, customerTitle, eventTitle, lookupBody } from "@/lib/customers"
import { navSections } from "@/utils/constants/nav-items"
import { CloseCustomer } from "./CloseCustomer"
import { CustomerActions } from "./CustomerActions"
import { CustomerLookup } from "./CustomerLookup"

const refresh = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const fetchMock = vi.fn()
beforeEach(() => {
  refresh.mockReset()
  vi.mocked(toast.error).mockReset()
  fetchMock.mockReset()
  vi.stubGlobal("fetch", fetchMock)
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const sent = () => ({ url: fetchMock.mock.calls[0]![0], body: JSON.parse(fetchMock.mock.calls[0]![1].body) })
const confirm = () => [...document.querySelectorAll<HTMLButtonElement>("[role=alertdialog] button")].at(-1)!
const customer = (over: object = {}) => ({
  id: "c1", email: "a@example.test", status: "ACTIVE" as const, emailVerified: true, capabilities: { canSuspend: false, canReinstate: false, canClose: false }, ...over,
})

describe("customer actions", () => {
  it("offers nothing the server did not", () => {
    render(<CustomerActions customer={customer()} />)
    expect(document.querySelectorAll("button")).toHaveLength(0)
  })

  it("suspends with a reason, which it requires and calls internal", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { data: {} }))
    render(<CustomerActions customer={customer({ capabilities: { canSuspend: true, canReinstate: false, canClose: false } })} />)
    await click(button("Suspend"))
    expect(document.body.textContent).toContain("never the reason")
    expect(document.body.textContent).toContain("A new account that verifies this email")
    expect(confirm().disabled).toBe(true)
    await type(document.querySelector("#customer-reason"), "  Repeated chargebacks ")
    await click(confirm())
    expect(sent()).toEqual({ url: "/api/customers/c1/suspend", body: { reason: "Repeated chargebacks" } })
    expect(refresh).toHaveBeenCalled()
  })

  it("promises nothing about new accounts when the email is not verified", async () => {
    render(<CustomerActions customer={customer({ emailVerified: false, capabilities: { canSuspend: true, canReinstate: false, canClose: false } })} />)
    await click(button("Suspend"))
    expect(document.body.textContent).not.toContain("A new account")
  })

  it("keeps the dialog open on a refusal, and shows it", async () => {
    fetchMock.mockResolvedValue(jsonResponse(403, { code: "CUSTOMER_SCOPE_FORBIDDEN", message: "Not yours to do." }))
    render(<CustomerActions customer={customer({ status: "SUSPENDED", capabilities: { canSuspend: false, canReinstate: true, canClose: false } })} />)
    await click(button("Reinstate"))
    await click(confirm())
    expect(sent().url).toBe("/api/customers/c1/reinstate")
    expect(byText("Not yours to do.", "[role=alert]")).not.toBeNull()
    expect(refresh).not.toHaveBeenCalled()
  })

  // Left open, it would turn into the opposite action once the page is refreshed, and
  // pressing again would undo what the other admin had just decided.
  it.each([
    ["ALREADY_SUSPENDED", "ACTIVE", "Suspend"],
    ["CUSTOMER_DELETED", "ACTIVE", "Suspend"],
    ["NOT_SUSPENDED", "SUSPENDED", "Reinstate"],
    ["STATUS_CHANGED", "SUSPENDED", "Reinstate"],
  ] as const)("closes, says so and refreshes when someone else decided first (%s)", async (code, status, act) => {
    fetchMock.mockResolvedValue(jsonResponse(409, { code, message: "Somebody was first." }))
    const suspend = act === "Suspend"
    render(<CustomerActions customer={customer({ status, capabilities: { canSuspend: suspend, canReinstate: !suspend, canClose: false } })} />)
    await click(button(act))
    if (suspend) await type(document.querySelector("#customer-reason"), "Chargebacks")
    await click(confirm())
    expect(document.querySelector("[role=alertdialog]")).toBeNull()
    expect(toast.error).toHaveBeenCalledWith("Somebody was first.")
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("calls it what it is for a deleted account", async () => {
    render(<CustomerActions customer={customer({ status: "DELETED", capabilities: { canSuspend: false, canReinstate: true, canClose: false } })} />)
    expect(button("Reinstate")).toBeNull()
    await click(button("Lift email restriction"))
    expect(document.body.textContent).toContain("The account stays deleted.")
  })
})

describe("closing an account", () => {
  const open = (over: object = {}) => ({
    id: "c1", email: "a@example.test", holdsBackNewAccounts: false, capabilities: { canSuspend: true, canReinstate: false, canClose: true }, ...over,
  })

  it("is not offered unless the server did", () => {
    render(<CloseCustomer customer={open({ capabilities: { canSuspend: true, canReinstate: true, canClose: false } })} />)
    expect(document.querySelectorAll("button")).toHaveLength(0)
  })

  it("says it is final and what goes, and needs a reason", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { data: {} }))
    render(<CloseCustomer customer={open()} />)
    await click(button("Close account"))
    for (const text of ["cannot be undone", "are erased", "sign-in is deleted", "sign up again with the same email", "leave out their name"]) {
      expect(document.body.textContent).toContain(text)
    }
    expect(confirm().disabled).toBe(true)
    await type(document.querySelector("#close-reason"), "   ")
    expect(confirm().disabled).toBe(true)
    await type(document.querySelector("#close-reason"), " Asked by phone ")
    await click(confirm())
    expect(sent()).toEqual({ url: "/api/customers/c1/close", body: { reason: "Asked by phone" } })
    expect(document.querySelector("[role=alertdialog]")).toBeNull()
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it("says what a suspension goes on doing", async () => {
    render(<CloseCustomer customer={open({ holdsBackNewAccounts: true })} />)
    await click(button("Close account"))
    expect(document.body.textContent).toContain("still starts suspended")
    expect(document.body.textContent).not.toContain("as a new customer")
  })

  it("keeps the dialog and the reason on a refusal, and closes when it was closed already", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(403, { code: "CUSTOMER_SCOPE_FORBIDDEN", message: "Not yours to do." }))
    render(<CloseCustomer customer={open()} />)
    await click(button("Close account"))
    await type(document.querySelector("#close-reason"), "Asked")
    await click(confirm())
    expect(byText("Not yours to do.", "[role=alert]")).not.toBeNull()
    expect(document.querySelector<HTMLTextAreaElement>("#close-reason")!.value).toBe("Asked")
    expect(refresh).not.toHaveBeenCalled()
    fetchMock.mockResolvedValueOnce(jsonResponse(409, { code: "CUSTOMER_DELETED", message: "This account is closed already" }))
    await click(confirm())
    expect(document.querySelector("[role=alertdialog]")).toBeNull()
    expect(toast.error).toHaveBeenCalledWith("This account is closed already")
    expect(refresh).toHaveBeenCalledTimes(1)
  })
})

describe("customer lookup", () => {
  const row = { id: "c9", email: "far@example.test", firstName: null, lastName: null, fullName: null, nameComplete: false, phone: null, status: "ACTIVE", suspendedAt: null, createdAt: "2026-01-01T00:00:00.000Z" }

  it("links only to a customer this admin may open", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { data: { customers: [{ ...row, inReach: false }, { ...row, id: "c2", inReach: true }] } }))
    render(<CustomerLookup />)
    await type(document.querySelector("#customer-lookup"), "far@example.test")
    await click(button("Find"))
    expect(sent()).toEqual({ url: "/api/customers/lookup", body: { email: "far@example.test" } })
    expect([...document.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(["/customers/c2"])
    expect(document.body.textContent).toContain("Outside your area")
  })

  it("says when nobody has it", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { data: { customers: [] } }))
    render(<CustomerLookup />)
    await type(document.querySelector("#customer-lookup"), "+254700000000")
    await click(button("Find"))
    expect(sent().body).toEqual({ phone: "+254700000000" })
    expect(document.body.textContent).toContain("Nobody has exactly that email or phone.")
  })
})

describe("customer wording", () => {
  it("never cuts an old single name into two", () => {
    expect(customerName({ firstName: null, lastName: null, fullName: "Mary Jane Watson" })).toBe("Mary Jane Watson")
    expect(customerName({ firstName: "Mary", lastName: null, fullName: "Mary Jane Watson" })).toBe("Mary")
    expect(customerName({ firstName: null, lastName: null, fullName: null })).toBeNull()
  })

  it("names the details that changed, and shows an action it does not know", () => {
    expect(eventTitle({ action: "customer_account.profile_updated", fields: ["firstName", "phone"], cause: null })).toBe("Changed their first name, phone")
    expect(eventTitle({ action: "customer_account.new_thing", fields: [], cause: null })).toBe("customer_account.new_thing")
  })

  it("names a closed account, and why it was closed", () => {
    const nobody = { firstName: null, lastName: null, fullName: null }
    expect(customerTitle({ ...nobody, status: "DELETED" })).toBe("Deleted customer")
    expect(customerTitle({ ...nobody, status: "ACTIVE" })).toBe("No name given")
    expect(eventTitle({ action: "customer_account.closed", fields: [], cause: "CUSTOMER" })).toBe("Closed by the customer")
    expect(closedHow("SUPPORT")).toBe("Closed by support")
    expect(closedHow(null)).toBe("Closed")
  })

  it("asks by email or phone, whichever was typed", () => {
    expect(lookupBody(" a@b.test ")).toEqual({ email: "a@b.test" })
    expect(lookupBody("+254 700 000 000")).toEqual({ phone: "+254 700 000 000" })
  })

  it("shows the sidebar link only with the permission the page asks for", () => {
    const item = navSections.flatMap((s) => s.items).find((i) => i.href === "/customers")
    expect(item?.requiredPermission).toBe(AdminPermissions.CUSTOMERS_PROFILES_READ)
  })
})
