import type { Prisma } from "@repo/db"

/*
 * Why an outlet is suspended: the suspension records the Go backend keeps
 * (merchant PLAN I-4). Outlet.status says that it is; a COMPLIANCE record says
 * a document requirement is why.
 */

/** The records still open at `now`. */
export const openSuspensions = (now: Date) => ({
  where : { liftedAt: null, OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
  select: { source: true },
}) satisfies Prisma.Outlet$suspensionsArgs

export const SUSPENDED_BY_COMPLIANCE = {
  status     : "SUSPENDED",
  suspensions: { some: { source: "COMPLIANCE", liftedAt: null } },
} satisfies Prisma.OutletWhereInput

/** Replaces the loaded records by the one thing the pages show of them. */
export function withSuspension<T extends { status: string; suspensions: Array<{ source: string }> }>(outlet: T) {
  const { suspensions, ...rest } = outlet
  return { ...rest, suspendedByCompliance: outlet.status === "SUSPENDED" && suspensions.some((s) => s.source === "COMPLIANCE") }
}
