import { NextRequest } from "next/server"
import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import type { PresignDocumentRequest, PresignDocumentResponse } from "@repo/types/merchant-app"

export async function POST(req: NextRequest) {
  const body = (await req.json()) as PresignDocumentRequest

  return proxyBackendCall(() =>
    backendFetch<PresignDocumentResponse>("/merchant/v1/account-documents/presign", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  )
}
