import { z } from "zod"

/*
 * The Express backend's ONLY way to an outlet's document clearance (merchant
 * PLAN 1.7/1.8; the approved extension of the Express → Go internal exception,
 * Go ADR-0003 §6).
 *
 * The Go backend's Compliance module owns documents, inspections and the rule
 * (merchant PLAN Part 3). This is a compatibility READER, for the outlet pages
 * Express still serves: the live itemised verdict, and whether the premises
 * inspection stands. It is removed with those pages' readiness in Part 4.
 *
 * FAILS CLOSED, like the geography client: missing configuration, a timeout, a
 * network error, a non-2xx answer or a body outside the contract throw
 * ComplianceUnavailableError. No default "cleared", no cache, no retry, no rule.
 */

export const COMPLIANCE_TIMEOUT_MS = 2_000

export type ComplianceUnavailableCause =
  | "NOT_CONFIGURED" | "TIMEOUT" | "NETWORK" | "HTTP_STATUS" | "MALFORMED_RESPONSE"

/** Clearance could not be obtained. Never treat it as cleared. */
export class ComplianceUnavailableError extends Error {
  readonly reason: ComplianceUnavailableCause
  readonly status?: number
  constructor(reason: ComplianceUnavailableCause, message: string, status?: number) {
    super(message)
    this.name   = "ComplianceUnavailableError"
    this.reason = reason
    this.status = status
    Object.setPrototypeOf(this, ComplianceUnavailableError.prototype)
  }
}

const item = z.object({
  documentTypeId: z.string(),
  name          : z.string(),
  status        : z.enum(["MISSING", "PENDING_REVIEW", "APPROVED", "EXPIRED", "REJECTED", "INVALIDATED", "EXPIRY_MISSING"]),
}).strict()

const inspection = z.object({
  required: z.boolean(),
  valid   : z.boolean(),
  blocker : z.enum([
    "INSPECTION_REQUIRED", "INSPECTION_SCHEDULED", "INSPECTION_IN_PROGRESS", "INSPECTION_FAILED", "INSPECTION_EXPIRED",
  ]).nullable(),
}).strict()

const verdict = z.object({
  status   : z.enum(["CLEARED", "PENDING_DOCUMENTS"]),
  documents: z.array(item),
  inspection,
}).strict()

const envelope = z.object({ status: z.literal("success"), data: verdict }).passthrough()

export type OutletClearanceVerdict = z.infer<typeof verdict>
export type OutletClearanceItem = z.infer<typeof item>

export interface ComplianceClientConfig {
  /** The Go backend's own origin (GO_INTERNAL_URL). */
  baseUrl?: string
  /** INTERNAL_API_SECRET. */
  secret?: string
  fetch?: typeof fetch
  timeoutMs?: number
}

export interface ComplianceClient {
  /** The live verdict (writes nothing). A missing outlet is `null`. */
  check(outletId: string): Promise<OutletClearanceVerdict | null>
}

export function createComplianceClient(config: ComplianceClientConfig): ComplianceClient {
  const doFetch   = config.fetch ?? globalThis.fetch
  const timeoutMs = config.timeoutMs ?? COMPLIANCE_TIMEOUT_MS

  async function check(outletId: string): Promise<OutletClearanceVerdict | null> {
    if (!config.baseUrl || !config.secret) {
      throw new ComplianceUnavailableError("NOT_CONFIGURED", "Outlet clearance is not configured (GO_INTERNAL_URL, INTERNAL_API_SECRET)")
    }
    const url = `${config.baseUrl.replace(/\/+$/, "")}/internal/v1/compliance/outlets/${encodeURIComponent(outletId)}/clearance`

    let res: Response
    try {
      res = await doFetch(url, {
        method  : "GET",
        headers : { "X-Internal-Secret": config.secret },
        signal  : AbortSignal.timeout(timeoutMs),
        redirect: "error",
      })
    } catch (err) {
      const name = (err as { name?: string } | null)?.name
      if (name === "TimeoutError" || name === "AbortError") {
        throw new ComplianceUnavailableError("TIMEOUT", `Clearance timed out after ${timeoutMs} ms`)
      }
      throw new ComplianceUnavailableError("NETWORK", `Clearance could not be reached`)
    }

    // The only answer that is not "unavailable": Go found no such outlet.
    if (res.status === 404) {
      await res.body?.cancel().catch(() => undefined)
      return null
    }
    if (!res.ok) {
      await res.body?.cancel().catch(() => undefined)
      throw new ComplianceUnavailableError("HTTP_STATUS", `Clearance answered ${res.status}`, res.status)
    }

    let json: unknown
    try {
      json = await res.json()
    } catch {
      throw new ComplianceUnavailableError("MALFORMED_RESPONSE", `Clearance answered a body that is not JSON`)
    }
    const parsed = envelope.safeParse(json)
    if (!parsed.success) {
      throw new ComplianceUnavailableError("MALFORMED_RESPONSE", `Clearance answered outside the contract`)
    }
    return parsed.data.data
  }

  return { check }
}
