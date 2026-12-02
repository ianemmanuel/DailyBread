// Mirrors backend DocumentTypeConfig / DocumentTypeMerchantType shapes
// (apps/backend/src/modules/admin/services/admin.documentType.service.ts).

export type DocumentScope       = "MERCHANT" | "OUTLET" | "CITY"
export type DocumentTypeStatus  = "ACTIVE" | "INACTIVE" | "DEPRECATED" | "ARCHIVED"
export type DocumentComplianceSeverity = "LOW" | "MEDIUM" | "CRITICAL"

export interface DocumentTypeMerchantTypeLink {
  id            : string
  documentTypeId: string
  merchantTypeId  : string
  isRequired    : boolean
  merchantType    : { id: string; name: string }
}

export interface DocumentTypeConfig {
  id               : string
  name             : string
  code             : string
  description      : string | null
  scope            : DocumentScope
  countryId        : string
  cityId           : string | null
  city             : { id: string; name: string } | null
  isRequired       : boolean
  requiresExpiry   : boolean
  expiryWarningDays: number
  // Compliance framework (phase 2) — see /merchants/compliance and the
  // DocumentTypeConfig comment in schema.prisma.
  complianceSeverity: DocumentComplianceSeverity
  gracePeriodDays   : number
  enforcedFrom      : string | null
  instructions     : string | null
  sampleUrl        : string | null
  status           : DocumentTypeStatus
  createdAt        : string
  updatedAt        : string
  merchantTypeConfigs: DocumentTypeMerchantTypeLink[]
  deactivatedByAdminId: string | null
  deactivatedByName    : string | null
  deactivatedAt        : string | null
  deactivationReason   : string | null
  // Roadmap VM-P1-05 — real MerchantDocument + OutletDocument rows against
  // this type. Once non-zero, scope can no longer be changed (backend
  // enforces this; the edit form disables the field using this count).
  documentCount: number
}

export interface DocumentTypeListResult {
  documentTypes: DocumentTypeConfig[]
  total        : number
  page         : number
  pageSize     : number
  totalPages   : number
}
