import { auth }          from "@clerk/nextjs/server"
import { revalidateTag } from "next/cache"
import { NextRequest, NextResponse } from "next/server"

const BACKEND = process.env.BACKEND_API_URL

/**
 * POST /api/merchants/profiles/[merchantId]/reject
 * Body: { reason: string }
 */
export async function POST(
  req    : NextRequest,
  { params }: { params: Promise<{ merchantId: string }> },
) {
  try {
    const { merchantId } = await params
    const { getToken } = await auth()
    const token = await getToken()
    if (!token) return NextResponse.json({ message: "Unauthorized" }, { status: 401 })

    const body = await req.json()

    const res = await fetch(`${BACKEND}/admin/v1/merchants/profiles/${merchantId}/reject`, {
      method : "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body   : JSON.stringify(body),
    })

    const data = await res.json()
    if (res.ok) revalidateTag("merchant-profiles", {})
    return NextResponse.json(data, { status: res.status })
  } catch (err) {
    console.error("[merchant-profile-reject]", err)
    return NextResponse.json({ message: "Internal error" }, { status: 500 })
  }
}
