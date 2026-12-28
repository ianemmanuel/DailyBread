import Link from "next/link"
import { formatMenuPrice, type ComboSlot, type MenuCurrency } from "@/types"
import { MENU_STATUS } from "./catalogue-words"

/** What a combo is made of. Read only: each item in it is reviewed as itself. */
export function ComboSlots({ slots, currency }: { slots: ComboSlot[]; currency: MenuCurrency }) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">What the combo is made of</h2>
        <span className="text-xs text-muted-foreground">One is picked for each part. Prices are added to the combo&apos;s.</span>
      </div>
      {slots.length === 0 && <p className="text-sm text-muted-foreground">No parts yet.</p>}
      {slots.map((s) => (
        <div key={s.id} className="space-y-2 rounded-xl border border-border/70 px-4 py-3">
          <p className="text-sm font-medium text-foreground">
            {s.name} <span className="text-xs font-normal text-muted-foreground">{s.required ? "must be picked" : "optional"}</span>
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {s.items.map((i) => (
              <li key={i.itemId} className="rounded-full border border-border/70 px-2 py-0.5 text-xs text-foreground">
                <Link href={`/meals/dishes/${i.itemId}`} className="hover:underline">{i.name}</Link>
                {i.upchargeMinor > 0 && <span className="ml-1 tabular-nums text-muted-foreground">+{formatMenuPrice(i.upchargeMinor, currency)}</span>}
                {i.status !== "ACTIVE" && <span className="ml-1 text-muted-foreground">({MENU_STATUS[i.status].label.toLowerCase()})</span>}
              </li>
            ))}
          </ul>
          {s.items.length === 0 && <p className="text-xs text-muted-foreground">Nothing to pick from.</p>}
        </div>
      ))}
    </div>
  )
}
