"use client"

import { useRef, useState } from "react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { ImageUp, Loader2, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { send } from "@/lib/api/send"

/*
 * The cuisine picture, and the words a screen reader reads in its place.
 *
 * Uses the app's ONE upload pipeline, the same one the hero promotion uses:
 * ask where to put the file, PUT it straight to storage, submit the upload's id. The file never passes through this app or the API process.
 *
 * ── The checks below are UX ONLY ───────────────────────────────────────────
 *
 * The server re-reads the bytes, decides what they really are and re-encodes
 * them — that re-encode is the sanitiser, not a resize. Every limit here is
 * enforced again where it counts. These exist so an admin finds out before
 * spending a minute uploading something that will be refused.
 *
 * Unlike the hero form, publishing happens IMMEDIATELY rather than on a save:
 * there is no other field to co-ordinate with, so a two-step "upload then
 * save" would only be a way to lose the upload.
 */

/* What the Go backend accepts. SVG is absent on both sides, deliberately: it can
 * carry script. */
const ACCEPTED = ["image/jpeg", "image/png", "image/webp"]
const MAX_BYTES = 5 * 1024 * 1024
/** The shared pipeline refuses a source whose shortest side is under this,
 *  even though a cuisine tile is only 512px — it stops a thumbnail someone
 *  found being passed off as artwork. */
const MIN_EDGE = 900

interface Props {
  id: string
  /** The version every change here is made on. */
  version: string
  currentUrl: string | null
  currentAlt: string | null
}

export function CuisineImageForm({ id, version, currentUrl, currentAlt }: Props) {
  const router = useRouter()
  const api = `/api/catalogue/cuisines/${id}/image`
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<string | null>(currentUrl)
  const [alt, setAlt] = useState(currentAlt ?? "")

  async function handleFile(file: File) {
    if (!ACCEPTED.includes(file.type)) {
      toast.error("Upload a JPEG, PNG or WebP image.")
      return
    }
    if (file.size > MAX_BYTES) {
      toast.error("That image is larger than 5MB.")
      return
    }

    const tooSmall = await new Promise<boolean>((resolve) => {
      const probe = new window.Image()
      probe.onload = () => resolve(Math.min(probe.width, probe.height) < MIN_EDGE)
      probe.onerror = () => resolve(false)
      probe.src = URL.createObjectURL(file)
    })
    if (tooSmall) {
      toast.error(`That image is too small — its shortest side must be at least ${MIN_EDGE}px.`)
      return
    }

    setBusy(true)
    const failed = await publish(file)
    setBusy(false)
    if (inputRef.current) inputRef.current.value = ""
    if (failed) { toast.error(failed); return }
    setPreview(URL.createObjectURL(file))
    toast.success("Image published", { description: "Cropped to 512px square." })
    router.refresh()
  }

  /** Answers why it failed, or null once the picture is the cuisine's. */
  async function publish(file: File): Promise<string | null> {
    const staged = await send<{ uploadId: string; uploadUrl: string }>(`${api}/uploads`, "POST", { contentType: file.type, fileSize: file.size })
    if (!staged.ok) return staged.message
    const put = await fetch(staged.data.uploadUrl, { method: "PUT", headers: { "Content-Type": file.type }, body: file }).catch(() => null)
    if (!put?.ok) return "The upload did not complete. The picture is unchanged."
    const saved = await send(api, "PUT", { uploadId: staged.data.uploadId, alt: alt.trim(), expectedUpdatedAt: version })
    return saved.ok ? null : saved.message
  }

  async function saveAlt() {
    setBusy(true)
    const r = await send(api, "PUT", { alt: alt.trim(), expectedUpdatedAt: version })
    setBusy(false)
    if (!r.ok) { toast.error(r.message); return }
    toast.success("Description saved")
    router.refresh()
  }

  async function removeImage() {
    setBusy(true)
    const r = await send(api, "DELETE", { expectedUpdatedAt: version })
    setBusy(false)
    if (!r.ok) { toast.error(r.message); return }
    setPreview(null)
    setAlt("")
    toast.success("Image removed")
    router.refresh()
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start gap-4">
        {/* A CIRCLE, because that is exactly how the storefront renders it —
            a square preview would hide that the subject gets cropped. */}
        <div className="relative size-28 shrink-0 overflow-hidden rounded-full border border-border bg-muted">
          {preview ? (
            <Image src={preview} alt="" fill sizes="112px" className="object-cover" unoptimized />
          ) : (
            <div className="flex h-full items-center justify-center text-muted-foreground">
              <ImageUp className="size-6" />
            </div>
          )}
        </div>

        <div className="space-y-2">
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPTED.join(",")}
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void handleFile(file)
            }}
          />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
            >
              {busy ? <Loader2 className="size-3.5 animate-spin" /> : <ImageUp className="size-3.5" />}
              {preview ? "Replace image" : "Upload image"}
            </Button>
            {preview && (
              <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={removeImage}>
                <Trash2 className="size-3.5" />
                Remove
              </Button>
            )}
          </div>

          <div className="max-w-md space-y-1 text-xs text-muted-foreground">
            <p>
              <span className="font-medium text-foreground">Where this appears:</span> a small
              circular tile in the &quot;What are you craving?&quot; row on the storefront, about
              72&nbsp;pixels across.
            </p>
            <p>
              Square, at least 900&nbsp;px on its shortest side, JPEG, PNG or WebP, under
              5&nbsp;MB. It is cropped from the CENTRE to a 512&nbsp;px square,
              so keep the food centred and leave room around it.
            </p>
          </div>
        </div>
      </div>

      <div className="max-w-md space-y-1.5">
        <Label htmlFor="cuisine-alt">Image description</Label>
        <div className="flex gap-2">
          <Input
            id="cuisine-alt"
            value={alt}
            onChange={(e) => setAlt(e.target.value)}
            placeholder="e.g. A bowl of steaming ramen with a soft-boiled egg"
            disabled={busy || !preview}
          />
          <Button type="button" size="sm" variant="outline" disabled={busy || !preview} onClick={saveAlt}>
            Save
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Read aloud in place of the photo. Describe what is in it, not the cuisine — the name is
          already beside the tile.
        </p>
      </div>
    </div>
  )
}
