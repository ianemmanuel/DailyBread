import { z } from "zod"

/*
 * The Express backend's ONLY way to an outlet's document clearance (merchant
 * PLAN 1.7/1.8; the approved extension of the Express → Go internal exception,
 * Go ADR-0003 §6).
 *
 * The Go backend's Compliance module owns the rule and is the ONLY writer of
 * Outlet.clearanceStatus / clearanceUpdatedAt. The outlet-document workflows
 * stay in Express for now (uploads, admin review, the expiry cron) and ask Go:
 *
 *   hold      — BEFORE any change that can reduce clearance (a replacement
 *               upload, a rejection): Go closes the outlet first. If Go cannot
 *               be reached the change is refused, so a stale CLEARED can never
 *               outlive a document change.
 *   recompute — AFTER the change commits: Go decides and stores the verdict.
 *               If this fails the outlet simply stays closed (the hold) and
 *               Go's reconciliation repairs it; it is never approval.
 *   check     — the LIVE itemised verdict (writes nothing), for display.
 *
 * FAILS CLOSED, like the geography client: missing configuration, a timeout, a
 * network error, a non-2xx answer or a body outside the contract throw
 * ComplianceUnavailableError. No default "cleared", no cache, no retry, no rule.
 */

export const COMPLIANCE_TIMEOUT_MS = 2_000

export type ComplianceUnavailableCause =
  | "NOT_CONFIGURED" | "TIMEOUT" | "NETWORK" | "HTTP_STATUS" | "MALFORMED_RESPONSE"

/** Clearance could not be obtained or applied. Never treat it as cleared. */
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
  status        : z.enum(["MISSING", "PENDING_REVIEW", "APPROVED", "EXPIRED", "REJECTED"]),
}).strict()

const verdict = z.object({
  status   : z.enum(["CLEARED", "PENDING_DOCUMENTS"]),
  documents: z.array(item),
}).strict()

const held = z.object({ status: z.literal("PENDING_DOCUMENTS") }).strict()

const envelope = <T extends z.ZodTypeAny>(data: T) => z.object({ status: z.literal("success"), data }).passthrough()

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
  /** Decide and store the outlet's clearance. A missing outlet is `null`. */
  recompute(outletId: string): Promise<OutletClearanceVerdict | null>
  /** Close the outlet (PENDING_DOCUMENTS) before a change that can reduce clearance. */
  hold(outletId: string): Promise<void>
}

export function createComplianceClient(config: ComplianceClientConfig): ComplianceClient {
  const doFetch   = config.fetch ?? globalThis.fetch
  const timeoutMs = config.timeoutMs ?? COMPLIANCE_TIMEOUT_MS

  async function call<T>(method: "GET" | "POST", outletId: string, suffix: string, schema: z.ZodType<T>): Promise<T | null> {
    if (!config.baseUrl || !config.secret) {
      throw new ComplianceUnavailableError("NOT_CONFIGURED", "Outlet clearance is not configured (GO_INTERNAL_URL, INTERNAL_API_SECRET)")
    }
    const url = `${config.baseUrl.replace(/\/+$/, "")}/internal/v1/compliance/outlets/${encodeURIComponent(outletId)}/clearance${suffix}`

    let res: Response
    try {
      res = await doFetch(url, {
        method,
        headers : { "X-Internal-Secret": config.secret, ...(method === "POST" ? { "Content-Type": "application/json" } : {}) },
        body    : method === "POST" ? "{}" : undefined,
        signal  : AbortSignal.timeout(timeoutMs),
        redirect: "error",
      })
    } catch (err) {
      const name = (err as { name?: string } | null)?.name
      if (name === "TimeoutError" || name === "AbortError") {
        throw new ComplianceUnavailableError("TIMEOUT", `Clearance${suffix} timed out after ${timeoutMs} ms`)
      }
      throw new ComplianceUnavailableError("NETWORK", `Clearance${suffix} could not be reached`)
    }

    // The only answer that is not "unavailable": Go found no such outlet.
    if (res.status === 404) {
      await res.body?.cancel().catch(() => undefined)
      return null
    }
    if (!res.ok) {
      await res.body?.cancel().catch(() => undefined)
      throw new ComplianceUnavailableError("HTTP_STATUS", `Clearance${suffix} answered ${res.status}`, res.status)
    }

    let json: unknown
    try {
      json = await res.json()
    } catch {
      throw new ComplianceUnavailableError("MALFORMED_RESPONSE", `Clearance${suffix} answered a body that is not JSON`)
    }
    const parsed = envelope(schema).safeParse(json)
    if (!parsed.success) {
      throw new ComplianceUnavailableError("MALFORMED_RESPONSE", `Clearance${suffix} answered outside the contract`)
    }
    return parsed.data.data as T
  }

  return {
    check    : (outletId) => call("GET", outletId, "", verdict),
    recompute: (outletId) => call("POST", outletId, "/recompute", verdict),
    async hold(outletId) {
      // A held outlet that does not exist has nothing to protect.
      await call("POST", outletId, "/hold", held)
    },
  }
}
