/** A browser call to one of the ERP's own /api routes: the server's words on a refusal, never a throw. */
export type Sent<T> = { ok: true; data: T; message: string } | { ok: false; message: string; code?: string }

export async function send<T = unknown>(url: string, method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" = "GET", body?: unknown): Promise<Sent<T>> {
  try {
    const res = await fetch(url, {
      method,
      ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      const field = json.errors?.[0] as { field?: string; message?: string } | undefined
      return { ok: false, code: json.code, message: field?.message ? `${field.field ? `${field.field}: ` : ""}${field.message}` : json.message ?? "Something went wrong." }
    }
    return { ok: true, data: json.data as T, message: json.message ?? "" }
  } catch {
    return { ok: false, message: "Network error. Please try again." }
  }
}
