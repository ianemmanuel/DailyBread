"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { ArrowLeftRight, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { SCOPE_LABEL } from "@/lib/documents/labels"
import { send } from "@/lib/api/send"
import type { DocumentTypeConfig } from "@/types/document-type.types"

/** Who a document belongs to. Only while none has been uploaded: its requirements were written for the old scope, so they end. */
export function DocumentScopeAction({ documentType, lawful }: { documentType: DocumentTypeConfig; /** A legal requirement of it still stands: that ends first, by itself. */ lawful: boolean }) {
  const router = useRouter()
  const [target, setTarget]   = useState<"MERCHANT" | "OUTLET" | null>(null)
  const [pending, setPending] = useState(false)
  if (documentType.documentCount !== 0 || documentType.scope === "PAYOUT_ACCOUNT") return null
  const options = (["MERCHANT", "OUTLET"] as const).filter((s) => s !== documentType.scope)

  async function submit() {
    setPending(true)
    const res = await send(`/api/document-types/${documentType.id}/scope`, "PATCH", { scope: target })
    setPending(false)
    if (!res.ok) return toast.error("The scope was not changed", { description: res.message })
    toast.success("Scope changed", { description: "Add the requirement it needs now." })
    setTarget(null)
    router.refresh()
  }

  return (
    <>
      {options.map((s) => (
        <Button key={s} type="button" variant="outline" size="sm" className="gap-1.5 rounded-full" disabled={lawful}
          title={lawful ? "The law requires this document. End its legal requirements first." : undefined} onClick={() => setTarget(s)}>
          <ArrowLeftRight className="h-3.5 w-3.5" />Move to {SCOPE_LABEL[s].toLowerCase()} scope
        </Button>
      ))}
      <Dialog open={target !== null} onOpenChange={(o) => !o && !pending && setTarget(null)}>
        <DialogContent className="rounded-2xl">
          <DialogHeader>
            <DialogTitle>Move {documentType.name} to {target && SCOPE_LABEL[target].toLowerCase()} scope?</DialogTitle>
            <DialogDescription>Its current requirements end now, because they were written for the other scope. Nobody is asked for it until you add a new one.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" className="rounded-full" disabled={pending} onClick={() => setTarget(null)}>Cancel</Button>
            <Button type="button" className="gap-1.5 rounded-full" disabled={pending} onClick={submit}>
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}Change scope
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
