import { Button } from "@/components/ui/button"

/** A failed load is said out loud: drawn as an empty list, the two look alike. */
export function LoadFailed({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div className="dash-card border-destructive/40 p-6">
      <p className="text-sm font-medium text-destructive">Couldn&apos;t load your {what}.</p>
      <p className="mt-1 text-sm text-muted-foreground">The request failed; this doesn&apos;t mean there are none.</p>
      <Button type="button" variant="outline" size="sm" className="mt-3" onClick={onRetry}>Try again</Button>
    </div>
  )
}
