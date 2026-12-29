import { NextResponse, type NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"
import { isCatalogueList } from "@/lib/catalogue-lists"

/** POST /api/catalogue/<list>: a new entry. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params
  if (!isCatalogueList(kind)) return NextResponse.json({ message: "Unknown list" }, { status: 404 })
  return proxyToBackend(req, `/admin/v1/catalogue/${kind}`, { label: "catalogue-list-create" })
}
