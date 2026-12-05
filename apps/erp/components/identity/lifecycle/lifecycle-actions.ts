import { Ban, Mail, RefreshCw, UserCheck, UserX, type LucideIcon } from "lucide-react"

export type LifecycleAction = "invite" | "suspend" | "reinstate" | "reactivate" | "deactivate"

/**
 * Every action asks before it runs. Sending (or resending) an invitation asks
 * too, to state the MFA exception (ADR-0002 §2.5) until MFA is enforced.
 */
export type ConfirmedAction = LifecycleAction

interface ConfirmCopy {
  title       : (name: string) => string
  description : string
  confirmLabel: string
  pendingLabel: string
  /** The backend requires `reason` in the body for these. */
  reason?     : { label: string; placeholder: string }
  /** Show the description as a warning notice rather than plain text. */
  notice?     : boolean
}

export interface LifecycleActionSpec {
  label   : string
  icon    : LucideIcon
  variant : "outline" | "warning" | "success" | "destructive"
  success : string
  confirm?: ConfirmCopy
}

/** The solid, white-text Button variant for each tone — used where the action must stand out. */
export const SOLID_VARIANT = {
  outline    : "default",
  warning    : "solid-warning",
  success    : "solid-success",
  destructive: "solid-destructive",
} as const satisfies Record<LifecycleActionSpec["variant"], string>

/** Client-side floor for a reason; the backend only requires one to be present. */
export const MIN_REASON_LENGTH = 5

export const LIFECYCLE_ACTIONS: Record<LifecycleAction, LifecycleActionSpec> = {
  invite: {
    label  : "Send invitation",
    icon   : Mail,
    variant: "outline",
    success: "Invitation sent",
    //* ADR-0002 §2.5 launch checklist: removed by the PR that enables MFA in
    //* Clerk and sets IAM_ADMIN_REQUIRE_MFA=true (the dialog itself can stay).
    confirm: {
      title       : (name) => `Send an invitation to ${name}?`,
      description : "Multi-factor authentication is not yet required for ERP sign-in. Until it is turned on, this administrator will sign in with a password only. Inviting a second administrator before MFA is enforced is a known, accepted exception (ADR-0002 §2.5).",
      confirmLabel: "Send invitation",
      pendingLabel: "Sending…",
      notice      : true,
    },
  },
  suspend: {
    label  : "Suspend",
    icon   : Ban,
    variant: "warning",
    success: "Administrator suspended",
    confirm: {
      title       : (name) => `Suspend ${name}?`,
      description : "They lose access to the ERP immediately. Their permissions are kept but have no effect until they are reinstated.",
      confirmLabel: "Suspend",
      pendingLabel: "Suspending…",
      reason      : { label: "Reason", placeholder: "Why is this administrator being suspended?" },
    },
  },
  reinstate: {
    label  : "Reinstate",
    icon   : RefreshCw,
    variant: "success",
    success: "Administrator reinstated",
    confirm: {
      title       : (name) => `Reinstate ${name}?`,
      description : "They regain access straight away, with the permissions they held when suspended.",
      confirmLabel: "Reinstate",
      pendingLabel: "Reinstating…",
    },
  },
  reactivate: {
    label  : "Reactivate",
    icon   : UserCheck,
    variant: "success",
    success: "Account reactivated — send a new invitation",
    confirm: {
      title       : (name) => `Reactivate ${name}?`,
      description : "For someone returning to the company. The account goes back to pending with its role and scope but no permissions — nothing from before is restored. Send a new invitation next, then assign permissions.",
      confirmLabel: "Reactivate",
      pendingLabel: "Reactivating…",
    },
  },
  deactivate: {
    label  : "Deactivate",
    icon   : UserX,
    variant: "destructive",
    success: "Administrator deactivated",
    confirm: {
      title       : (name) => `Deactivate ${name}?`,
      description : "Use this when someone has left the company. Their sign-in is deleted and every permission is removed. The record and its history stay; the account can later be reactivated with no permissions.",
      confirmLabel: "Deactivate",
      pendingLabel: "Deactivating…",
      reason      : { label: "Reason", placeholder: "e.g. Left the company on 30 Sep 2026" },
    },
  },
}
