import { auth } from "@clerk/nextjs/server"
import { NextRequest, NextResponse } from "next/server"

const BACKEND = process.env.BACKEND_API_URL

/**
 * GET /api/marketing/hero-promotions/markets?countryRef= — the markets of one
 * country this admin may place a promotion in (the placement picker).
 *
 * A thin proxy that forwards the query string. Which markets exist is
 * Geography's answer and which ones this admin may use is the backend's; a
 * 503 (Geography unavailable) is passed through, never turned into "none".
 */
export async function GET(req: NextRequest) {
  try {
    const { getToken } = await auth()
    const token = await getToken()
    if (!token) return NextResponse.json({ message: "Unauthorized" }, { status: 401 })

    const res = await fetch(
      `${BACKEND}/admin/v1/marketing/hero-promotions/markets${req.nextUrl.search}`,
      { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" },
    )
    const data = await res.json()
    return NextResponse.json(data, { status: res.status })
  } catch (err) {
    console.error("[hero-promotion-markets]", err)
    return NextResponse.json({ message: "Internal error" }, { status: 500 })
  }
}
