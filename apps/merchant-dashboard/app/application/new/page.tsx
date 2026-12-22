import { redirect } from "next/navigation"
import { backendFetch, BackendApiError } from "@/lib/api/server"
import { GetStartedForm } from "@/components/onboarding/get-started/GetStartedForm"
import type { MerchantApplicationDetail } from "@repo/types/merchant-app"

/** A new application after one that was withdrawn or not approved. */
export default async function NewApplicationPage() {
  let application: MerchantApplicationDetail
  try {
    application = await backendFetch<MerchantApplicationDetail>("/merchant/v1/application")
  } catch (err) {
    if (err instanceof BackendApiError) redirect("/")
    throw err
  }
  if (!application.canStartNew) redirect("/")

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-8 text-center">
        <h1 className="font-display text-2xl font-semibold text-foreground sm:text-3xl">Start a new application</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Confirm where you operate and what kind of business you run. Your previous application stays on record.
        </p>
      </div>
      <GetStartedForm />
    </div>
  )
}
