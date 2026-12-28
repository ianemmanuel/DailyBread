import { prisma } from "@repo/db"
import type { SoldOutHere } from "../lib/choices"

/*
 * What single outlets are out of, among the choices on their dishes. The Go
 * backend writes both tables (its docs/catalogue.md). A row whose time has come
 * no longer counts; nothing deletes it.
 */

const stillOut = (now: Date) => ({ OR: [{ until: null }, { until: { gt: now } }] })

/** The choices and add-ons one outlet is out of. */
export async function loadSoldOutHere(outletId: string, now: Date): Promise<SoldOutHere> {
  const where = { outletId, ...stillOut(now) }
  const [choices, addOns] = await Promise.all([
    prisma.outletChoiceSoldOut.findMany({ where, select: { optionId: true } }),
    prisma.outletAddOnSoldOut.findMany({ where, select: { addOnId: true } }),
  ])
  return { optionIds: new Set(choices.map((c) => c.optionId)), addOnIds: new Set(addOns.map((a) => a.addOnId)) }
}

/**
 * The groups customers must choose from that an outlet has too little left in:
 * a dish that carries one is sold out there. Add-on groups are always optional,
 * so only a group's own choices can do this. Most outlets have none, and then
 * this is one small query.
 */
export async function loadShortGroups(outletIds: readonly string[], now: Date): Promise<Array<{ outletId: string; groupIds: string[] }>> {
  const out = await prisma.outletChoiceSoldOut.findMany({
    where : { outletId: { in: [...outletIds] }, ...stillOut(now), option: { deletedAt: null, group: { deletedAt: null, minSelect: { gt: 0 } } } },
    select: { outletId: true, optionId: true, option: { select: { groupId: true } } },
  })
  if (out.length === 0) return []
  const groups = await prisma.modifierGroup.findMany({
    where : { id: { in: [...new Set(out.map((o) => o.option.groupId))] } },
    select: { id: true, minSelect: true, options: { where: { deletedAt: null, isAvailable: true }, select: { id: true } } },
  })
  const here = new Map<string, Set<string>>()
  for (const { outletId, optionId } of out) here.set(outletId, (here.get(outletId) ?? new Set()).add(optionId))
  return [...here].flatMap(([outletId, optionIds]) => {
    const groupIds = groups.filter((g) => g.options.filter((o) => !optionIds.has(o.id)).length < g.minSelect).map((g) => g.id)
    return groupIds.length > 0 ? [{ outletId, groupIds }] : []
  })
}
