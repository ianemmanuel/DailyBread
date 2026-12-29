import { formatPrice, type MenuCurrency } from "@/lib/menu/money"
import type { MenuTaxContext } from "@/lib/queries/menu"

/*
 * What the typed price actually breaks down to.
 *
 * The merchant sees this before they save, because "1,300" means two different
 * things depending on whether the market quotes tax-inclusive prices, and they
 * cannot price a dish sensibly without knowing which. Same principle that will
 * govern the discount builder: show the number they end up with, never just
 * the one they typed.
 *
 * The arithmetic mirrors the Go backend's tax module (internal/rates), including deriving
 * the other side by subtraction so the parts always sum to the whole. It is a
 * preview: every saved price is broken down server-side, and that is what the
 * meal list and any future checkout read.
 */
export function PricePreview({
  priceMinor, currency, tax,
}: {
  priceMinor: number
  currency  : MenuCurrency
  /** Null when it could not be read. */
  tax       : MenuTaxContext | null
}) {
  /*
   * The market's standard rate, always.
   *
   * The merchant is never asked how their dish is taxed, and should not be: this
   * platform sells ready-cooked food only, so every dish takes the same
   * treatment, and a merchant self-classifying for tax is a compliance
   * question rather than a menu one. Uber Eats and DoorDash both classify
   * centrally and never put the choice on the merchant's item form.
   *
   * Null means the market has configured no rate at all, and then no tax line
   * is shown — saying nothing is honest, inventing a zero is not.
   */
  const standard = tax?.categories.find((c) => c.isStandard)
  const rateBps = standard?.rateBps ?? tax?.standardRateBps ?? null

  if (!tax || rateBps === null) {
    return (
      <div className="rounded-xl border border-border bg-muted/40 px-4 py-3">
        <p className="text-xs text-muted-foreground">Customers will see</p>
        <p className="mt-0.5 font-display text-xl font-semibold tabular-nums text-foreground">
          {formatPrice(priceMinor, currency)}
        </p>
        {!tax && <p className="mt-1 text-xs text-muted-foreground">The tax breakdown can&apos;t be shown right now.</p>}
      </div>
    )
  }

  const inclusive = tax.pricesIncludeTax
  const taxMinor = inclusive
    ? Math.round((priceMinor * rateBps) / (10_000 + rateBps))
    : Math.round((priceMinor * rateBps) / 10_000)
  const grossMinor = inclusive ? priceMinor : priceMinor + taxMinor
  const netMinor = inclusive ? priceMinor - taxMinor : priceMinor

  return (
    <div className="rounded-xl border border-border bg-muted/40 px-4 py-3">
      <p className="text-xs text-muted-foreground">Customers will see</p>
      <p className="mt-0.5 font-display text-xl font-semibold tabular-nums text-foreground">
        {formatPrice(grossMinor, currency)}
      </p>

      <dl className="mt-3 space-y-1 border-t border-border pt-3 text-xs">
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-muted-foreground">
            {tax.label} at {standard?.rateLabel ?? `${Number((rateBps / 100).toFixed(2))}%`}
          </dt>
          <dd className="tabular-nums text-foreground">{formatPrice(taxMinor, currency)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <dt className="text-muted-foreground">You earn, before commission</dt>
          <dd className="font-medium tabular-nums text-foreground">
            {formatPrice(netMinor, currency)}
          </dd>
        </div>
      </dl>

      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        {inclusive
          ? `Prices here include ${tax.label}, so it comes out of what you typed.`
          : `${tax.label} is added on top of your price at checkout.`}
      </p>
    </div>
  )
}
