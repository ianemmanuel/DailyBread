"use client"

import dynamic from "next/dynamic"

// Mapbox is ~1.8 MB: loaded on the client only (CLAUDE.md, frontend conventions).
export const DynamicAreaMap = dynamic(() => import("./AreaMap"), {
  ssr: false,
  loading: () => <div className="h-[420px] animate-pulse rounded-lg border bg-muted/30" />,
})
