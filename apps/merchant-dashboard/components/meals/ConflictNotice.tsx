import { AlertTriangle } from "lucide-react"
import { Button } from "@/components/ui/button"

/** Someone changed it since it was opened. What was typed stays until the
 *  merchant asks for the latest version. */
export function ConflictNotice({ onReload }: { onReload: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-warning/30 bg-warning-bg px-4 py-3">
      <p className="flex min-w-0 flex-1 basis-60 items-start gap-2 text-sm text-foreground">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
        This changed since you opened it, so it wasn&apos;t saved. What you typed is still here. Loading the latest version replaces it.
      </p>
      <Button type="button" variant="outline" size="sm" onClick={onReload}>Load the latest version</Button>
    </div>
  )
}
