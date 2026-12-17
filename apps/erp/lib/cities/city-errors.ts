/**
 * What an admin should read when a City write fails. The Go backend answers 409
 * CONCURRENT_MODIFICATION when the city changed since the page loaded (every write
 * carries `expectedUpdatedAt`), and 409 DUPLICATE_CITY for a name already used in
 * the country (compared ignoring case).
 */
export interface CityErrorBody { message?: string; code?: string; errors?: { field?: string; message?: string }[] }

export function isStaleWrite(body: CityErrorBody | null | undefined): boolean {
  return body?.code === "CONCURRENT_MODIFICATION"
}

export function cityErrorMessage(body: CityErrorBody | null | undefined, fallback: string): string {
  if (isStaleWrite(body)) return "This city was changed by someone else just now. The latest version has been loaded; review it and try again."
  const field = body?.errors?.find((e) => e.message)?.message
  return field ?? body?.message ?? fallback
}
