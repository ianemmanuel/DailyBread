import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

// Cities (geography slice 11): served by the Go backend through the gateway
// (/api/admin/v1/geography/cities). The backend decides scope and refusals; the
// pickers (IAM ScopeSelector, document types) read ACTIVE cities from here.
// Every list is by country id (?countryId=), never a slug.
const BASE = "/admin/v1/geography/cities"
const TAGS = ["cities"]

export function GET(req: NextRequest) {
  return proxyToBackend(req, BASE, { label: "cities" })
}

export function POST(req: NextRequest) {
  return proxyToBackend(req, BASE, { label: "cities", expire: TAGS })
}
