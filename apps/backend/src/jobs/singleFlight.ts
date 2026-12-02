import { prisma } from "@repo/db"
import { logger } from "@/lib/pino/logger"

const log = logger.child({ module: "single-flight" })

/** Longest a tick may hold its lock. Every job today finishes in seconds. */
const MAX_TICK_MS = 15 * 60 * 1000

/*
 * Runs one tick of a scheduled job in at most ONE process at a time.
 *
 * node-cron fires in every backend process — two Express replicas, or Express
 * and Go during a cutover, would each run every job. The tick takes a Postgres
 * transaction-scoped advisory lock keyed on `job:<name>`; a process that cannot
 * get it skips the tick. The lock lives on one pooled connection whose
 * transaction stays open while the body runs on others, and is released when
 * that transaction ends — including when a crashed process drops its connection.
 *
 * Any other implementation (the Go backend) must derive the same key:
 * `pg_try_advisory_xact_lock(hashtext('job:<name>'))`.
 *
 * Returns whether this process ran the tick. Never throws: a cron callback's
 * rejection would surface as an unhandled rejection, so failures are logged.
 */
export async function runSingleFlight(jobName: string, body: () => Promise<void>): Promise<boolean> {
  try {
    return await prisma.$transaction(
      async (tx) => {
        const [row] = await tx.$queryRaw<{ locked: boolean }[]>`
          SELECT pg_try_advisory_xact_lock(hashtext(${`job:${jobName}`})) AS locked`
        if (!row?.locked) {
          log.info({ job: jobName }, "Tick skipped: another process holds the lock")
          return false
        }
        await body()
        return true
      },
      { timeout: MAX_TICK_MS, maxWait: 10_000 },
    )
  } catch (err) {
    log.error({ err, job: jobName }, "Tick failed outside the job body")
    return false
  }
}
