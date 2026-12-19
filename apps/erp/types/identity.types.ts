// Frontend-local types for the identity module.
// Matches the updated AdminUser schema (firstName/lastName/employeeId).

/** An admin's scope tier (Go ADR-0002 §7): MARKET is one Geography
 *  marketplace area; it replaced CITY in slice 13. */
export type ScopeTier = "GLOBAL" | "COUNTRY" | "MARKET"

export interface AdminRole {
  id         : string
  name       : string
  displayName: string
  description: string | null
  /** The scope tiers the SERVER allows this role (ROLE_SCOPE_RULES). */
  allowedScopes?: ScopeTier[]
  /** False for roles never assigned in the ERP (super_admin). */
  assignable?   : boolean
}

export interface AdminPermission {
  id         : string
  key        : string
  module     : string
  description: string | null
  isActive   : boolean
}

export interface AdminUserScope {
  id               : string
  scopeType        : ScopeTier
  countryId        : string | null
  marketplaceAreaId: string | null
  country?         : { id: string; name: string; code: string } | null
  /** The scope's market (the directory sends id + name; the details page
   *  adds its country and lifecycle: DRAFT, AUTHORIZED or RETIRED). */
  market?          : { id: string; name: string; countryId?: string; status?: string } | null
}

export interface AdminUserListItem {
  id                  : string
  firstName           : string
  middleName?          : string
  lastName            : string
  email               : string
  employeeId          : string | null
  status              : string
  isActive            : boolean
  lastSeenAt          : string | null
  createdAt           : string
  invitationSentCount : number
  invitationSentAt    : string | null
  role                : { name: string; displayName: string } | null
  scopes              : AdminUserScope[]
  reviewAvailability  : string
  unavailableFrom     : string | null
  unavailableUntil    : string | null
  unavailableReason   : string | null
  /** Present once an invitation has been sent; the list carries only the status. */
  permissionSetup?    : { status: PermissionSetupStatus } | null
}

/** What the signed-in admin may do to this target — computed by the backend
 *  with the very checks its mutations run. Render these; never re-derive them. */
export interface AdminUserCapabilities {
  invite            : boolean
  /** Edit name and employee ID (never the email). */
  editProfile       : boolean
  changeRole        : boolean
  changeScope       : boolean
  suspend           : boolean
  reinstate         : boolean
  reactivate        : boolean
  deactivate        : boolean
  manageAvailability: boolean
  /** Ordinary delegation (permission ownership) applies to this target. */
  delegation        : boolean
  /** Recovery / bootstrap applies to this target. */
  recovery          : boolean
}

export interface AdminUserRef {
  id       : string
  firstName: string
  lastName : string
  email    : string
}

export interface AdminUserDetail extends AdminUserListItem {
  roleId             : string | null
  /** Who created the database record. */
  createdBy          : AdminUserRef | null
  /** Who sent the latest invitation; null when none was sent or the sender was not recorded. */
  invitationSentBy   : AdminUserRef | null
  invitationExpiresAt: string | null
  deactivatedAt      : string | null
  deactivationReason : string | null
  /** The account version; edit forms send it back so a stale form is refused. */
  updatedAt          : string
  /** The record is the signed-in administrator's own. */
  isSelf             : boolean
  permissionSetup    : PermissionSetupState | null
  permissions        : Array<{ permission: AdminPermission }>
  role        : { id: string; name: string; displayName: string; description: string | null } | null
  capabilities: AdminUserCapabilities
}

//* ─── Permission assignment (ordinary delegation + recovery) ─────────────────

export type AssignmentMode = "delegation" | "recovery"

export interface AssignmentOption {
  allowed: boolean
  /** The backend's refusal code when not allowed. */
  code   : string | null
  message: string | null
  /** Pool keys this admin may add or remove in this mode. */
  movable: string[]
}

export interface AssignmentTarget {
  id        : string
  firstName : string
  lastName  : string
  email     : string
  status    : string
  role      : { id: string; name: string; displayName: string } | null
  scope     : { tier: ScopeTier; countryId: string | null; marketplaceAreaId: string | null } | null
  scopeLabel: string | null
}

export interface PermissionOptions {
  target     : AssignmentTarget
  pool       : Array<{ key: string; module: string; description: string | null }>
  grants     : string[]
  staleGrants: string[]
  setup      : PermissionSetupState | null
  delegation : AssignmentOption
  recovery   : AssignmentOption
}

export interface DelegableAdmin extends AssignmentTarget {
  grantCount: number
  delegation: boolean
  recovery  : boolean
}

export interface ListDelegableAdminsResult {
  users     : DelegableAdmin[]
  total     : number
  page      : number
  pageSize  : number
  totalPages: number
}

//* ─── Pending permission setup ──────────────────────────────────────────────

export type PermissionSetupStatus = "PENDING" | "COMPLETED" | "CANCELLED"

/** An invited account's initial permission setup — one per account, shared by everyone who may complete it. */
export interface PermissionSetupState {
  status    : PermissionSetupStatus
  openedAt  : string
  resolvedAt: string | null
  resolvedBy: AdminUserRef | null
}

/** department: you are its normal audience · recovery: your recovery reaches it · oversight: within your reach, not yours to pick up first. */
export type SetupLane = "department" | "recovery" | "oversight"

export interface PendingSetup {
  openedAt : string
  lane     : SetupLane
  mode     : AssignmentMode
  /** Counted on your navigation. */
  attention: boolean
  target   : AssignmentTarget & { countryName: string | null }
}

export interface SetupCounts extends Record<SetupLane, number> {
  total    : number
  attention: number
}

export interface ListPendingSetupsResult {
  setups    : PendingSetup[]
  total     : number
  page      : number
  pageSize  : number
  totalPages: number
  /** Every setup you can see, by lane — not narrowed by the lane filter. */
  counts    : SetupCounts
}

export interface PendingSetupSummary {
  total    : number
  attention: number
}

export type AdminUserStatus = "pending" | "invited" | "active" | "suspended" | "deactivated"

/** Every administrator the viewer may see, by status — not narrowed by the list's filters. */
export type AdminStatusCounts = Record<AdminUserStatus, number> & { total: number }

export interface ListAdminUsersResult {
  users       : AdminUserListItem[]
  total       : number
  page        : number
  pageSize    : number
  totalPages  : number
  statusCounts: AdminStatusCounts
}

export type { AdminSessionData } from "@repo/types/admin-app"

export interface ScopeEntry {
  scopeType         : ScopeTier
  countryId?        : string
  marketplaceAreaId?: string
}

export interface Country {
  id   : string
  name : string
  code : string
}

/** A market a scope can name: an AUTHORIZED marketplace area of a country. */
export interface ScopeMarket {
  id        : string
  name      : string
  countryId : string
}




export interface AuditLogActor {
  id       : string
  firstName: string
  lastName : string
  email    : string
}

export interface AuditLogEntry {
  id         : string
  adminUserId: string | null
  action     : string
  entityType : string
  entityId   : string | null
  changes    : { before?: Record<string, unknown>; after?: Record<string, unknown> } | null
  metadata   : Record<string, unknown> | null
  createdAt  : string
  adminUser  : AuditLogActor | null   // who performed the action
  target     : AuditLogActor | null   // the admin the action was performed on
}

export interface ListAuditLogsResult {
  logs      : AuditLogEntry[]
  total     : number
  page      : number
  pageSize  : number
  totalPages: number
}

export type CreateUserFormValues = {
  firstName      : string
  middleName?    : string   // ✅ undefined instead of null
  lastName       : string
  email          : string
  employeeId     : string
  roleId         : string
  permissionKeys : string[]
  scopes         : ScopeEntry[]
}