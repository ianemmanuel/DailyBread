import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { adminFetch, ApiCallError } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { AdminPermissions } from "@repo/types/admin-app"
import type { OutletsOutsideResult } from "@repo/types/admin-app"

export const metadata: Metadata = { title: "Outlets outside" }
export const dynamic = "force-dynamic"

/*
 * Outlets left outside every authorized marketplace area (geography slice 9,
 * decision 7). Derived by the Go backend from the outlets' points at the
 * moment of asking — never stored — and narrowed to the admin's scope
 * (GLOBAL: all; COUNTRY: its own; CITY: none until slice 13). Such an outlet
 * has no capability anywhere; what to do about it (move it, widen an area,
 * close it) is a Merchant Management decision, taken from the outlet's page.
 */
export default async function OutletsOutsidePage() {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.SETTINGS_GEOGRAPHY_READ)) redirect("/overview")

  let result: OutletsOutsideResult | null = null
  let failure: string | null = null
  try {
    result = await adminFetch<OutletsOutsideResult>("/admin/v1/geography/outlets-outside", { cache: "no-store" })
  } catch (err) {
    failure = err instanceof ApiCallError && err.status === 404
      ? "This list is not available for your account's scope."
      : "The list could not be loaded. Try again in a moment."
  }
  const canOpenOutlets = session.permissions.includes(AdminPermissions.MERCHANTS_OUTLETS_READ)

  return (
    <div className="page-content animate-slide-up">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Outlets outside every area</h1>
        <p className="text-sm text-muted-foreground">
          Outlets whose location no authorized marketplace area covers, so nothing is allowed at them. An outlet lands here
          when an area&apos;s boundary shrinks or an area is retired.
        </p>
      </div>

      {failure && (
        <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm">{failure}</p>
      )}

      {result && result.outlets.length === 0 && (
        <p className="rounded-lg border border-dashed p-6 text-sm text-muted-foreground">
          Every outlet you can see is inside an authorized area.
        </p>
      )}

      {result && result.outlets.length > 0 && (
        <div className="admin-card overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr className="border-b border-border">
                <th className="px-4 py-2 font-medium">Outlet</th>
                <th className="px-4 py-2 font-medium">Merchant</th>
                <th className="px-4 py-2 font-medium">Coordinates</th>
                <th className="px-4 py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {result.outlets.map((o) => (
                <tr key={o.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-2 font-medium">
                    {canOpenOutlets ? <Link href={`/outlets/${o.id}`} className="hover:underline">{o.name}</Link> : o.name}
                  </td>
                  <td className="px-4 py-2">{o.merchantName}</td>
                  <td className="px-4 py-2 tabular-nums">{o.latitude.toFixed(5)}, {o.longitude.toFixed(5)}</td>
                  <td className="px-4 py-2 text-right">
                    <Link
                      href={`/geography/check?latitude=${o.latitude}&longitude=${o.longitude}`}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Check location
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
