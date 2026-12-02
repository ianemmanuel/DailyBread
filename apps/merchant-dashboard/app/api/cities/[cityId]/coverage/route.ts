import { auth } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"

const BACKEND = process.env.BACKEND_API_URL

/*
 * GET /api/cities/:cityId/coverage
 *
 * The operational boundary and coverage areas for one city, for the outlet
 * location map. Admin-curated geography that changes rarely, so it is cached
 * briefly rather than refetched every time the merchant reopens the picker —
 * Next hashes the Authorization header into the Data Cache key, so one
 * merchant's response can never be served to another.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ cityId: string }> }) {
  const { cityId } = await params
  const { getToken } = await auth()
  const token = await getToken()

  if (!token) return NextResponse.json({ status: "error", message: "Unauthorized" }, { status: 401 })

  try {
    const res = await fetch(`${BACKEND}/merchant/v1/cities/${cityId}/coverage`, {
      headers: { Authorization: `Bearer ${token}` },
      next   : { revalidate: 300 },
    })
    const data = await res.json()
    return NextResponse.json(data, { status: res.status })
  } catch {
    return NextResponse.json({ status: "error", message: "Internal error" }, { status: 500 })
  }
}
