import type { ClosureCause, CustomerClosure, CustomerEvent, CustomerRow, CustomerStatus } from "@/types"

export const CUSTOMER_STATUS: Record<CustomerStatus, { label: string; badge: string; dot: string }> = {
  ACTIVE   : { label: "Active",    badge: "badge-success", dot: "bg-success" },
  SUSPENDED: { label: "Suspended", badge: "badge-warning", dot: "bg-warning" },
  DELETED  : { label: "Deleted",   badge: "badge-neutral", dot: "bg-muted-foreground" },
}

/** The name to show: their own two, else the old single one as given, else none. */
export function customerName(c: Pick<CustomerRow, "firstName" | "lastName" | "fullName">): string | null {
  return [c.firstName, c.lastName].filter(Boolean).join(" ") || c.fullName || null
}

/** What to call them: a deleted account has nothing left that says who it was. */
export function customerTitle(c: Pick<CustomerRow, "firstName" | "lastName" | "fullName" | "status">): string {
  return customerName(c) ?? (c.status === "DELETED" ? "Deleted customer" : "No name given")
}

const CAUSE: Record<ClosureCause, string> = {
  CUSTOMER      : "by the customer",
  SUPPORT       : "by support",
  CLERK         : "because their sign-in was deleted",
  EMAIL_RELEASED: "because their sign-in was gone when someone signed up with the same email",
}

/** "Closed by the customer", or only "Closed" when nobody recorded why. */
export function closedHow(cause: ClosureCause | null): string {
  return cause ? `Closed ${CAUSE[cause] ?? cause}` : "Closed"
}

export const SIGN_IN_REMOVAL: Record<CustomerClosure["signIn"], string> = {
  REMOVED: "Deleted at Clerk.",
  PENDING: "Not deleted at Clerk yet. It is retried automatically until it is, and the account cannot be used meanwhile.",
  FAILED : "Could not be deleted at Clerk and is no longer retried. Tell an engineer; the account cannot be used meanwhile.",
  UNKNOWN: "Not recorded: the account was closed before this was kept.",
}

const FIELDS: Record<string, string> = { firstName: "first name", lastName: "last name", phone: "phone" }

/** What a history row says happened. An action this list does not know is shown as it is. */
export function eventTitle(e: Pick<CustomerEvent, "action" | "fields" | "cause">): string {
  switch (e.action) {
    case "customer_account.suspended"          : return "Suspended"
    case "customer_account.reinstated"         : return "Reinstated"
    case "customer_account.suspended_on_return": return "Suspended: same verified email as a suspended account"
    case "customer_account.restriction_lifted" : return "Email restriction lifted"
    case "customer_account.names_imported"     : return "Names filled in from sign-in records"
    case "customer_account.looked_up"          : return "Looked up by exact email or phone"
    case "customer_account.closed"             : return closedHow(e.cause)
    case "customer_account.profile_updated"    : return `Changed their ${e.fields.map((f) => FIELDS[f] ?? f).join(", ") || "details"}`
    default                                    : return e.action
  }
}

export function eventActor(a: CustomerEvent["actor"]): string {
  if (a.type === "CUSTOMER") return "The customer"
  if (a.type === "SYSTEM") return "Automatic"
  return a.name ?? "A former admin"
}

/** An email or a phone number, whichever was typed. */
export function lookupBody(typed: string): { email: string } | { phone: string } {
  const v = typed.trim()
  return v.includes("@") ? { email: v } : { phone: v }
}
