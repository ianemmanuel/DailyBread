import { ClientApiError } from "@/lib/api/client"

/** The refusals that mean "someone changed it since you opened it". */
const CONFLICTS = ["CATALOGUE_CHANGED", "OFFERING_CHANGED"]

export const errorCode = (err: unknown) => (err instanceof ClientApiError ? err.code : undefined)
export const isConflict = (err: unknown) => CONFLICTS.includes(errorCode(err) ?? "")

/** The backend's own words, with every field it named. */
export function errorText(err: unknown, fallback: string): string {
  if (!(err instanceof ClientApiError)) return fallback
  const fields = err.errors?.map((e) => e.message).filter(Boolean) ?? []
  return fields.length ? `${err.message} ${fields.join(" ")}` : err.message
}
