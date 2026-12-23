"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, Pencil, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { RequirementFields, Picker, newTerms, termsOf, termsProblem } from "./RequirementFields"
import { ImpactNotice, useImpact } from "./RequirementImpact"
import { send } from "@/lib/api/send"
import type { DocumentTypeConfig } from "@/types/document-type.types"

type Props = { countryId: string; countrySlug: string; documentType?: undefined } | { documentType: DocumentTypeConfig; countryId?: undefined; countrySlug?: undefined }

/**
 * A document's words: its name and what the merchant is told about it. Creating
 * one can also ask for it straight away; after that, what is asked is changed
 * through its requirements, never here.
 */
export function DocumentTypeDialog({ documentType, countryId, countrySlug }: Props) {
  const router = useRouter()
  const [open, setOpen]       = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError]     = useState<string | null>(null)
  const initial = {
    name: documentType?.name ?? "", description: documentType?.description ?? "",
    instructions: documentType?.instructions ?? "", sampleUrl: documentType?.sampleUrl ?? "",
  }
  const [words, setWords] = useState(initial)
  const [scope, setScope] = useState<"MERCHANT" | "OUTLET">("MERCHANT")
  const [asks, setAsks]   = useState(true)
  const [terms, setTerms] = useState(newTerms)
  const [why, setWhy]     = useState("")
  const { impact, seen, setSeen, reset, make } = useImpact()

  function toggle(next: boolean) {
    if (pending) return
    setOpen(next)
    if (next) { setWords(initial); setScope("MERCHANT"); setAsks(true); setTerms(newTerms); setWhy(""); reset(); setError(null) }
  }

  async function submit() {
    const text = { name: words.name.trim(), description: words.description.trim(), instructions: words.instructions.trim(), sampleUrl: words.sampleUrl.trim() }
    if (text.name.length < 2) return setError("The name is too short.")
    if (text.sampleUrl && !text.sampleUrl.startsWith("https://")) return setError("The sample link must start with https://")
    if (!documentType && asks && termsProblem(terms)) return setError(termsProblem(terms))
    setPending(true); setError(null)
    const res = documentType
      ? await send(`/api/document-types/${documentType.id}`, "PATCH", text)
      : asks
        ? await make<DocumentTypeConfig>("/api/document-types", "POST", (changeReason, acknowledgedImpact) => ({
            ...text, scope, countryId, requirement: { ...termsOf(terms), changeReason: changeReason || undefined, acknowledgedImpact },
          }), why.trim())
        : await send<DocumentTypeConfig>("/api/document-types", "POST", { ...text, scope, countryId })
    setPending(false)
    if (!res) return // its impact is on screen now
    if (!res.ok) return setError(res.message)
    toast.success(documentType ? "Document updated" : "Document created")
    setOpen(false)
    if (!documentType && res.data) router.push(`/countries/${countrySlug}/documents/${(res.data as DocumentTypeConfig).id}`)
    router.refresh()
  }

  const text = (key: keyof typeof words, label: string, long: boolean, placeholder?: string) => (
    <div className="space-y-1.5">
      <Label className="text-xs" htmlFor={`doc-${key}`}>{label}</Label>
      {long
        ? <Textarea id={`doc-${key}`} value={words[key]} placeholder={placeholder} onChange={(e) => setWords({ ...words, [key]: e.target.value })} className="min-h-16 text-sm" />
        : <Input id={`doc-${key}`} value={words[key]} placeholder={placeholder} onChange={(e) => setWords({ ...words, [key]: e.target.value })} className="rounded-xl text-sm" />}
    </div>
  )

  return (
    <>
      <Button type="button" size="sm" variant={documentType ? "outline" : "default"} className="gap-1.5 rounded-full" onClick={() => toggle(true)}>
        {documentType ? <Pencil className="h-3.5 w-3.5" /> : <Plus className="h-4 w-4" />}
        {documentType ? "Edit" : "Add document"}
      </Button>

      <Dialog open={open} onOpenChange={toggle}>
        <DialogContent className="rounded-2xl sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{documentType ? `Edit ${documentType.name}` : "New document"}</DialogTitle>
            <DialogDescription>
              {documentType
                ? "The name and what merchants are told. Who is asked for it is set under Requirements."
                : "A document merchants or outlets can be asked for. Its code comes from the name."}
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
            {text("name", "Name *", false, "e.g. Business Registration Certificate")}
            {!documentType && (
              <Picker id="doc-scope" label="Belongs to" value={scope} options={[["MERCHANT", "The merchant: once per business"], ["OUTLET", "The outlet: once per location"]]}
                onChange={(v) => { setScope(v as typeof scope); setTerms({ ...terms, enforcementAction: "WARN" }) }} />
            )}
            {text("description", "Description (optional)", true)}
            {text("instructions", "Instructions for the merchant (optional)", true, "e.g. Upload a clear photo of the original")}
            {text("sampleUrl", "Link to a sample (optional)", false, "https://…")}
            {!documentType && (
              <div className="space-y-3 rounded-2xl border border-border/60 bg-muted/20 p-3">
                <label className="flex items-center gap-2 text-sm font-medium text-foreground">
                  <Checkbox checked={asks} onCheckedChange={(c) => setAsks(c === true)} />
                  Ask everyone in the country for it
                </label>
                {asks
                  ? <RequirementFields scope={scope} terms={terms} onChange={setTerms} />
                  : <p className="text-xs text-muted-foreground">Nobody is asked for it until you add a requirement on its page. Use this to ask only some merchants or outlets.</p>}
              </div>
            )}
            {!documentType && asks && impact && (
              <>
                <ImpactNotice impact={impact} seen={seen} onSeen={setSeen} />
                <div className="space-y-1.5">
                  <Label className="text-xs" htmlFor="doc-why">Justification *</Label>
                  <Textarea id="doc-why" value={why} onChange={(e) => setWhy(e.target.value)} className="min-h-16 text-sm" placeholder="Kept with the requirement" />
                </div>
              </>
            )}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" className="rounded-full" disabled={pending} onClick={() => toggle(false)}>Cancel</Button>
            <Button type="button" className="gap-1.5 rounded-full" disabled={pending} onClick={submit}>
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}{documentType ? "Save" : "Create document"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
