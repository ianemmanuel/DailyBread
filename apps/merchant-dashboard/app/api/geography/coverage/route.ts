import { auth } from "@clerk/nextjs/server"
import { NextResponse } from "next/server"

const BACKEND = process.env.BACKEND_API_URL

/*
 * GET /api/geography/coverage
 *
 * The authorized marketplace areas of the merchant's own country, for the
 * outlet location map (served by the Go backend since geography slice 9).
 * Changes rarely, so it is cached briefly — Next hashes the Authorization
 * header into the Data Cache key, so one merchant's response is never
 * served to another. The map is only a picture: the placement preview and
 * the save are the answers.
 */
export async function GET() {
  const { getToken } = await auth()
  const token = await getToken()

  if (!token) return NextResponse.json({ status: "error", message: "Unauthorized" }, { status: 401 })

  try {
    const res = await fetch(`${BACKEND}/merchant/v1/geography/coverage`, {
      headers: { Authorization: `Bearer ${token}` },
      next   : { revalidate: 300 },
    })
    const data = await res.json()
    return NextResponse.json(data, { status: res.status })
  } catch {
    return NextResponse.json({ status: "error", message: "Internal error" }, { status: 500 })
  }
}
