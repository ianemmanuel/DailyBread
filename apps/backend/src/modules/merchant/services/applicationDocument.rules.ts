import { ApiError } from "@/errors/ApiError"

/*
 * What an upload may do to an application's documents (pure). The application
 * itself, its submission and its review are the Go backend's (merchant PLAN
 * Part 2); it freezes each submission with the storage keys it was sent with.
 * So once an application has been submitted, a document is never overwritten
 * and its file never deleted: a replacement is a new version.
 */
const EDITABLE = ["DRAFT", "NEEDS_REVISION"]

export function assertApplicationEditable(status: string): void {
  if (!EDITABLE.includes(status)) {
    throw new ApiError(403, "This application cannot be edited at its current stage", "APPLICATION_NOT_EDITABLE")
  }
}

/** A type that tracks expiry takes no document without a readable expiry date. */
export function assertExpiryGiven(type: { requiresExpiry: boolean }, expiryDate: string | Date | null | undefined): void {
  if (type.requiresExpiry && (!expiryDate || Number.isNaN(new Date(expiryDate).getTime()))) {
    throw new ApiError(400, "This document requires an expiry date", "EXPIRY_REQUIRED")
  }
}

export type ReplacePlan =
  | { kind: "CREATE" }
  /** Never submitted: the row is updated in place and the old file deleted. */
  | { kind: "OVERWRITE"; id: string; discardKey: string }
  /** Submitted before: the old version is kept, superseded. */
  | { kind: "SUPERSEDE"; id: string; version: number }

export function replacePlan(everSubmitted: boolean, current: { id: string; storageKey: string; version: number } | null): ReplacePlan {
  if (!current) return { kind: "CREATE" }
  if (everSubmitted) return { kind: "SUPERSEDE", id: current.id, version: current.version + 1 }
  return { kind: "OVERWRITE", id: current.id, discardKey: current.storageKey }
}
