"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Store } from "lucide-react"
import { FormSection } from "@/components/dashboard/form"
import { errorText } from "@/lib/menu/errors"
import { useSetOfferingAvailability, type MenuItem, type MenuOffering } from "@/lib/queries/menu"
import { AvailabilityToggle } from "./Segments"

/*
 * Sold out at one location, still selling at the others.
 *
 * A service action, not a menu edit: whoever works at an outlet does this
 * mid-shift, so it saves on its own, one tap per location. The item carries
 * only the outlets this member covers, and the backend checks it on every tap.
 *
 * Customers still SEE a sold-out item, greyed out, so a regular does not think
 * the kitchen stopped making it.
 */
export function MealOutletAvailability({ item }: { item: MenuItem }) {
  const router = useRouter()
  const setAvailability = useSetOfferingAvailability()

  // Optimistic, per location: the tap shows at once and reverts if it fails.
  const [tapped, setTapped] = React.useState<Record<string, boolean>>({})
  const [pending, setPending] = React.useState<string | null>(null)

  if (item.offerings.length === 0) return null

  async function change({ id, outletId, outletName }: MenuOffering, isAvailable: boolean) {
    setTapped((s) => ({ ...s, [id]: isAvailable }))
    setPending(id)
    try {
      await setAvailability.mutateAsync({ outletId, offeringId: id, isAvailable })
      toast.success(isAvailable ? `Selling again at ${outletName}` : `Marked sold out at ${outletName}`)
      router.refresh()
    } catch (err) {
      setTapped((s) => ({ ...s, [id]: !isAvailable }))
      toast.error(errorText(err, "Couldn't change availability"))
    } finally {
      setPending(null)
    }
  }

  return (
    <FormSection
      icon={Store}
      title="Availability today"
      description={item.status === "ACTIVE"
        ? "Mark it sold out at one location without touching the others. Customers still see it there, greyed out."
        : "This item isn't on the menu, so it isn't selling anywhere. These settings apply once it is."}
    >
      <ul className="divide-y divide-border">
        {item.offerings.map((offering) => (
          <li key={offering.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
            <span className="min-w-0 truncate text-sm text-foreground">{offering.outletName}</span>
            <AvailabilityToggle
              name={offering.outletName}
              isAvailable={tapped[offering.id] ?? offering.isAvailable}
              disabled={pending === offering.id}
              onChange={(next) => change(offering, next)}
            />
          </li>
        ))}
      </ul>
    </FormSection>
  )
}
