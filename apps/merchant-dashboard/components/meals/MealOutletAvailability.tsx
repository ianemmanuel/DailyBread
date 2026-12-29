import { AlertTriangle, Store } from "lucide-react"
import { FormSection } from "@/components/dashboard/form"
import type { MenuItem, MenuOutletOption } from "@/lib/queries/menu"
import { CustomerStateNote } from "./CustomerStateNote"
import { SoldOutControl } from "./SoldOutControl"

/*
 * Sold out at one location, still selling at the others. The item carries only
 * the outlets this member covers, and the backend checks it on every tap.
 *
 * Customers still SEE a sold-out item, greyed out, so a regular does not think
 * the kitchen stopped making it.
 */
export function MealOutletAvailability({ item, outlets }: { item: MenuItem; outlets: MenuOutletOption[] }) {
  if (item.offerings.length === 0) return null
  return (
    <FormSection
      icon={Store}
      title="What customers see now"
      description={item.status === "ACTIVE"
        ? "Mark it sold out at one location without touching the others. Customers still see it there, greyed out."
        : "This item isn't on the menu, so it isn't selling anywhere. These settings apply once it is."}
    >
      <ul className="divide-y divide-border">
        {item.offerings.map((o) => {
          const timezone = outlets.find((x) => x.id === o.outletId)?.timezone ?? null
          return (
          <li key={o.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
            <span className="min-w-0 pt-1">
              <span className="block truncate text-sm text-foreground">{o.outletName}</span>
              <CustomerStateNote offering={o} timezone={timezone} />
              <MissingNote missing={o.missing} />
            </span>
            <SoldOutControl
              outlet={{ id: o.outletId, timezone }}
              what="offerings" id={o.id} name={`${item.name} at ${o.outletName}`} isAvailable={o.isAvailable} soldOutUntil={o.soldOutUntil}
            />
          </li>
          )
        })}
      </ul>
    </FormSection>
  )
}

/** Why an item nobody marked sold out can't be ordered at an outlet. */
export function MissingNote({ missing }: { missing: string[] }) {
  if (missing.length === 0) return null
  return (
    <span className="mt-0.5 flex items-start gap-1 text-xs text-warning">
      <AlertTriangle className="mt-px size-3 shrink-0" />
      Can&apos;t be ordered here: too little left to choose for {missing.join(", ")}.
    </span>
  )
}
