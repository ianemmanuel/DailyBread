import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { DiscountForm } from "@/components/discounts/DiscountForm"
import { requireSetupAccess, requirePermission } from "@/lib/merchant/guards"
import { getDiscount } from "@/lib/merchant/discounts"

export const metadata = { title: "Edit offer" }

export default async function EditOfferFormPage({
  params,
}: {
  params: Promise<{ discountId: string }>
}) {
  await requireSetupAccess()
  await requirePermission("discounts.manage")
  const { discountId } = await params
  const discount = await getDiscount(discountId)
  if (!discount) notFound()

  return (
    <div className="space-y-6">
      <Link
        href={`/offers/${discountId}`}
        className="inline-flex items-center gap-1.5 text-sm text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
      >
        <ArrowLeft className="size-4" />
        Back to this offer
      </Link>
      <PageHeader title={discount.name} description="Changes take effect straight away." />
      <DiscountForm discount={discount} />
    </div>
  )
}
