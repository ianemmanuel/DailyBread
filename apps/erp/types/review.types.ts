// The Go backend's review contract (merchant module, Part 2): one engine for
// merchant and outlet applications. What the viewer may do is `capabilities`;
// the ERP never derives it from permissions or status.

export type ReviewKind = "merchant" | "outlet"
export type RiskLevel  = "STANDARD" | "HIGH"

export interface ReviewFinding { code: string; message: string; overridable: boolean }

export interface ReviewMatch {
  kind         : "BANNED_MERCHANT" | "SUSPENDED_MERCHANT" | "REJECTED_APPLICATION" | "DECOMMISSIONED_OUTLET" | "REJECTED_OUTLET_APPLICATION"
  id           : string
  name         : string
  countryId    : string
  on           : string[]
  strong       : boolean
  banOverturned: boolean
  /** Another country's record: that it exists is shown, whose it is is not. */
  hidden?      : boolean
}

export interface ReviewItem {
  target          : "FIELD" | "DOCUMENT" | "GENERAL"
  field           : string | null
  documentTypeId  : string | null
  documentTypeName: string | null
  message         : string
}

export interface ReviewSubmission {
  id          : string
  round       : number
  submittedAt : string
  snapshot    : Record<string, unknown>
  documents   : { documentTypeId: string; name: string; documentName: string | null; version: number }[]
  riskMatches : ReviewMatch[]
  termsVersion: string | null
  migrated    : boolean
}

export interface ReviewDecision {
  id               : string
  submissionId     : string | null
  kind             : "APPROVED" | "REJECTED" | "REVISION_REQUESTED" | "APPROVAL_RECOMMENDED"
  decidedByName    : string | null
  decidedAt        : string
  reasonCode       : string | null
  message          : string | null
  internalNote     : string | null
  firstApproverName: string | null
  overrides        : { code: string; detail: string; justification: string }[]
  items            : ReviewItem[]
  migrated         : boolean
}

export interface ReviewAssignment {
  action   : string
  fromName : string | null
  toName   : string | null
  byName   : string | null
  reason   : string | null
  createdAt: string
}

export interface ReviewClocks {
  asOf            : string
  waitingOn       : "REVIEWER" | "APPLICANT" | "NONE"
  waitingSince    : string | null
  queueSeconds    : number
  reviewSeconds   : number
  applicantSeconds: number
  totalSeconds    : number
}

export interface ReviewCapabilities {
  canClaim          : boolean
  canStartReview    : boolean
  canApprove        : boolean
  canReject         : boolean
  canRequestRevision: boolean
  canReassign       : boolean
  canEscalate       : boolean
  canFlagRisk       : boolean
  canOverride       : boolean
  approvalStep      : "FINAL" | "RECOMMEND" | "SECOND"
  blocked           : string
}

export interface ReviewCase {
  id                    : string
  assignedReviewerId    : string | null
  assignedReviewerName  : string | null
  assignedAt            : string | null
  escalatedAt           : string | null
  escalatedByAdminId    : string | null
  escalatedByAdminName  : string | null
  escalationReason      : string | null
  riskLevel             : RiskLevel
  riskReasons           : string[]
  riskNote              : string | null
  awaitingSecondApproval: boolean
  currentSubmissionId   : string | null
  submissions           : ReviewSubmission[]
  decisions             : ReviewDecision[]
  assignments           : ReviewAssignment[]
  clocks                : ReviewClocks
  findings              : ReviewFinding[]
  capabilities          : ReviewCapabilities
}

export interface ReviewRequirement {
  documentTypeId: string
  name          : string
  isRequired    : boolean
  /** The law asks for it: nobody can approve over it. */
  legallyMandatory: boolean
  standing      : string
  uploaded      : boolean
}

/** The application's current document of one type (Compliance's row, never its storage key). */
export interface ApplicationDocument {
  id             : string
  documentTypeId : string
  documentType   : { id: string; name: string }
  documentNumber : string | null
  documentName   : string | null
  mimeType       : string | null
  status         : string
  issueDate      : string | null
  expiryDate     : string | null
  createdAt      : string
  rejectionReason: string | null
  revisionNotes  : string | null
  version        : number
  contentSha256  : string | null
}

export interface ReviewedRecord {
  review      : ReviewCase
  matches     : ReviewMatch[]
  requirements: ReviewRequirement[]
  documents   : ApplicationDocument[]
}

export interface OutletApplicationListItem {
  id                  : string
  kind                : "NEW_OUTLET" | "REASSESSMENT"
  outletId            : string | null
  name                : string | null
  addressLine1        : string | null
  status              : string
  submittedAt         : string | null
  revisionCount       : number
  merchant            : { id: string; legalBusinessName: string; status: string }
  country             : { id: string; name: string; code: string }
  cityName            : string | null
  operatingFormatName : string | null
  assignedReviewerId  : string | null
  assignedReviewerName: string | null
  escalatedByAdminId  : string | null
  riskLevel           : RiskLevel
}

export interface OutletApplicationListResult {
  applications: OutletApplicationListItem[]
  total       : number
  page        : number
  pageSize    : number
  totalPages  : number
}

export interface OutletApplicationDetail extends ReviewedRecord {
  id               : string
  kind             : "NEW_OUTLET" | "REASSESSMENT"
  outletId         : string | null
  status           : string
  name             : string | null
  addressLine1     : string | null
  addressLine2     : string | null
  neighborhood     : string | null
  postalCode       : string | null
  latitude         : number | null
  longitude        : number | null
  phone            : string | null
  email            : string | null
  bio              : string | null
  deliveryRadius   : number | null
  submittedAt      : string | null
  revisionCount    : number
  city             : { id: string; name: string } | null
  operatingFormat  : { id: string; name: string } | null
  country          : { id: string; name: string; code: string }
  merchant         : { id: string; legalBusinessName: string; status: string }
}

export type FormatStatus = "ACTIVE" | "SUSPENDED" | "DEPRECATED"

export interface OperatingFormat {
  id          : string
  code        : string
  name        : string
  description : string | null
  status      : FormatStatus
  /** Only for a global admin: a count over every country. */
  outletCount?: number
  countries?  : { id: string; name: string; code: string; status: "ACTIVE" | "INACTIVE" }[]
}

export interface OperatingFormatList {
  formats           : OperatingFormat[]
  canManageCatalog  : boolean
  canManageCountries: boolean
}
