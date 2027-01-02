/* The Go backend's customers (its docs/customer/customer.md). What an admin may see is
 * decided there: a row that arrives is one they may see. */

export type CustomerStatus = "ACTIVE" | "SUSPENDED" | "DELETED"

export interface CustomerRow {
  id          : string
  /** Null on a deleted account, as are the names and the phone: they were erased. */
  email       : string | null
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

export interface CustomerSummary { active: number; suspended: number; nameIncomplete: number; joinedLast30Days: number
  /** Closed accounts whose sign-in is not deleted at Clerk: still retried, and given up
   *  on. Only a global admin's. */
  signInRemovalsPending?: number
  signInRemovalsFailed? : number
}

/** `inReach`: whether the asking admin may open them, or was only told of them. */
export interface CustomerLookupResult { customers: (CustomerRow & { inReach: boolean })[] }

export interface RelatedCustomer { id: string; status: CustomerStatus; createdAt: string }

/** Who had an account closed: themselves, support, or nobody: their sign-in was deleted
 *  at Clerk, or was found gone when someone else signed up with the email. */
export type ClosureCause = "CUSTOMER" | "SUPPORT" | "CLERK" | "EMAIL_RELEASED"

export interface CustomerClosure {
  /** Null: closed before this was recorded. */
  cause   : ClosureCause | null
  /** The admin and what they gave as the reason, when it was SUPPORT. */
  closedBy: string | null
  reason  : string | null
  /** Their sign-in at Clerk: gone, being retried, in need of somebody, or not recorded. */
  signIn  : "REMOVED" | "PENDING" | "FAILED" | "UNKNOWN"
}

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
  /** Null on an account that is open. */
  closure             : CustomerClosure | null
  capabilities        : { canSuspend: boolean; canReinstate: boolean; canClose: boolean }
}

export interface CustomerEvent {
  id       : string
  action   : string
  /** A null name: an admin no longer known. */
  actor    : { type: "ADMIN" | "CUSTOMER" | "SYSTEM"; name: string | null }
  /** Which details changed. What they said is not kept. */
  fields   : string[]
  reason   : string | null
  /** Why an account was closed; null on any other event. */
  cause    : ClosureCause | null
  createdAt: string
}

export interface CustomerHistory { events: CustomerEvent[]; total: number; page: number; pageSize: number; totalPages: number }
