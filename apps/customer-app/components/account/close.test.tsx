// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act } from "react"
import { renderToStaticMarkup } from "react-dom/server"

const { signOut, verify, getAccount } = vi.hoisted(() => ({ signOut: vi.fn(), verify: vi.fn<() => Promise<void>>(), getAccount: vi.fn() }))
/* Clerk's hook as it behaves: on its hint it asks, then sends the request once more. */
vi.mock("@clerk/nextjs", () => ({
  useClerk: () => ({ signOut }),
  useReverification: (fetcher: () => Promise<unknown>) => async () => {
    const answer = (await fetcher()) as { clerk_error?: { type: string; reason: string } } | null
    if (answer?.clerk_error?.type !== "forbidden" || answer.clerk_error.reason !== "reverification-error") return answer
    await verify()
    return fetcher()
  },
}))
vi.mock("@clerk/nextjs/errors", () => ({ isReverificationCancelledError: (e: { code?: string }) => e?.code === "reverification_cancelled" }))
vi.mock("@/lib/data/account", () => ({ getAccount }))

import CloseAccountPage from "@/app/account/close/page"
import { button, cleanup, click, jsonResponse, render } from "@/test/dom"
import { CloseAccount } from "./CloseAccount"

const fetchMock = vi.fn<(path: string, init?: RequestInit) => Promise<Response>>()
const leave = vi.fn()
const closed = () => jsonResponse(200, { status: "success", data: { closed: true } })
const refused = (status: number, code: string, message = "no") => jsonResponse(status, { status: "error", code, message })
const box = () => document.querySelector<HTMLInputElement>("input[type=checkbox]")!
const alert = () => document.querySelector("[role=alert]")?.textContent ?? ""
const press = async () => { await click(box()); await click(button("Close my account")) }

beforeEach(() => {
  fetchMock.mockReset(); leave.mockReset()
  signOut.mockReset().mockResolvedValue(undefined)
  verify.mockReset().mockResolvedValue(undefined)
  vi.stubGlobal("fetch", fetchMock)
  vi.stubGlobal("location", { assign: leave })
})
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers() })

describe("closing your account", () => {
  it("needs the box ticked, then closes, signs out and leaves", async () => {
    fetchMock.mockResolvedValue(closed())
    render(<CloseAccount />)
    expect(button("Close my account")!.disabled).toBe(true)
    await press()
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(fetchMock.mock.calls[0]![0]).toBe("/api/account/close")
    expect(JSON.parse(fetchMock.mock.calls[0]![1]!.body as string)).toEqual({ acknowledged: true })
    expect(verify).not.toHaveBeenCalled()
    expect(signOut).toHaveBeenCalledWith({ redirectUrl: "/goodbye" })
    expect(leave).toHaveBeenCalledWith("/goodbye")
  })

  it("asks them to prove it is them when the backend wants it, and sends it again", async () => {
    fetchMock.mockResolvedValueOnce(refused(403, "REAUTHENTICATION_REQUIRED")).mockResolvedValueOnce(closed())
    render(<CloseAccount />)
    await press()
    expect(verify).toHaveBeenCalledOnce()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(leave).toHaveBeenCalledWith("/goodbye")
  })

  it("leaves the account open when they do not, or it did not help", async () => {
    fetchMock.mockImplementation(async () => refused(403, "REAUTHENTICATION_REQUIRED"))
    verify.mockRejectedValueOnce({ code: "reverification_cancelled" })
    render(<CloseAccount />)
    await press()
    expect(alert()).toContain("still open. To close it, confirm")
    await click(button("Close my account"))
    expect(alert()).toContain("couldn't confirm that it's you")
    expect(button("Close my account")!.disabled).toBe(false)
    expect(signOut).not.toHaveBeenCalled()
    expect(leave).not.toHaveBeenCalled()
  })

  it.each([
    [refused(403, "CUSTOMER_SUSPENDED", "Suspended. Write to help@example.test."), "help@example.test"],
    [refused(401, "MISSING_TOKEN"), "no longer signed in"],
    [refused(429, "RATE_LIMITED", "Too many requests."), "oo many"],
    /* These may have closed it: nothing may say that they did not. */
    [refused(500, "INTERNAL_ERROR", "x"), "couldn't confirm whether your account was closed"],
    [refused(503, "UNKNOWN_ERROR", "down"), "couldn't confirm whether your account was closed"],
  ])("says why it did not (%#)", async (answer, says) => {
    fetchMock.mockResolvedValue(answer)
    render(<CloseAccount />)
    await press()
    expect(alert()).toContain(says)
    expect(leave).not.toHaveBeenCalled()
  })

  it("does not say it is open when the answer got lost, and asking again settles it", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce(closed())
    render(<CloseAccount />)
    await press()
    expect(alert()).toContain("couldn't confirm whether your account was closed")
    expect(alert()).not.toContain("still open")
    expect(signOut).not.toHaveBeenCalled()
    await click(button("Close my account"))
    expect(leave).toHaveBeenCalledWith("/goodbye")
  })

  it("leaves even when signing out fails or never answers: their sign-in may be gone", async () => {
    fetchMock.mockImplementation(async () => closed())
    signOut.mockRejectedValueOnce(new Error("no session"))
    render(<CloseAccount />)
    await press()
    expect(leave).toHaveBeenCalledOnce()
    cleanup()
    vi.useFakeTimers()
    signOut.mockReturnValue(new Promise(() => {}))
    render(<CloseAccount />)
    await press()
    expect(leave).toHaveBeenCalledOnce()
    expect(button("Closing…")!.disabled).toBe(true)
    await act(async () => { await vi.advanceTimersByTimeAsync(5000) })
    expect(leave).toHaveBeenCalledTimes(2)
  })
})

describe("the closing page", () => {
  it("says what closing means before offering it", async () => {
    getAccount.mockResolvedValue({ kind: "ok", session: { customer: { email: "ada@example.test" } } })
    const html = renderToStaticMarkup(await CloseAccountPage())
    for (const text of ["ada@example.test", "permanent", "We erase your name, email, phone number, delivery addresses and cities", "delete your sign-in", "may look signed in", "clear its cookies", "sign up again", "We keep a record"]) {
      expect(html).toContain(text)
    }
  })

  it("sends a suspended customer to support, and offers nothing", async () => {
    getAccount.mockResolvedValue({ kind: "suspended", message: "Write to help@example.test." })
    const html = renderToStaticMarkup(await CloseAccountPage())
    expect(html).toContain("mailto:help@example.test")
    expect(html).not.toContain("Close my account")
  })
})
