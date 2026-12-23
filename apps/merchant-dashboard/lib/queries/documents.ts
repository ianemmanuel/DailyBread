"use client"

import { useQuery, useQueryClient } from "@tanstack/react-query"
import { clientFetch } from "@/lib/api/client"
import type { ComplianceDocument, MerchantAccountDocumentStatusRow } from "@repo/types/merchant-app"

/*
 * The documents a merchant or one of its outlets is asked for. Both have the
 * same routes under their own `api` path: {api}/status, /presign, /upsert,
 * /{documentId} and /types/{documentTypeId}/versions. There is no delete: a
 * document that was reviewed is replaced by its next version.
 */
export const documentKeys = {
  status  : (api: string) => ["documents", api, "status"] as const,
  versions: (api: string, documentTypeId: string) => ["documents", api, "versions", documentTypeId] as const,
}

export function useDocumentStatus(api: string) {
  return useQuery({ queryKey: documentKeys.status(api), queryFn: () => clientFetch<MerchantAccountDocumentStatusRow[]>(`${api}/status`) })
}

export function useDocumentVersions(api: string, documentTypeId: string, enabled: boolean) {
  return useQuery({
    queryKey: documentKeys.versions(api, documentTypeId),
    queryFn : () => clientFetch<ComplianceDocument[]>(`${api}/types/${encodeURIComponent(documentTypeId)}/versions`),
    enabled,
  })
}

/** Everything read from the owner's documents is stale once one is uploaded. */
export function useDocumentsChanged(api: string) {
  const queryClient = useQueryClient()
  return () => queryClient.invalidateQueries({ queryKey: ["documents", api] })
}
