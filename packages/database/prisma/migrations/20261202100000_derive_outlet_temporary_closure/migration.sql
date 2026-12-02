-- Temporary closure is derived from "temporarilyClosedUntil" (closed while it
-- is in the future); the stored flag is dropped.
--
-- The flag could only be cleared by a cron that was never registered, so a
-- closure never ended by itself: an outlet closed "until 17:00" stayed hidden
-- from customers until the merchant reopened it by hand. Every write path set
-- the flag and the timestamp together, so the timestamp alone carries the
-- state. Rows that were stuck (flag true, time passed) become open, which is
-- the fix. See apps/backend/src/lib/outlet/temporaryClosure.ts.
ALTER TABLE "Outlet" DROP COLUMN "isTemporarilyClosed";
