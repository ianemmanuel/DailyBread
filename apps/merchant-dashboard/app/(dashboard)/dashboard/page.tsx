import { UtensilsCrossed } from "lucide-react"
import { PageHeader } from '@/components/dashboard/layout/PageHeader'
import { PageGrid } from '@/components/dashboard/layout/DashboardShell'
import { Card, CardContent } from "@/components/ui/card"
import { requireOperationalAccess } from "@/lib/merchant/guards"

/*
 * The operational dashboard for a selling-ready merchant. Reserved for future
 * business/operational functionality (orders, meals, meal plans, performance)
 * — deliberately still a placeholder, with no manufactured metrics. Setup /
 * readiness lives at /setup now, not here. Access is guarded by the
 * (operational) layout; the direct call here keeps this page honest if it's
 * ever moved out of that group.
 */
export default async function DashboardPage() {
  const session = await requireOperationalAccess()
  const businessName = session.merchantAccount?.legalBusinessName ?? "your business"

  return (
    <PageGrid>
      <PageHeader
        title={`Welcome back, ${businessName}`}
        description="Your dashboard is being built out — meal management, orders, and analytics are coming soon."
      />

      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
          <div className="flex size-14 items-center justify-center rounded-full bg-primary-subtle">
            <UtensilsCrossed className="size-7 text-primary-subtle-fg" />
          </div>
          <h2 className="font-display text-lg font-semibold text-foreground">More is on the way</h2>
          <p className="max-w-sm text-sm text-muted-foreground">
            Meal management, orders, and performance tools will appear here as they roll out.
          </p>
        </CardContent>
      </Card>
    </PageGrid>
  )
}
