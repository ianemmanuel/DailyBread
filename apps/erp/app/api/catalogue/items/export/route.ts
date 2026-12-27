import { auth } from "@clerk/nextjs/server"
import { NextRequest, NextResponse } from "next/server"

const BACKEND = process.env.BACKEND_API_URL

/** GET /api/catalogue/items/export?...: the item list's own filters, as CSV. */
export async function GET(req: NextRequest) {
  try {
    const { getToken } = await auth()
    const token = await getToken()
    if (!token) return NextResponse.json({ message: "Unauthorized" }, { status: 401 })

    const res = await fetch(`${BACKEND}/admin/v1/catalogue/items/export?${req.nextUrl.searchParams}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache  : "no-store",
    })
    if (!res.ok) {
      return NextResponse.json(await res.json().catch(() => ({ message: "Export failed" })), { status: res.status })
    }
    return new NextResponse(await res.text(), {
      headers: {
        "Content-Type"       : "text/csv; charset=utf-8",
        "Content-Disposition": res.headers.get("content-disposition") ?? 'attachment; filename="menu-items.csv"',
      },
    })
  } catch (err) {
    console.error("[catalogue-export]", err)
    return NextResponse.json({ message: "Internal error" }, { status: 500 })
  }
}
