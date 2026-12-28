import { ClientApiError } from "@/lib/api/client"

/** The refusals that mean "someone changed it since you opened it". */
const CONFLICTS = ["CATALOGUE_CHANGED", "OFFERING_CHANGED", "ARRANGEMENT_CHANGED"]

export const errorCode = (err: unknown) => (err instanceof ClientApiError ? err.code : undefined)
/** A scheduled change of the same value was set since the page was opened: it must be shown before a save by hand. */
export const isUnseenChange = (err: unknown) => errorCode(err) === "PENDING_CHANGE"
export const isConflict = (err: unknown) => CONFLICTS.includes(errorCode(err) ?? "")

/** The backend's own words, with every field it named. */
export function errorText(err: unknown, fallback: string): string {
  if (!(err instanceof ClientApiError)) return fallback
  const fields = err.errors?.map((e) => e.message).filter(Boolean) ?? []
  return fields.length ? `${err.message} ${fields.join(" ")}` : err.message
}
