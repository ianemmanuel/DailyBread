import { NextRequest } from "next/server"
import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import type { UpsertAccountDocumentRequest } from "@repo/types/merchant-app"

// No revalidateTag needed here — the status GET route below reads via
// backendFetch's default cache: "no-store", and the client refetches it
// through react-query (lib/queries/documents.ts), not a
// Next.js cache tag.
export async function POST(req: NextRequest) {
  const body = (await req.json()) as UpsertAccountDocumentRequest

  return proxyBackendCall(() =>
    backendFetch<unknown>("/merchant/v1/account-documents/upsert", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  )
}
