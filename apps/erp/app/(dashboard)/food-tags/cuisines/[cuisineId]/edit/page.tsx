import { BackButton } from "@/components/shared/BackButton"
import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { CuisineFieldsForm } from "@/components/food-tags/CuisineFieldsForm"
import { CuisineImageForm } from "@/components/food-tags/CuisineImageForm"
import { adminFetch, ApiCallError } from "@/lib/api"
import type { CuisineDetail } from "@/types/food-tag.types"

export const metadata: Metadata = { title: "Edit cuisine" }

/*
 * The edit form, on its own route.
 *
 * An ordinary visit loads only the read-only details page; the uploader, the
 * file picker and the client JS they need live here and are paid for only by
 * someone actually editing. Same split as /marketing/[promotionId]/edit.
 *
 * Whether this admin may WRITE is the backend's decision — catalogue content
 * needs GLOBAL scope. A country-scoped admin can open this page and is refused
 * on save with a 403 that says why. That is deliberate: re-deriving an
 * authorization rule in the browser gives you two implementations of one rule,
 * and they always drift.
 */

export default async function EditCuisinePage({
  params,
}: {
  params: Promise<{ cuisineId: string }>
}) {
  const { cuisineId } = await params

  let cuisine: CuisineDetail
  try {
    cuisine = await adminFetch<CuisineDetail>(
      `/admin/v1/catalogue/cuisines/${encodeURIComponent(cuisineId)}`,
      { cache: "no-store" },
    )
  } catch (err) {
    if (err instanceof ApiCallError && err.status === 404) notFound()
    throw err
  }

  return (
    <div className="space-y-5">
      <BackButton href={`/food-tags/cuisines/${cuisine.id}`}>Back to {cuisine.name}</BackButton>

      <div>
        <h1 className="text-lg font-semibold">Edit cuisine</h1>
        <p className="text-sm text-muted-foreground">{cuisine.name}</p>
      </div>

      <section className="admin-card space-y-4">
        <h2 className="text-sm font-semibold">Details</h2>
        <CuisineFieldsForm cuisine={cuisine} />
      </section>

      <section className="admin-card space-y-4">
        <h2 className="text-sm font-semibold">Picture</h2>
        {/* Saves on its own, separately from the fields above: an upload that
            only landed when some other form was submitted would be lost by a
            navigation, and there is nothing here that has to change together. */}
        <CuisineImageForm
          id={cuisine.id}
          version={cuisine.updatedAt}
          currentUrl={cuisine.image?.url ?? null}
          currentAlt={cuisine.image?.alt ?? null}
        />
      </section>
    </div>
  )
}
