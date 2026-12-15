import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { BackButton } from "@/components/shared/BackButton"
import { ApiCallError } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { getRestriction, getRestrictionHistory } from "@/lib/geography/restrictions"
import { AdminPermissions } from "@repo/types/admin-app"
import type { GeographicRestriction } from "@repo/types/admin-app"
import { RestrictionDetail } from "@/components/geography/restrictions/RestrictionDetail"

export const metadata: Metadata = { title: "Geographic restriction" }
export const dynamic = "force-dynamic"

interface Props { params: Promise<{ id: string }> }

export default async function RestrictionPage({ params }: Props) {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.SETTINGS_RESTRICTIONS_READ)) redirect("/overview")
  const { id } = await params
  let restriction: GeographicRestriction
  try {
    restriction = await getRestriction(id)
  } catch (err) {
    if (err instanceof ApiCallError && err.status === 404) notFound()
    throw err
  }
  const history = await getRestrictionHistory(id).catch(() => null)

  return (
    <div className="page-content animate-slide-up">
      <BackButton href="/geography/restrictions">Back to restrictions</BackButton>
      {/* Keyed on the version: a write remounts the editors on the server's row. */}
      <RestrictionDetail key={restriction.updatedAt} restriction={restriction} history={history} />
    </div>
  )
}
