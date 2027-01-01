/* The Go backend's customers (its docs/customer/customer.md). What an admin may see is
 * decided there: a row that arrives is one they may see. */

export type CustomerStatus = "ACTIVE" | "SUSPENDED" | "DELETED"

export interface CustomerRow {
  id          : string
  email       : string
  firstName   : string | null
  lastName    : string | null
  /** A name from before there were two, as it was given. Never cut into parts. */
  fullName    : string | null
  nameComplete: boolean
  /** Contact information. Nobody has verified it. */
  phone       : string | null
  status      : CustomerStatus
  suspendedAt : string | null
  createdAt   : string
}

export interface CustomerList { customers: CustomerRow[]; total: number; page: number; pageSize: number; totalPages: number }

export interface CustomerSummary { active: number; suspended: number; nameIncomplete: number; joinedLast30Days: number }

/** `inReach`: whether the asking admin may open them, or was only told of them. */
export interface CustomerLookupResult { customers: (CustomerRow & { inReach: boolean })[] }

export interface RelatedCustomer { id: string; status: CustomerStatus; createdAt: string }

export interface CustomerDetail extends CustomerRow {
  emailVerified       : boolean
  updatedAt           : string
  deletedAt           : string | null
  /** Internal: the customer is never sent it. */
  suspensionReason    : string | null
  /** A new account with the same verified email starts suspended. */
  holdsBackNewAccounts: boolean
  /** The markets they chose or have an address in, and how many addresses they have
   *  saved: both only as far as this admin covers. Never what an address says. */
  markets             : { id: string; name: string }[]
  savedAddressCount   : number
  /** The suspended account this one was matched to by a verified email. */
  recreatedFrom       : RelatedCustomer | null
  recreatedAs         : RelatedCustomer[]
  capabilities        : { canSuspend: boolean; canReinstate: boolean }
}

export interface CustomerEvent {
  id       : string
  action   : string
  /** A null name: an admin no longer known. */
  actor    : { type: "ADMIN" | "CUSTOMER" | "SYSTEM"; name: string | null }
  /** Which details changed. What they said is not kept. */
  fields   : string[]
  reason   : string | null
  createdAt: string
}

export interface CustomerHistory { events: CustomerEvent[]; total: number; page: number; pageSize: number; totalPages: number }
