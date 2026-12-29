import { CheckCircle2, XCircle } from "lucide-react"

interface Props {
  merchantTypeCount           : number
  documentTypeCount         : number
  outboundPaymentMethodCount: number
  /** Authorized, non-retired marketplace areas in this country (a city alone does not count). */
  authorizedAreaCount       : number
  readyToActivate           : boolean
  status                    : string
  countrySlug               : string
  /** Someone approved the allergens merchants here declare from. Customers are not let in without it. */
  allergensApproved         : boolean
  /** ISO 4217 code — always present (a required, non-nullable Country column, populated for every row by the geography seed). Shown for visibility parity with the other checklist items (CLAUDE.md), NOT as a gate — there's no state where it could ever be missing. */
  currency                  : string
  currencySymbol?           : string | null
}

/**
 * Pre-activation checklist — a country needs at least one merchant type, one
 * document type, one merchant payout method, and one authorized marketplace area before it can go
 * ACTIVE (see activateCountry in admin.country.service.ts). Shown even once
 * active, as a record of what unlocked activation. All four rows link to
 * real country sub-pages (Countries + Finance IA restructuring fixed the
 * merchant-types/document-types rows, which previously pointed at `#` anchor
 * placeholders). The last row counts authorized, non-retired marketplace areas,
 * the markets a country trades in. A city is only a locality and does not count
 * (Go ADR-0003 decision 11); a draft or retired area does not either.
 *
 * Currency is shown separately, below the four-item grid, not as a fifth
 * gated item — it's a required DB column populated at seed time for every
 * country, so it can never actually be "missing" the way the other four
 * can; this is purely visibility (CLAUDE.md's Finance-domain currency note).
 */
export function CountryLaunchChecklist({ merchantTypeCount, documentTypeCount, outboundPaymentMethodCount, authorizedAreaCount, readyToActivate, status, countrySlug, allergensApproved, currency, currencySymbol }: Props) {
  const rows = [
    { label: "Merchant types linked",    count: merchantTypeCount,            href: `/countries/${countrySlug}/merchant-categories` },
    { label: "Document types created", count: documentTypeCount,         href: `/countries/${countrySlug}/documents` },
    { label: "Merchant payout methods configured", count: outboundPaymentMethodCount, href: `/countries/${countrySlug}/payment-methods` },
    { label: "Authorized marketplace areas", count: authorizedAreaCount,   href: "/geography/markets" },
  ]

  return (
    <div className="admin-card space-y-3">
      <div>
        <h2 className="text-sm font-semibold text-foreground">Launch Checklist</h2>
        <p className="text-xs text-muted-foreground">
          {status === "ACTIVE"
            ? "What unlocked activation for this country."
            : readyToActivate
              ? "Requirements met — this country can now be activated."
              : "All four are required before this country can be activated."}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {rows.map((row) => {
          const done = row.count > 0
          return (
            <a
              key={row.label}
              href={row.href}
              className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-muted/20 px-3.5 py-3 transition-colors hover:bg-muted/30"
            >
              <div className="flex items-center gap-2.5">
                {done
                  ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
                  : <XCircle className="h-4 w-4 shrink-0 text-muted-foreground" />}
                <span className="text-sm text-foreground">{row.label}</span>
              </div>
              <span className="text-sm font-medium tabular-nums text-foreground">{row.count}</span>
            </a>
          )
        })}
      </div>

      <a
        href={`/food-tags/allergens?country=${countrySlug}`}
        className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-muted/20 px-3.5 py-3 transition-colors hover:bg-muted/30"
      >
        <div className="flex items-center gap-2.5">
          {allergensApproved
            ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
            : <XCircle className="h-4 w-4 shrink-0 text-muted-foreground" />}
          <span className="text-sm text-foreground">{allergensApproved ? "Allergen list approved" : "Allergen list not approved"}</span>
        </div>
        <span className="text-xs text-muted-foreground">Needed to open to customers</span>
      </a>

      <div className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-muted/20 px-3.5 py-3">
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
          <span className="text-sm text-foreground">Currency</span>
        </div>
        <span className="text-sm font-medium text-foreground">
          {currency}{currencySymbol ? ` (${currencySymbol})` : ""}
        </span>
      </div>
    </div>
  )
}
