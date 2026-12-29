-- ════════════════════════════════════════════════════════════════════════════
-- READ-ONLY AUDIT — dishes that pass the dish-level visibility rule while an
-- attached option group is FLAGGED or sent back (MANUALLY_REJECTED).
--
-- Phase 9 makes this state impossible to CREATE (a blocking group flags every
-- dish using it; a dish cannot be approved while one blocks it). Rows written
-- before Phase 9 — chiefly a dish approved while its group was flagged — stay
-- as they are until something re-evaluates them. This query finds them.
--
-- What a row MEANS depends on which backend is running:
--   BEFORE the Phase 10 deploy  the dish is SHOWN with a choice silently
--     missing: the storefront drops the non-cleared group and the cart does
--     not filter groups at all — if the group is required, every order fails.
--   AFTER it  SELLABLE_MENU_ITEM_WHERE also refuses any dish with a blocking
--     group (the read-side guard), so customers no longer see these dishes.
--     The rows are still WRONG: the ERP and the merchant read the dish as
--     approved while customers cannot see it, and nothing in either queue
--     says why. Remediate them either way.
--
-- ── What each part transcribes (keep in step if those change) ──────────────
--   (Express's own copy, meals/lib/visibility.ts, ended with menu Part 3: the
--   names SELLABLE_* below are its; the rule is the Go backend's.)
--   visible_items      SELLABLE_MENU_ITEM_WHERE WITHOUT its modifierGroups
--                      clause — the dish's own verdict
--   blocking_links     the modifierGroups clause of the same rule (Go backend:
--                      catalogue/internal/store/queries/sellable.sql)
--                      (= NOT in CUSTOMER_VISIBLE_REVIEW_STATUSES)
--   listing_outlets    SELLABLE_MEAL_WHERE + the stored part of what the Go
--                      backend asks of an outlet that may trade (merchant/internal/trading)
--
-- ── Population ─────────────────────────────────────────────────────────────
--   ROWS: one per (dish, blocking group) for every dish whose OWN status would
--   show it — whether or not any outlet lists it. Nothing about outlets
--   removes a row.
--
--   outlets_listing_upper_bound — outlets whose listing the dish is in (before
--   the Phase 10 deploy: where customers SEE it; after: where it would be
--   but for the read-side guard). Every customer read (storefront, meal page,
--   city and nearby feeds, cart) admits an outlet only when the Go backend says
--   it may trade. What it asks of Geography is omitted here, and only ever
--   REMOVES outlets, so this is an upper bound. Listed ≠ orderable: a dish 86'd at an
--   outlet (Meal.isAvailable = false) is still listed greyed out, so it is
--   counted; opening hours and availability affect ordering, not this.
--
--   live_outlet_rows — every live (Meal, Outlet) pairing in any outlet state.
--   The latent exposure: where the dish appears the moment an outlet reopens,
--   is cleared, or is reinstated, with no change to the dish or the group.
--
-- ── Running it safely (never with write credentials) ───────────────────────
--   Prefer a read replica, or a role holding SELECT only. Then:
--     psql "$READONLY_DATABASE_URL" -v ON_ERROR_STOP=1 \
--       -c "BEGIN TRANSACTION READ ONLY" \
--       -c "SET LOCAL statement_timeout = '60s'" \
--       -f apps/backend/scripts/audit/meal-blocked-option-groups.sql \
--       -c "ROLLBACK"
--   Run it BEFORE deploying to size the problem, and AFTER deploying (old code
--   can still create rows until the deploy) — act on the second.
--
-- ── Reading the result ─────────────────────────────────────────────────────
--   0 rows                    the invariant holds.
--   outlets_listing > 0       before the deploy: customers see it now — fix
--                             first. After: hidden by the guard, still wrong.
--   listing = 0, live > 0     latent — listed when an outlet becomes sellable.
--   group_used_by_dishes > 1  shared group — resolve it ONCE, at the group.
--   dish_status MANUALLY_APPROVED  almost always an approval given before
--                             Phase 9 refused approving a dish over a blocked
--                             group.
--
-- ── Remediation — the Go backend's docs/catalogue.md; never hand-write UPDATEs
--   Resolve each GROUP through the ERP (/meals/options): approve it or send it
--   back. Both are audited, notify the merchant and
--   re-evaluate every dish sharing the group in one transaction. Re-run until
--   0 rows.
-- ════════════════════════════════════════════════════════════════════════════
WITH blocking_links AS (
  SELECT l."menuItemId",
         g.id                AS group_id,
         g.name              AS group_name,
         g."reviewStatus"    AS group_status,
         g."flagReasons"     AS group_flag_reasons,
         g."rejectionReason" AS group_rejection_reason,
         g."reviewedAt"      AS group_reviewed_at,
         (SELECT count(*)
            FROM "MenuItemModifierGroup" x
            JOIN "MenuItem" xm ON xm.id = x."menuItemId" AND xm."deletedAt" IS NULL
           WHERE x."groupId" = g.id)                        AS group_used_by_dishes
    FROM "MenuItemModifierGroup" l
    JOIN "ModifierGroup" g ON g.id = l."groupId"
   WHERE g."deletedAt" IS NULL
     AND g."reviewStatus" IN ('FLAGGED', 'MANUALLY_REJECTED')
),
visible_items AS (
  SELECT mi.*
    FROM "MenuItem" mi
   WHERE mi."deletedAt" IS NULL
     AND mi."status" = 'ACTIVE'
     AND mi."adminStatus" = 'ACTIVE'
     AND mi."reviewStatus" IN ('AUTO_APPROVED', 'MANUALLY_APPROVED')
),
listing_outlets AS (
  SELECT m."menuItemId", count(DISTINCT o.id) AS n
    FROM "Meal" m
    JOIN "Outlet" o         ON o.id = m."outletId"
    JOIN "MerchantAccount" v  ON v.id = o."merchantId"
    JOIN "MerchantProfile" vp ON vp."merchantAccountId" = v.id
   WHERE m."deletedAt" IS NULL
     AND m."adminStatus" = 'ACTIVE'
     AND o."deletedAt" IS NULL
     AND o."status" = 'ACTIVE'
     AND o."clearanceStatus" = 'CLEARED'
     AND o."reviewStatus" IN ('AUTO_APPROVED', 'MANUALLY_APPROVED')
     AND v."deletedAt" IS NULL
     AND v.status = 'ACTIVE'
     AND vp."reviewStatus" IN ('AUTO_APPROVED', 'MANUALLY_APPROVED')
   GROUP BY m."menuItemId"
),
live_rows AS (
  SELECT m."menuItemId", count(DISTINCT o.id) AS n
    FROM "Meal" m
    JOIN "Outlet" o ON o.id = m."outletId"
   WHERE m."deletedAt" IS NULL
     AND o."deletedAt" IS NULL
   GROUP BY m."menuItemId"
)
SELECT v."countryId"            AS country_id,
       v.id                     AS merchant_id,
       v."legalBusinessName"    AS merchant,
       vi.id                    AS menu_item_id,
       vi.name                  AS dish,
       vi."reviewStatus"        AS dish_status,
       vi."flagReasons"         AS dish_flag_reasons,
       vi."reviewedAt"          AS dish_reviewed_at,
       vi."reviewedByAdminId"   AS dish_reviewed_by,
       bl.group_id, bl.group_name, bl.group_status,
       bl.group_flag_reasons, bl.group_rejection_reason, bl.group_reviewed_at,
       bl.group_used_by_dishes,
       COALESCE(lo.n, 0)        AS outlets_listing_upper_bound,
       COALESCE(lr.n, 0)        AS live_outlet_rows
  FROM visible_items vi
  JOIN blocking_links bl     ON bl."menuItemId" = vi.id
  JOIN "MerchantAccount" v     ON v.id = vi."merchantId"
  LEFT JOIN listing_outlets lo ON lo."menuItemId" = vi.id
  LEFT JOIN live_rows lr     ON lr."menuItemId" = vi.id
 ORDER BY outlets_listing_upper_bound DESC, live_outlet_rows DESC,
          v."countryId", bl.group_id, vi.name;
