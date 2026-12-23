"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import { AlertCircle, ExternalLink, FileText, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { send } from "@/lib/api/send"

type State = { type: "loading" } | { type: "ready"; url: string; pdf: boolean } | { type: "other" } | { type: "error"; message: string }

/**
 * One private file, opened through a link that lasts a few minutes. Asking for
 * the link is recorded against the viewer, so this is only mounted when they
 * choose to open the file.
 */
export function DocumentViewer({ linkUrl, name }: { linkUrl: string; name: string }) {
  const [state, setState]     = useState<State>({ type: "loading" })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let stale = false
    let blobUrl: string | null = null
    void (async () => {
      const res = await send<{ url: string; mimeType: string | null }>(linkUrl)
      if (stale) return
      if (!res.ok) return setState({ type: "error", message: res.message })
      const { url, mimeType } = res.data
      if (mimeType?.startsWith("image/")) return setState({ type: "ready", url, pdf: false })
      if (mimeType && !mimeType.includes("pdf")) return setState({ type: "other" })
      try {
        const file = await fetch(url)
        if (!file.ok) throw new Error("refused")
        const blob = await file.blob()
        if (stale) return
        blobUrl = URL.createObjectURL(blob)
        setState({ type: "ready", url: blobUrl, pdf: true })
      } catch {
        if (!stale) setState({ type: "error", message: "The file could not be loaded." })
      }
    })()
    return () => { stale = true; if (blobUrl) URL.revokeObjectURL(blobUrl) }
  }, [linkUrl, attempt])

  return (
    <div className="relative h-[480px] overflow-hidden rounded-xl border border-border bg-muted/20">
      {state.type === "loading" && <div className="flex h-full items-center justify-center"><Loader2 className="h-7 w-7 animate-spin text-muted-foreground" aria-label="Loading" /></div>}
      {state.type === "error" && (
        <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
          <AlertCircle className="h-9 w-9 text-destructive/60" />
          <p className="max-w-xs text-sm text-muted-foreground">{state.message}</p>
          <Button type="button" size="sm" variant="outline" onClick={() => { setState({ type: "loading" }); setAttempt(attempt + 1) }}>Try again</Button>
        </div>
      )}
      {state.type === "other" && (
        <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
          <FileText className="h-9 w-9 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">This kind of file cannot be shown here.</p>
        </div>
      )}
      {state.type === "ready" && (
        <>
          {state.pdf
            ? <iframe src={state.url} title={name} className="h-full w-full border-0" />
            : <Image src={state.url} alt={name} fill className="object-contain p-4" sizes="(max-width: 1024px) 95vw, 80vw" unoptimized />}
          <a href={state.url} target="_blank" rel="noopener noreferrer" aria-label="Open in a new tab"
            className="absolute right-2 top-2 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-card shadow-[var(--shadow-xs)] hover:bg-muted">
            <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
          </a>
        </>
      )}
    </div>
  )
}
