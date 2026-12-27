"use client"

import * as React from "react"
import Link from "next/link"
import { toast } from "sonner"
import { Pencil, Plus, SlidersHorizontal, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { errorText } from "@/lib/menu/errors"
import { useDeleteGroup, useOptionGroups, useSetChoiceAvailability, type LibraryGroup, type MenuContext } from "@/lib/queries/menu"
import { LoadFailed } from "./LoadFailed"
import { ModifierGroupSheet } from "./ModifierGroupSheet"
import { OptionGroupCard } from "./OptionGroupCard"
import { AvailabilityToggle } from "./Segments"

/*
 * Every option group the merchant has: what is in it, which items use it, and
 * where a kitchen turns a choice off mid-shift. A choice that is an add-on is
 * sold out on the Add-ons page, for every group at once.
 */
export function ModifierLibrary({ context }: { context: MenuContext }) {
  const { data: groups, isLoading, error, refetch } = useOptionGroups()
  const [open, setOpen] = React.useState<LibraryGroup | "new" | null>(null)
  const [deleting, setDeleting] = React.useState<LibraryGroup | null>(null)
  const setAvailability = useSetChoiceAvailability()
  const deleteGroup = useDeleteGroup()
  const { author, soldOutEverywhere } = context.capabilities

  async function reload() {
    const { data } = await refetch()
    setOpen((was) => data?.find((g) => was !== null && was !== "new" && g.id === was.id) ?? null)
  }

  async function toggle(choiceId: string, isAvailable: boolean) {
    try {
      await setAvailability.mutateAsync({ choiceId, isAvailable })
    } catch (err) {
      // Turning off the last choice of a required group would make its items
      // impossible to order: the backend's reason is worth showing.
      toast.error(errorText(err, "Couldn't update that choice"))
    }
  }

  async function remove(group: LibraryGroup) {
    try {
      await deleteGroup.mutateAsync(group.id)
      toast.success(`Deleted “${group.name}”`)
    } catch (err) {
      toast.error(errorText(err, "Couldn't delete that group"))
    } finally {
      setDeleting(null)
    }
  }

  if (isLoading) return <div className="space-y-3"><Skeleton className="h-32 w-full" /><Skeleton className="h-32 w-full" /></div>
  if (error || !groups) return <LoadFailed what="options" onRetry={() => void refetch()} />

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 flex-1 basis-64 text-sm text-muted-foreground">
          {soldOutEverywhere
            ? "Mark a choice sold out when you run out: it applies at every location."
            : "Marking a choice sold out applies at every location, so it is for someone who covers all of them."}
        </p>
        {author && <Button type="button" size="sm" onClick={() => setOpen("new")}><Plus className="size-4" />New group</Button>}
      </div>

      {groups.length === 0 ? (
        <div className="dash-card flex flex-col items-center gap-3 px-6 py-12 text-center">
          <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10"><SlidersHorizontal className="size-5 text-primary" /></div>
          <p className="text-sm font-medium text-foreground">No options yet</p>
          <p className="mx-auto max-w-md text-sm leading-relaxed text-muted-foreground">
            A group holds the choices a customer makes, like a size or a side. Write it once and use it on any item.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {groups.map((group) => (
            <li key={group.id}>
              <OptionGroupCard
                group={group}
                currency={context.currency}
                control={soldOutEverywhere ? (choice) => choice.addOn
                  ? <Link href="/meals/add-ons" className="text-xs font-medium text-primary hover:underline">Add-on</Link>
                  : <AvailabilityToggle name={choice.name} isAvailable={choice.isAvailable} disabled={setAvailability.isPending} onChange={(v) => toggle(choice.id, v)} />
                  : undefined}
                actions={author && (
                  <>
                    <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(group)}>
                      <Pencil className="size-3.5" />Edit<span className="sr-only"> {group.name}</span>
                    </Button>
                    {group.usedBy.length === 0 && (
                      <Button type="button" variant="ghost" size="icon-sm" onClick={() => setDeleting(group)} aria-label={`Delete ${group.name}`}><Trash2 className="size-3.5" /></Button>
                    )}
                  </>
                )}
                footer={
                  <p className="text-xs text-muted-foreground">
                    {group.usedBy.length === 0 ? "Not used by any item, so customers don't see it." : <>Used by {group.usedBy.map((item, i) => (
                      <React.Fragment key={item.id}>
                        {i > 0 && ", "}
                        <Link href={`/meals/${item.id}#options`} className="font-medium text-foreground hover:underline">{item.name}</Link>
                      </React.Fragment>
                    ))}</>}
                  </p>
                }
              />
            </li>
          ))}
        </ul>
      )}

      <ModifierGroupSheet context={context} group={open} onClose={() => setOpen(null)} onReload={reload} />

      <AlertDialog open={deleting !== null} onOpenChange={(next) => !next && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleting?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>No item uses it, so nothing on your menu changes. You can&apos;t bring it back.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteGroup.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={deleteGroup.isPending} onClick={(e) => { e.preventDefault(); if (deleting) void remove(deleting) }}>
              Delete group
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
