"use client"

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import type { MenuStatusImpact } from "@/lib/queries/menus"

/** Enough to recognise what goes; the count says the rest. */
const NAMED = 8

const list = (items: { name: string }[]) =>
  items.slice(0, NAMED).map((i) => i.name).join(", ") + (items.length > NAMED ? ` and ${items.length - NAMED} more` : "")

/** Whether publishing or retiring takes something away that is worth asking about. */
export const needsAnswer = (outlets: MenuStatusImpact[]) => outlets.some((o) => o.adoptsMenus || o.hides.length > 0 || o.left === 0)

/**
 * What publishing or retiring a menu does to what customers see, one location at a
 * time. The backend works it out by making the change and undoing it.
 */
export function StatusImpactDialog({ retire, later, outlets, onAnswer }: {
  retire  : boolean
  /** It is being scheduled: things may differ by then. */
  later   : boolean
  outlets : MenuStatusImpact[]
  onAnswer: (go: boolean) => void
}) {
  const verb = retire ? "Retire" : "Publish"
  const touched = outlets.filter((o) => o.adoptsMenus || o.hides.length > 0 || o.shows.length > 0 || o.left === 0)
  return (
    <AlertDialog open onOpenChange={(open) => { if (!open) onAnswer(false) }}>
      <AlertDialogContent className="max-h-[85vh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle>{verb} this menu{later ? " later" : ""}?</AlertDialogTitle>
          <AlertDialogDescription>
            {later ? "This is what it would do as things are now." : "This is what changes for customers straight away."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ul className="space-y-2">
          {touched.map((o) => (
            <li key={o.id} className="space-y-1 rounded-lg border border-border px-3 py-2 text-sm">
              <p className="font-medium text-foreground">{o.name}</p>
              {o.adoptsMenus && (
                <p className="text-foreground">This is its first published menu. From now on it sells only what is on a menu published there, and that stays so if you retire the menu later.</p>
              )}
              {o.hides.length > 0 && <p className="text-destructive">Customers stop seeing {list(o.hides)}.</p>}
              {o.shows.length > 0 && <p className="text-muted-foreground">Customers start seeing {list(o.shows)}.</p>}
              {o.left === 0 && <p className="font-medium text-destructive">Nothing is left to sell there, so customers won&apos;t find this location.</p>}
            </li>
          ))}
        </ul>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => onAnswer(true)}>{later ? "Schedule it" : `${verb} it`}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
