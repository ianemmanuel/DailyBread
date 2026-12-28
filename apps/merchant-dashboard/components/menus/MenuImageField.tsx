"use client"

import { useRef, useState } from "react"
import { AlertCircle, ImagePlus, Loader2, RefreshCw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ALLOWED_IMAGE_LABEL, ALLOWED_IMAGE_TYPES, discardPhoto, releasePreview, uploadPhoto, validateImage } from "@/lib/menu/media"
import type { MealImageValue } from "../meals/MealImageGallery"

/*
 * A menu's one optional picture or logo, on the same upload path as an item's
 * photos. An upload that is replaced or removed before it was saved is dropped
 * at once; the saved picture only ever goes with a save.
 */
export function MenuImageField({ value, onChange, disabled }: {
  value: MealImageValue | null; onChange: (value: MealImageValue | null) => void; disabled: boolean
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  function drop() {
    if (value?.isLocal) { releasePreview(value.url); void discardPhoto(value.id) }
  }
  async function pick(file: File | undefined) {
    if (!file) return
    const invalid = validateImage(file)
    setError(invalid)
    if (invalid) return
    setProgress(0)
    try {
      const uploaded = await uploadPhoto(file, setProgress)
      drop()
      onChange({ id: uploaded.uploadId, url: uploaded.previewUrl, isLocal: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed. Please try again.")
    } finally {
      setProgress(null)
      if (inputRef.current) inputRef.current.value = ""
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-4">
        <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted">
          {value?.url
            // eslint-disable-next-line @next/next/no-img-element -- blob preview or public master
            ? <img src={value.url} alt="The menu's picture" className="size-full object-contain" />
            : <ImagePlus aria-hidden className="size-6 text-muted-foreground" />}
        </div>
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={disabled || progress !== null} onClick={() => inputRef.current?.click()}>
              {progress !== null ? <Loader2 className="size-4 animate-spin" /> : value ? <RefreshCw className="size-4" /> : <ImagePlus className="size-4" />}
              {progress !== null ? `Uploading… ${progress}%` : value ? "Replace" : "Add a picture"}
            </Button>
            {value && <Button type="button" variant="ghost" size="sm" disabled={disabled || progress !== null} onClick={() => { drop(); onChange(null) }}>Remove</Button>}
          </div>
          <p className="text-xs text-muted-foreground">Optional. A logo or a photo: {ALLOWED_IMAGE_LABEL}, at least 256 px on its shorter side.</p>
        </div>
        <input ref={inputRef} type="file" accept={ALLOWED_IMAGE_TYPES.join(",")} className="sr-only" aria-label="The menu's picture" onChange={(e) => void pick(e.target.files?.[0])} />
      </div>
      {error && <p role="alert" className="flex items-center gap-1.5 text-xs text-destructive"><AlertCircle className="size-3.5" />{error}</p>}
    </div>
  )
}
