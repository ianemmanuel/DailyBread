import { Tag } from "lucide-react"
import { EmptyState } from "@/components/shared/EmptyState"
import type { CountryMerchantTypeLink } from "@/types/merchant-type.types"

interface Props {
  merchantTypes: CountryMerchantTypeLink[]
}

const PREVIEW_LIMIT = 5

/**
 * Read-only, capped-at-5 preview — no assign/remove here, that workflow
 * moved to /countries/[slug]/merchant-categories (CountryMerchantCategoriesManager).
 * Section title + "View more" live in the caller's SectionViewMoreHeader.
 */
export function CountryMerchantCategoriesPreview({ merchantTypes }: Props) {
  if (merchantTypes.length === 0) {
    return (
      <EmptyState
        icon={Tag}
        title="No merchant categories linked yet"
        description="Merchants can't select this country during onboarding until at least one category is assigned."
      />
    )
  }

  return (
    <ul className="divide-y divide-border/60">
      {merchantTypes.slice(0, PREVIEW_LIMIT).map((link) => (
        <li key={link.id} className="flex items-center justify-between gap-3 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="icon-badge icon-badge-primary h-8 w-8 shrink-0">
              <Tag className="h-3.5 w-3.5" />
            </div>
            <p className="truncate text-sm font-medium text-foreground">{link.merchantType.name}</p>
          </div>
          <span className="shrink-0 text-xs text-muted-foreground">
            {(link.merchantAccountCount ?? 0).toLocaleString()} merchants
          </span>
        </li>
      ))}
    </ul>
  )
}
