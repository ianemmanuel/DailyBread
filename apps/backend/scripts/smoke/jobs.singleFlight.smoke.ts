/*
 * Scheduled-job ticks are single-flight, against the real Postgres.
 *
 *   pnpm dlx tsx --env-file=.env scripts/smoke/jobs.singleFlight.smoke.ts
 *
 * Two overlapping ticks of the same job stand in for two backend processes
 * (or Express and Go during a cutover): exactly one body runs. A different job
 * is not blocked, and the lock is gone the moment the tick ends. Writes no rows.
 */
import { prisma } from "@repo/db"
import { runSingleFlight } from "@/jobs/singleFlight"

let passed = 0
let failed = 0
function check(label: string, condition: boolean, detail?: unknown) {
  if (condition) { passed++; console.log(`  ok    ${label}`) }
  else { failed++; console.error(`  FAIL  ${label}`, detail ?? "") }
}

const JOB = "zz-smoke-single-flight"

async function main() {
  console.log("\n── single-flight jobs smoke ──────────────────────────────────\n")

  let release!: () => void
  const held = new Promise<void>((resolve) => { release = resolve })
  let entered!: () => void
  const firstEntered = new Promise<void>((resolve) => { entered = resolve })
  let bodies = 0

  const first = runSingleFlight(JOB, async () => { bodies++; entered(); await held })
  await firstEntered

  let secondRan = false
  const second = await runSingleFlight(JOB, async () => { secondRan = true })
  check("an overlapping tick of the same job is skipped", second === false && !secondRan, { second, secondRan })

  let otherRan = false
  const other = await runSingleFlight(`${JOB}-other`, async () => { otherRan = true })
  check("…while a different job runs normally", other === true && otherRan, { other, otherRan })

  release()
  check("the holder's tick ran exactly once", (await first) === true && bodies === 1, { bodies })

  let thirdRan = false
  const third = await runSingleFlight(JOB, async () => { thirdRan = true })
  check("the lock is released when the tick ends — the next tick runs", third === true && thirdRan, { third, thirdRan })

  const failing = await runSingleFlight(`${JOB}-throws`, async () => { throw new Error("boom") })
  check("a body that throws is reported as not run, never rethrown", failing === false)
  const afterThrow = await runSingleFlight(`${JOB}-throws`, async () => {})
  check("…and its lock was released by the rollback", afterThrow === true)

  console.log(`\n  ${passed} passed, ${failed} failed\n`)
  if (failed > 0) process.exitCode = 1
}

main()
  .catch((err) => { console.error(err); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())
