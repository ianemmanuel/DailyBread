// Browser calls to the ERP's marketplace-area proxies. Every refusal carries
// the backend's code and readable message (e.g. AREA_OVERLAP), shown as-is.

export class AreaApiError extends Error {
  constructor(readonly status: number, readonly code: string | undefined, message: string) {
    super(message)
  }
}

export function areaRequest<T>(path: string, init: { method: string; body?: unknown }): Promise<T> {
  return geographyRequest<T>(`/api/geography/marketplace-areas${path}`, init)
}

/** The same for the operational zone proxies (slice 6). */
export function zoneRequest<T>(path: string, init: { method: string; body?: unknown }): Promise<T> {
  return geographyRequest<T>(`/api/geography/operational-zones${path}`, init)
}

/** The same for the geographic restriction proxies (slice 7). */
export function restrictionRequest<T>(path: string, init: { method: string; body?: unknown }): Promise<T> {
  return geographyRequest<T>(`/api/geography/restrictions${path}`, init)
}

async function geographyRequest<T>(url: string, init: { method: string; body?: unknown }): Promise<T> {
  const res = await fetch(url, {
    method : init.method,
    headers: { "Content-Type": "application/json" },
    body   : init.body === undefined ? undefined : JSON.stringify(init.body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const fields = Array.isArray(data?.errors) ? data.errors.map((e: { message: string }) => e.message).join("; ") : ""
    throw new AreaApiError(res.status, data?.code, fields || data?.message || `Request failed (${res.status})`)
  }
  return (data?.data ?? data) as T
}
