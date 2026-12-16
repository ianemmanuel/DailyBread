import { auth } from "@clerk/nextjs/server"
import { NextRequest, NextResponse } from "next/server"

const BACKEND = process.env.BACKEND_API_URL

/*
 * GET /api/geography/placement?latitude=&longitude=
 *
 * Whether an outlet may be registered at one candidate pin: the same question
 * the save asks (Go backend, geography slice 9). Called as the merchant moves
 * the marker, so never cached — a stale verdict is worse than none. The Go
 * backend validates the coordinates; this only forwards them.
 */
export async function GET(req: NextRequest) {
  const { getToken } = await auth()
  const token = await getToken()

  if (!token) return NextResponse.json({ status: "error", message: "Unauthorized" }, { status: 401 })

  const qs = new URLSearchParams({
    latitude : req.nextUrl.searchParams.get("latitude")  ?? "",
    longitude: req.nextUrl.searchParams.get("longitude") ?? "",
  })

  try {
    const res = await fetch(`${BACKEND}/merchant/v1/geography/placement?${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache  : "no-store",
    })
    const data = await res.json()
    return NextResponse.json(data, { status: res.status })
  } catch {
    return NextResponse.json({ status: "error", message: "Internal error" }, { status: 500 })
  }
}
