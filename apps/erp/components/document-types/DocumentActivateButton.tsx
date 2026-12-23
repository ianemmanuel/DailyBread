"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { CheckCircle2, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ImpactNotice, useImpact } from "./RequirementImpact"

/** Puts a document type back to use: at once, unless its requirements can stop somebody. */
export function DocumentActivateButton({ documentTypeId }: { documentTypeId: string }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [why, setWhy]         = useState("")
  const [error, setError]     = useState<string | null>(null)
  const { impact, seen, setSeen, reset, make } = useImpact()

  async function activate() {
    setPending(true); setError(null)
    const res = await make(`/api/document-types/${documentTypeId}/activate`, "PATCH", (reason, acknowledgedImpact) => ({ reason: reason || undefined, acknowledgedImpact }), why.trim())
    setPending(false)
    if (!res) return // its impact is on screen now
    if (!res.ok) return impact ? setError(res.message) : void toast.error("The document was not activated", { description: res.message })
    toast.success("Document activated")
    reset()
    router.refresh()
  }

  const icon = pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />
  return (
    <>
      <Button type="button" variant="outline" size="sm" className="gap-1.5 rounded-full" disabled={pending} onClick={activate}>{icon}Activate</Button>
      <Dialog open={impact !== null} onOpenChange={(o) => { if (!o && !pending) { reset(); setWhy(""); setError(null) } }}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Activate this document?</DialogTitle>
            <DialogDescription>Its requirements apply again, each with its own grace period from the day below.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {impact && <ImpactNotice impact={impact} seen={seen} onSeen={setSeen} />}
            <div className="space-y-1.5">
              <Label className="text-xs" htmlFor="activate-why">Justification *</Label>
              <Textarea id="activate-why" value={why} onChange={(e) => setWhy(e.target.value)} className="min-h-16 text-sm" placeholder="Kept with each requirement" />
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" className="rounded-full" disabled={pending} onClick={() => { reset(); setWhy(""); setError(null) }}>Cancel</Button>
            <Button type="button" className="gap-1.5 rounded-full" disabled={pending} onClick={activate}>{icon}Activate with notice</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
