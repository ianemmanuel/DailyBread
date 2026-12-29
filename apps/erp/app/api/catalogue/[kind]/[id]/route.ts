import { NextResponse, type NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"
import { isCatalogueList } from "@/lib/catalogue-lists"

type Ctx = { params: Promise<{ kind: string; id: string }> }

/** PATCH /api/catalogue/<list>/[id]: rename, order, withdraw or restore an entry. */
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { kind, id } = await params
  if (!isCatalogueList(kind)) return NextResponse.json({ message: "Unknown list" }, { status: 404 })
  return proxyToBackend(req, `/admin/v1/catalogue/${kind}/${encodeURIComponent(id)}`, { label: "catalogue-list-update" })
}

/** PUT /api/catalogue/dish-types/order: the whole list, in its new order. */
export async function PUT(req: NextRequest, { params }: Ctx) {
  const { kind, id } = await params
  if (kind !== "dish-types" || id !== "order") return NextResponse.json({ message: "Unknown list" }, { status: 404 })
  return proxyToBackend(req, "/admin/v1/catalogue/dish-types/order", { label: "dish-types-order" })
}
