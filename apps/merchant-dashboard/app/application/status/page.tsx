import { redirect } from "next/navigation"
import { backendFetch, BackendApiError } from "@/lib/api/server"
import { ApplicationStatusCard } from "@/components/onboarding/status/ApplicationStatusCard"
import type { MerchantApplicationDetail, MerchantSessionData } from "@repo/types/merchant-app"

/*
 * An application that is waiting for us, or finished without a merchant.
 * Every other state goes back to "/", the one place that knows where each
 * lifecycle state routes.
 */
export default async function ApplicationStatusPage() {
  let session: MerchantSessionData
  try {
    session = await backendFetch<MerchantSessionData>("/merchant/v1/auth/session")
  } catch (err) {
    if (err instanceof BackendApiError) redirect("/")
    throw err
  }
  if (!["PENDING_REVIEW", "REJECTED", "WITHDRAWN"].includes(session.state)) redirect("/")

  const application = await backendFetch<MerchantApplicationDetail>("/merchant/v1/application")

  return (
    <div className="mx-auto flex max-w-lg items-center justify-center">
      <ApplicationStatusCard application={application} />
    </div>
  )
}
