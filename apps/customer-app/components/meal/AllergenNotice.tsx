import type { MenuAllergen } from "@repo/types/customer-app"

import { allergenNotice } from "@/lib/meal/allergens"

/** The allergens of a meal, as its merchant declared them and no further. */
export function AllergenNotice({ allergens, placeName }: { allergens: MenuAllergen[] | null; placeName: string }) {
  const notice = allergenNotice(allergens)
  return (
    <section aria-labelledby="meal-allergens" className="surface space-y-1.5 p-4 text-sm">
      <h2 id="meal-allergens" className="font-medium text-foreground">Allergens</h2>
      {notice.kind === "undeclared" && (
        <p className="text-muted-foreground">
          {placeName} hasn&apos;t said which allergens are in this meal. If you have an allergy, ask them before you eat it.
        </p>
      )}
      {notice.kind === "none" && (
        <p className="text-muted-foreground">
          {placeName} says this meal contains none of the allergens they list. Choices may add some.
        </p>
      )}
      {notice.kind === "listed" && (
        <dl className="space-y-1">
          {notice.contains.length > 0 && <Row term="Contains" names={notice.contains} />}
          {notice.mayContain.length > 0 && <Row term="May contain" names={notice.mayContain} />}
        </dl>
      )}
      {notice.kind !== "undeclared" && (
        <p className="text-xs text-muted-foreground">Declared by {placeName}. DailyBread doesn&apos;t test meals.</p>
      )}
    </section>
  )
}

function Row({ term, names }: { term: string; names: string[] }) {
  return (
    <div className="flex gap-1.5">
      <dt className="shrink-0 text-muted-foreground">{term}</dt>
      <dd className="min-w-0 break-words font-medium text-foreground">{names.join(", ")}</dd>
    </div>
  )
}
