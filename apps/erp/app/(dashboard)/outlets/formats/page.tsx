import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Store } from "lucide-react"
import { OperatingFormats } from "@/components/outlets/OperatingFormats"
import { EmptyState } from "@/components/shared/EmptyState"
import { FetchError } from "@/components/shared/FetchError"
import { adminFetch } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { AdminPermissions } from "@repo/types/admin-app"
import type { OperatingFormatList } from "@/types"

export const metadata: Metadata = { title: "Operating Formats" }

export default async function OperatingFormatsPage() {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.SETTINGS_OPERATING_FORMATS_READ)) redirect("/overview")

  // Every country the viewer covers, whatever its status: a country chooses its formats before it opens.
  const [data, countries] = await Promise.all([
    adminFetch<OperatingFormatList>("/admin/v1/merchants/operating-formats", { cache: "no-store" }).catch(() => null),
    adminFetch<{ countries: { id: string; name: string }[] }>("/admin/v1/countries?pageSize=200", { cache: "no-store" }).then((r) => r.countries).catch(() => null),
  ])

  return (
    <div className="page-content animate-slide-up">
      <div className="flex items-center gap-3">
        <div className="icon-badge icon-badge-primary h-10 w-10"><Store className="h-5 w-5" /></div>
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">Operating formats</h1>
          <p className="text-sm text-muted-foreground">How an outlet trades. Merchants choose from the formats their country offers.</p>
        </div>
      </div>
      {!data || !countries ? (
        <FetchError context="operating formats" message="Reload the page to try again." />
      ) : data.formats.length === 0 ? (
        <>
          <EmptyState icon={Store} title="No operating formats" description="Merchants can't apply for an outlet until a format exists and their country offers it." />
          <OperatingFormats data={data} countries={countries} />
        </>
      ) : (
        <OperatingFormats data={data} countries={countries.map(({ id, name }) => ({ id, name }))} />
      )}
    </div>
  )
}
