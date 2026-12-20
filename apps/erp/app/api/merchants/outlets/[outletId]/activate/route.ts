import { auth }          from "@clerk/nextjs/server"
import { revalidateTag } from "next/cache"
import { NextRequest, NextResponse } from "next/server"

const BACKEND = process.env.BACKEND_API_URL

/** No body. PENDING_ACTIVATION → ACTIVE (merchant PLAN 1.8); served by the Go backend. */
export async function POST(
  _req   : NextRequest,
  { params }: { params: Promise<{ outletId: string }> },
) {
  try {
    const { outletId } = await params
    const { getToken } = await auth()
    const token = await getToken()
    if (!token) return NextResponse.json({ message: "Unauthorized" }, { status: 401 })

    const res = await fetch(`${BACKEND}/admin/v1/merchants/outlets/${outletId}/activate`, {
      method : "POST",
      headers: { Authorization: `Bearer ${token}` },
    })

    const data = await res.json()
    if (res.ok) revalidateTag("merchant-outlets-admin", {})
    return NextResponse.json(data, { status: res.status })
  } catch (err) {
    console.error("[admin-outlet-activate]", err)
    return NextResponse.json({ message: "Internal error" }, { status: 500 })
  }
}
