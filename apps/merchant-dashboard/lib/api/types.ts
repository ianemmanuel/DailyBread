//* Response shapes that don't have a single existing @repo/types entry
//* because they're a composite of several — mirrors exactly what
//* previewApplication() returns in merchant.application.service.ts.
import type { MerchantApplicationDetail, DocumentRequirement, DocumentProgress } from "@repo/types/merchant-app"

export interface ApplicationPreview {
  application: MerchantApplicationDetail
  requirements: DocumentRequirement[]
  progress: DocumentProgress
  missingRequired: string[]
  missingFields: string[]
  canSubmit: boolean
}
