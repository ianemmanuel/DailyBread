// Browser calls to the ERP's marketplace-area proxies. Every refusal carries
// the backend's code and readable message (e.g. AREA_OVERLAP), shown as-is.

export class AreaApiError extends Error {
  constructor(readonly status: number, readonly code: string | undefined, message: string) {
    super(message)
  }
}

export async function areaRequest<T>(path: string, init: { method: string; body?: unknown }): Promise<T> {
  const res = await fetch(`/api/geography/marketplace-areas${path}`, {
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
