"use client"

import { useEffect, useState } from "react"

interface CityOption {
  id  : string
  name: string
}

/**
 * Active cities for a country — used by the document-type forms' city
 * picker (CITY scope). Fetches lazily, only when a countryId is given, from the
 * Go backend through GET /api/geography/cities (geography slice 11).
 */
export function useCountryCities(countryId: string | undefined) {
  const [cities, setCities]   = useState<CityOption[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!countryId) { setCities([]); return }
    let cancelled = false
    setLoading(true)
    fetch(`/api/geography/cities?countryId=${encodeURIComponent(countryId)}&status=ACTIVE&pageSize=200`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return
        // envelope: { status, data: { items, total, ... } }
        const list: { id: string; name: string }[] = data?.data?.items ?? []
        setCities(list.map((c) => ({ id: c.id, name: c.name })))
      })
      .catch(() => { if (!cancelled) setCities([]) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [countryId])

  return { cities, loading }
}
