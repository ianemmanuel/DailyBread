"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Ban, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DocumentActivateButton } from "./DocumentActivateButton"
import { send } from "@/lib/api/send"

/** Deactivates a document type with a reason kept on record, or activates it again. */
export function DocumentTypeStatusAction({ id, name, active, lawful }: { id: string; name: string; active: boolean; /** A legal requirement of it still stands: that ends first, by itself. */ lawful: boolean }) {
  const router = useRouter()
  const [open, setOpen]       = useState(false)
  const [reason, setReason]   = useState("")
  const [pending, setPending] = useState(false)
  if (!active) return <DocumentActivateButton documentTypeId={id} />

  async function submit() {
    setPending(true)
    const res = await send(`/api/document-types/${id}/deactivate`, "PATCH", { reason: reason.trim() })
    setPending(false)
    if (!res.ok) return toast.error("The document was not deactivated", { description: res.message })
    toast.success("Document deactivated")
    setOpen(false)
    router.refresh()
  }

  return (
    <>
      <Button type="button" variant="outline" size="sm" className="gap-1.5 rounded-full border-destructive/30 text-destructive hover:bg-destructive-bg" disabled={lawful}
        title={lawful ? "The law requires this document. End its legal requirements first." : undefined}
        onClick={() => { setReason(""); setOpen(true) }}>
        <Ban className="h-3.5 w-3.5" />Deactivate
      </Button>
      <Dialog open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Deactivate {name}?</DialogTitle>
            <DialogDescription>
              Nobody is asked for it any more, and it no longer stops anyone. Applications already submitted keep the requirements they were submitted with.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="deactivate-reason">Reason *</Label>
            <Textarea id="deactivate-reason" value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-16 text-sm" placeholder="e.g. Replaced by a new licensing requirement" />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" className="rounded-full" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="button" variant="destructive" className="gap-1.5 rounded-full" disabled={pending || reason.trim().length < 5} onClick={submit}>
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}Deactivate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
