import { env } from "@/env"
import { createComplianceClient } from "./client"

export {
  ComplianceUnavailableError,
  COMPLIANCE_TIMEOUT_MS,
  type ComplianceClient,
  type ComplianceUnavailableCause,
  type OutletClearanceVerdict,
  type OutletClearanceItem,
} from "./client"

/** The Go backend's outlet clearance (fails closed; see client.ts). */
export const compliance = createComplianceClient({ baseUrl: env.GO_INTERNAL_URL, secret: env.INTERNAL_API_SECRET })
