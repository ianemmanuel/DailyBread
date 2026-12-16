import Link from "next/link"
import { Check, Minus, MapPin } from "lucide-react"
import type { GeographyCheckResult, OutletGeography } from "@repo/types/admin-app"
import { CheckResultPanel } from "@/components/geography/check/CheckResultPanel"

/**
 * Where the outlet is, and what Geography permits there (geography slice 9).
 *
 * Both answers are the Go backend's, never re-derived here:
 *  - `geography` (inside the go-live status) is what every outlet reader sees:
 *    the area and zone by public name and the capabilities at the point.
 *  - `check` is the admin location check (GET /api/admin/v1/geography/check)
 *    at the outlet's coordinates, for admins holding settings:geography:read
 *    — the full placement, country and restriction picture, scoped as that
 *    route scopes it (CITY admins get none until geography slice 13).
 */

interface Props {
  outlet: {
    addressLine1: string
    latitude    : number
    longitude   : number
    city        : { id: string; name: string } | null
  }
  geography: OutletGeography | null
  /** null when the admin cannot run the check (permission, or the route refused). */
  check: GeographyCheckResult | null
  /** Why `check` is null, when the admin holds the permission. */
  checkUnavailable?: string
  canCheck: boolean
}

const CAPABILITY_ROWS = [
  { key: "ordering"         as const, label: "Customers can order from here" },
  { key: "platformDelivery" as const, label: "Platform delivery" },
  { key: "merchantDelivery" as const, label: "Merchant self-delivery" },
  { key: "pickup"           as const, label: "Pickup" },
  { key: "mealPlans"        as const, label: "Meal plan subscriptions" },
]

export function OutletLocationCard({ outlet, geography, check, checkUnavailable, canCheck }: Props) {
  const fields: [string, string][] = [
    ["Address", outlet.addressLine1],
    ["City", outlet.city?.name ?? "—"],
    ["Coordinates", `${outlet.latitude.toFixed(5)}, ${outlet.longitude.toFixed(5)}`],
    ["Marketplace area", geography?.area?.publicName ?? (geography?.available ? "None — outside every area" : "—")],
    ["Zone", geography?.zone?.publicName ?? "—"],
  ]
  const checkHref = `/geography/check?latitude=${outlet.latitude}&longitude=${outlet.longitude}`

  return (
    <div className="admin-card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">Location</h2>
        {canCheck && (
          <Link href={checkHref} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
            <MapPin className="h-3 w-3" /> Open on the map
          </Link>
        )}
      </div>

      <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
        {fields.map(([label, value]) => (
          <div key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 font-medium text-foreground">{value}</dd>
          </div>
        ))}
      </dl>

      {geography && !geography.available ? (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs">
          The location could not be checked just now; the outlet is treated as not live until it can be.
        </p>
      ) : geography && (
        <ul className="grid gap-1 border-t border-border pt-3 sm:grid-cols-2">
          {CAPABILITY_ROWS.map(({ key, label }) => (
            <li key={key} className="flex items-center gap-1.5 text-xs">
              {geography.capabilities[key]
                ? <Check className="h-3 w-3 text-success" />
                : <Minus className="h-3 w-3 text-muted-foreground" />}
              <span className={geography.capabilities[key] ? "text-foreground" : "text-muted-foreground"}>{label}</span>
            </li>
          ))}
        </ul>
      )}

      {check && <CheckResultPanel result={check} />}
      {canCheck && !check && checkUnavailable && (
        <p className="text-xs text-muted-foreground">{checkUnavailable}</p>
      )}
    </div>
  )
}
