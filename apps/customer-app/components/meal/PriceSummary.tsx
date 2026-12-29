"use client"

import { useRouter } from "next/navigation"
import { CircleAlert, RotateCcw } from "lucide-react"
import type { CustomerCurrency, SelectionQuote } from "@repo/types/customer-app"

import type { MealQuote } from "@/components/meal/useMealQuote"
import { Button } from "@/components/ui/button"
import { formatMoneyCompact } from "@/lib/format/money"
import { formatWhen } from "@/lib/format/when"
import type { ChoicePreview } from "@/lib/meal/combo"
import { isNote, isStale } from "@/lib/meal/quote"
import { listJoin } from "@/lib/meal/summary"
import { cn } from "@/lib/utils"

/*
 * What the choices cost. The breakdown is the server's quote and nothing else;
 * until something is quoted, the meal's own price (formatted by the server) plus
 * what the choices add, called a preview. A changed price waits for the customer.
 */
export function PriceSummary({ quote, preview, fulfilAt, timeZone, listPriceLabel, currency, outletName, onReset }: {
  quote         : MealQuote
  preview       : ChoicePreview
  /** The time it is quoted for, when it cannot be had now. */
  fulfilAt      : string | null
  timeZone      : string
  listPriceLabel: string
  currency      : CustomerCurrency
  outletName    : string
  onReset       : () => void
}) {
  const router = useRouter()
  const money = (minor: number) => formatMoneyCompact(minor, currency)
  const complete = preview.missing.length === 0
  const shown = complete ? quote.agreed : null
  const priced = shown && shown.lines.length > 0 ? shown : null
  const problems = (complete ? (quote.changed ?? quote.agreed)?.problems : null) ?? []
  const blocking = problems.filter((p) => !isNote(p.code))
  const footnote = !priced
    ? blocking.length > 0 ? "It can't be ordered like this." : "A preview: offers, tax and delivery are worked out once your choices are complete."
    : quote.changed ? "The price you agreed to before it changed. Nothing is ordered or held for you."
    : blocking.length > 0 ? "What it costs, though it can't be ordered like this. Nothing is held for you."
    : "The price right now. Nothing is ordered or held for you."
  const again = () => { router.refresh(); quote.ask() }

  return (
    <aside aria-labelledby="meal-price-summary" className="surface space-y-4 p-4 sm:p-5 lg:sticky lg:top-24">
      <div>
        <h3 id="meal-price-summary" className="font-display text-lg font-semibold text-foreground">Price summary</h3>
        <p className="text-xs text-muted-foreground">
          At {outletName}{fulfilAt && `, for ${formatWhen(fulfilAt, timeZone)}`}
        </p>
      </div>

      {quote.changed && complete && (
        <ChangedPrice from={quote.agreed} to={quote.changed} listPriceLabel={listPriceLabel} money={money}
          onAccept={() => { quote.accept(); router.refresh() }} />
      )}

      <dl aria-live="polite" aria-busy={quote.loading} className={cn("space-y-2 text-sm", quote.loading && "opacity-70")}>
        {priced ? <Quoted quote={priced} deliverTo={quote.deliverTo} money={money} /> : (
          <>
            <Row term="Meal price" value={listPriceLabel} />
            {(preview.hasChoices || !complete) && <Row term="Your choices" value={preview.hasChoices ? signed(preview.addedMinor, money) : "None chosen"} />}
            {preview.hasChoices && preview.totalMinor !== null && (
              <Row term="Preview" value={money(preview.totalMinor)} strong />
            )}
          </>
        )}
      </dl>

      {!complete && (
        <Notice>Still to choose: {listJoin(preview.missing)}</Notice>
      )}

      {blocking.length > 0 && (
        <div className="space-y-2">
          <ul className="space-y-1.5">
            {blocking.map((p, i) => (
              <li key={i}><Notice>{p.message}{p.nextAt && ` Available from ${formatWhen(p.nextAt, timeZone)}.`}</Notice></li>
            ))}
          </ul>
          {blocking.some((p) => isStale(p.code)) && (
            <Button type="button" variant="outline" size="sm" onClick={again}>Show what&apos;s available</Button>
          )}
        </div>
      )}

      {complete && quote.error && (
        <div className="space-y-2">
          <Notice>{quote.error}</Notice>
          <Button type="button" variant="outline" size="sm" onClick={quote.ask}>Try again</Button>
        </div>
      )}

      <div className="space-y-1.5 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
        {problems.some((p) => p.code === "BELOW_MINIMUM_ORDER") && priced?.totals.minimumOrderMinor != null && (
          <p>{outletName} takes orders from {money(priced.totals.minimumOrderMinor)}.</p>
        )}
        <p>{footnote}</p>
      </div>

      {preview.hasChoices && (
        <button
          type="button"
          onClick={onReset}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md text-sm font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <RotateCcw aria-hidden className="size-3.5" />
          Clear choices
        </button>
      )}
    </aside>
  )
}

function Quoted({ quote, deliverTo, money }: { quote: SelectionQuote; deliverTo: string | null; money: (minor: number) => string }) {
  const { totals, delivery } = quote
  const line = quote.lines[0]!
  const reaches = delivery?.deliversHere ?? true
  return (
    <>
      <Row term="Meal price" value={money(line.listMinor)} />
      {line.parts.filter((p) => p.upchargeMinor !== 0).map((p) => (
        <Row key={p.slotId} term={p.name} value={signed(p.upchargeMinor, money)} />
      ))}
      {[...line.choices, ...line.parts.flatMap((p) => p.choices)].filter((c) => c.priceMinor !== 0).map((c, i) => (
        <Row key={`${c.choiceId}-${i}`} term={c.name} value={signed(c.priceMinor, money)} />
      ))}
      {totals.discountMinor > 0 && <Row term={line.offer?.label ?? "Offer"} value={`−${money(totals.discountMinor)}`} />}
      {totals.taxMinor !== null && !totals.taxInclusive && <Row term={totals.taxLabel ?? "Tax"} value={money(totals.taxMinor)} />}
      <Row term="Meal total" value={money(totals.foodMinor)} strong />
      {totals.taxMinor !== null && totals.taxInclusive && (
        <Row term={`Includes ${totals.taxLabel ?? "tax"}`} value={money(totals.taxMinor)} />
      )}
      {!reaches ? null : totals.deliveryFeeMinor === null
        ? <Row term="Delivery" value="Fee not set" />
        : <Row term={deliverTo && delivery ? `Delivery to ${deliverTo}` : "Delivery"} value={totals.deliveryFeeMinor === 0 ? "Free" : money(totals.deliveryFeeMinor)} />}
      {reaches && totals.deliveryFeeMinor !== null && <Row term="With delivery" value={money(totals.totalMinor)} strong />}
    </>
  )
}

function ChangedPrice({ from, to, listPriceLabel, money, onAccept }: {
  from          : SelectionQuote | null
  to            : SelectionQuote
  listPriceLabel: string
  money         : (minor: number) => string
  onAccept      : () => void
}) {
  /* What was on screen: the last quote, or the price the page opened with. The
   * whole price, or the food's when that is what moved. */
  const was = from ? money(from.totals.totalMinor) : listPriceLabel
  const now = money(from ? to.totals.totalMinor : to.lines[0]!.listMinor)
  return (
    <div role="alert" className="space-y-2.5 rounded-lg border border-warning/50 bg-warning/10 p-3 text-sm">
      <p className="font-medium text-foreground">
        {was === now ? "The price breakdown changed while you were looking." : `The price changed from ${was} to ${now} while you were looking.`}
      </p>
      <Button type="button" size="sm" onClick={onAccept}>Use the new price</Button>
    </div>
  )
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-1.5 text-sm font-medium text-foreground">
      <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
      <span className="min-w-0 break-words">{children}</span>
    </p>
  )
}

function Row({ term, value, strong = false }: { term: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4", strong && "border-t border-border pt-2")}>
      <dt className={cn("min-w-0 break-words", strong ? "font-medium text-foreground" : "text-muted-foreground")}>{term}</dt>
      <dd className={cn("price shrink-0 text-foreground", strong && "text-lg font-semibold")}>{value}</dd>
    </div>
  )
}

/** "+KSh 200" / "−KSh 50": a typographic minus, not a hyphen. */
function signed(minor: number, money: (minor: number) => string): string {
  return minor < 0 ? `−${money(-minor)}` : minor > 0 ? `+${money(minor)}` : money(0)
}
