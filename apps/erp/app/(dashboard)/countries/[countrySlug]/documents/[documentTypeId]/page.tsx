import { BackButton } from "@/components/shared/BackButton"
import type { ReactNode } from "react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { FileText } from "lucide-react"
import { adminFetch, ApiCallError } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { assertDocumentsHomeAccess, assertCountryInDocumentsScope } from "@/lib/countries/documents-access"
import { AdminPermissions, type Country } from "@repo/types/admin-app"
import { DocumentTypeStatusBadge } from "@/components/document-types/DocumentTypeStatusBadge"
import { DocumentTypeStatusAction } from "@/components/document-types/DocumentTypeStatusAction"
import { DocumentTypeDialog } from "@/components/document-types/DocumentTypeDialog"
import { DocumentScopeAction } from "@/components/document-types/DocumentScopeAction"
import { RequirementsPanel } from "@/components/document-types/RequirementsPanel"
import { requirementChoices } from "@/lib/documents/choices"
import { scopeLabel, typeNecessity } from "@/lib/documents/labels"
import type { DocumentTypeConfig } from "@/types/document-type.types"

interface Props { params: Promise<{ countrySlug: string; documentTypeId: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { documentTypeId } = await params
  return { title: `Document — ${documentTypeId}` }
}

export default async function CountryDocumentDetailPage({ params }: Props) {
  const session = await getAdminSession()

  // Documents are country configuration, not a "merchants" concept, so this
  // follows the countries hierarchy's access policy — either global +
  // SETTINGS_GEOGRAPHY_WRITE, or a country-scoped admin holding
  // SETTINGS_DOCUMENTS_READ for their own country (CLAUDE.md's
  // "Countries depth" decision; see assertDocumentsHomeAccess).
  const { canWrite } = assertDocumentsHomeAccess(session)

  const { countrySlug, documentTypeId } = await params

  let country: Country
  try {
    country = await adminFetch<Country>(`/admin/v1/countries/${countrySlug}`, {
      next: { revalidate: 60, tags: [`country-${countrySlug}`] },
    })
  } catch (err) {
    if (err instanceof ApiCallError && err.status === 404) notFound()
    throw err
  }
  assertCountryInDocumentsScope(session, country.id)

  let documentType: DocumentTypeConfig
  try {
    documentType = await adminFetch<DocumentTypeConfig>(`/admin/v1/document-types/${documentTypeId}`, {
      cache: "no-store", // versions are edited from what is shown here
    })
  } catch (err) {
    if (err instanceof ApiCallError && err.status === 404) notFound()
    throw err
  }

  // A document fetched under the wrong country's URL is a 404, not a
  // silent cross-country render.
  if (documentType.countryId !== country.id) notFound()

  const choices = await requirementChoices(country.id)
  const need    = typeNecessity(documentType)
  const lawful  = documentType.requirements.some((r) => r.legallyMandatory) // in force or scheduled

  return (
    <div className="page-content animate-slide-up">

      <BackButton href={`/countries/${country.slug}/documents`}>Back to Documents</BackButton>

      <div className="admin-card flex flex-wrap items-center gap-4">
        <div className="icon-badge icon-badge-info h-14 w-14 shrink-0">
          <FileText className="h-6 w-6" />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-2xl font-semibold text-foreground">{documentType.name}</h1>
          <p className="truncate text-sm text-muted-foreground">
            {country.name} · <span className="font-mono">{documentType.code}</span> · {scopeLabel(documentType)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DocumentTypeStatusBadge status={documentType.status} />
          {canWrite && (
            <>
              <DocumentTypeDialog documentType={documentType} />
              <DocumentScopeAction documentType={documentType} lawful={lawful} />
              {(documentType.status === "ACTIVE" || documentType.status === "INACTIVE") && (
                <DocumentTypeStatusAction id={documentType.id} name={documentType.name} active={documentType.status === "ACTIVE"} lawful={lawful} />
              )}
            </>
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="admin-card space-y-3 lg:col-span-2">
          <h2 className="text-sm font-semibold text-foreground">Details</h2>
          {documentType.description && (
            <p className="text-sm text-muted-foreground">{documentType.description}</p>
          )}
          {documentType.instructions && (
            <div className="rounded-xl border border-border/60 bg-muted/30 px-3.5 py-3">
              <p className="text-xs font-medium text-foreground">Shown to merchants</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{documentType.instructions}</p>
            </div>
          )}
          {documentType.sampleUrl && (
            <a
              href={documentType.sampleUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
            >
              View sample document
            </a>
          )}
        </div>

        <div className="admin-card space-y-2.5 text-sm">
          <Fact label="Now"><span className={need.cls}>{need.label}</span></Fact>
          <Fact label="Uploaded so far">{documentType.documentCount ?? "Not available right now"}</Fact>
          {documentType.status === "INACTIVE" && <Fact label="Deactivated by">{documentType.deactivatedByName ?? "—"}</Fact>}
          {documentType.deactivationReason && documentType.status === "INACTIVE" && <p className="text-xs text-muted-foreground">{documentType.deactivationReason}</p>}
        </div>
      </div>

      <RequirementsPanel documentType={documentType} canWrite={canWrite}
        canChangeLaw={session.permissions.includes(AdminPermissions.SETTINGS_DOCUMENTS_LEGAL_POLICY)} {...choices} />
    </div>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-foreground">{children}</span>
    </div>
  )
}
