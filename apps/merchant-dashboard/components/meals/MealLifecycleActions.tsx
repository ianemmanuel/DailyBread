"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Archive, ArchiveRestore, Check, Loader2, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { FormSection } from "@/components/dashboard/form"
import { errorText } from "@/lib/menu/errors"
import { saveOnLatest } from "@/lib/menu/item-form"
import { fetchMenuItem, useDeleteMenuItem, useSetMenuItemStatus, type ItemStatus, type MenuItem } from "@/lib/queries/menu"

/*
 * Whether the item is on the menu: the merchant's own verbs.
 *
 *   Put on the menu  a finished draft starts selling where it is offered.
 *   Archive          stops it everywhere and keeps it, with every location,
 *                    price and option, to bring back in one tap.
 *   Delete           takes it off this list as well. Its name is free again.
 *
 * None is a moderation action. An item DailyBread removed cannot be changed
 * by the merchant, so the card is not offered for one.
 */
const STATES: Record<ItemStatus, { title: string; description: string; action: string; done: string; icon: React.ElementType; to: "ACTIVE" | "ARCHIVED" }> = {
  DRAFT: {
    title: "Not on the menu yet", description: "This is a draft: customers don't see it. Save your changes first, then put it on the menu.",
    action: "Put on the menu", done: "On your menu", icon: Check, to: "ACTIVE",
  },
  ACTIVE: {
    title: "On the menu", description: "Archive it to stop selling it everywhere and keep it here to bring back. Delete it to remove it from your menu.",
    action: "Archive", done: "Archived. Customers no longer see it.", icon: Archive, to: "ARCHIVED",
  },
  ARCHIVED: {
    title: "Archived", description: "Customers can't see or order this item anywhere. Bring it back to sell it again, exactly as it was.",
    action: "Bring back", done: "Back on your menu", icon: ArchiveRestore, to: "ACTIVE",
  },
}

export function MealLifecycleActions({ item }: { item: MenuItem }) {
  const router = useRouter()
  const setStatus  = useSetMenuItemStatus()
  const deleteItem = useDeleteMenuItem(item.id)
  const [confirmDelete, setConfirmDelete] = React.useState(false)
  const busy = setStatus.isPending || deleteItem.isPending

  if (item.adminStatus === "BANNED") return null
  const state = STATES[item.status]

  async function change() {
    try {
      await saveOnLatest(
        item,
        (expectedUpdatedAt) => setStatus.mutateAsync({ itemId: item.id, status: state.to, expectedUpdatedAt }),
        () => fetchMenuItem(item.id),
      )
      toast.success(state.done)
    } catch (err) {
      toast.error(errorText(err, "Something went wrong"))
    }
    // After a refusal too: it may already be what someone else made it.
    router.refresh()
  }

  async function remove() {
    try {
      await deleteItem.mutateAsync()
      toast.success(`Deleted “${item.name}”`)
      router.push("/meals")
      router.refresh()
    } catch (err) {
      toast.error(errorText(err, "Something went wrong"))
    }
  }

  return (
    <FormSection icon={state.icon} title={state.title} description={state.description}>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant={state.to === "ACTIVE" ? "success" : "outline"} className="rounded-full" onClick={change} disabled={busy}>
          {setStatus.isPending ? <Loader2 className="size-4 animate-spin" /> : <state.icon className="size-4" />}
          {state.action}
        </Button>
        <Button type="button" variant="ghost" className="rounded-full text-destructive hover:text-destructive" onClick={() => setConfirmDelete(true)} disabled={busy}>
          <Trash2 className="size-4" />Delete
        </Button>
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={(next) => !next && !busy && setConfirmDelete(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{item.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              It comes off your menu and customers can no longer order it anywhere. You can&apos;t bring it back from here. If you might sell it again, archive it instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={(e) => { e.preventDefault(); void remove() }} disabled={busy}>
              {deleteItem.isPending && <Loader2 className="size-4 animate-spin" />}Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </FormSection>
  )
}
