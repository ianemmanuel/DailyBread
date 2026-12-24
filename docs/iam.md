# IAM — admin identity contract (ERP ↔ Go backend)

Module reference for admin identity as the ERP sees it. The authorization model every module follows (Clerk identity, the admin RBAC model, scope tiers, effective permissions) stays in `../CLAUDE.md` § *Identity, authentication and RBAC*. The Go implementation is described in `../../backend/docs/iam.md`; decisions in Go ADR-0002; history in `architecture/PROGRESS.md`.

## Who serves what

Admin identity is served by the Go backend and routed by the gateway: `/admin/v1/users*`, `/admin/v1/merchant-reviewers*`, the admin Clerk webhook and the super-admin bootstrap. The Go package is `backend/internal/modules/iam/internal/realms/admin/identity`, with its rules in `policy.go`. The 8F-2 cutover also moved the merchant and customer webhooks, first-request provisioning and `lastSeenAt` to Go.

Express has **no** admin identity code. It writes none of the identity tables or the catalog, which `admin-identity-writes.guard.test.ts` checks. It keeps only the scope rule its audit log needs (`admin/lib/scope/admins-in-scope.ts`). The rules below are the contract the ERP relies on; change them in Go.

## Delegation policy

There is **no administrator hierarchy beyond scope containment**: same role or same tier never refuses an otherwise authorized action. Every mutation takes only the actor's id and re-reads the actor in its transaction. Authority is EFFECTIVE keys.

- **Provisioning / lifecycle:** create, invite, role, scope, suspend, reinstate, reactivate, deactivate and availability, each with its own `admin_users:*` key.
  - The actor is GLOBAL or COUNTRY, and the target is inside the actor's scope (`targetInScope`, inclusive).
  - **Never yourself** (`SELF_ACTION_FORBIDDEN`, which covers self-suspension and self-deactivation), and never a super_admin.
  - The scope is always explicit (`SCOPE_REQUIRED`) and never broader than the actor's.
  - **Creating an admin grants nothing** (`PERMISSIONS_NOT_GRANTABLE_AT_PROVISIONING`).
  - Status changes are conditional on the status they were decided against (`STATUS_CHANGED`).
  - Suspension freezes grants, and deactivation deletes them. **Reactivation** (deactivated → pending, no grants, no identity link, new invitation) is the only way back.
- **Ordinary delegation** (`PUT /users/:id/permissions`, `admin_users:permissions:manage`): **permission ownership**. Every key added *or removed* must be:
  - one the actor effectively holds;
  - inside the target role's current pool;
  - for a target whose role the actor may manage (the same role, or a pool that covers it, which only super_admin's does);
  - inside the actor's scope.

  This key is ceiling-only in the `merchant_ops` and `finance` pools (a designated lead).
- **Recovery / bootstrap** (`PUT /users/:id/permissions/recovery`, `admin_users:permissions:recover`; the mode is the URL's, never a body field): any key of the target role's pool, held or not, for a department's first lead or a lost one.
  - Still bounded by scope and pool. Never yourself, never super_admin.
  - **Never a role whose pool can hold the recovery key** (`RECOVERY_ROLE_PROTECTED`), so recovery cannot mint recoverers.
  - Ceiling-only in the identity pool, and granted individually.
- **A scope change or a role change clears every grant**, in one transaction with its audit row (`NO_CHANGE` if unchanged).
- Assignment writes take optimistic locks on BOTH the actor's and the target's `updatedAt` (`CONCURRENT_MODIFICATION`), with audit rows written inside the transaction. Assignment routes refuse each other's fields (`UNSUPPORTED_FIELD`).
- **The ERP renders what the server computes:**
  - `GET /users/:id` returns `capabilities` (computed by the mutation checks themselves) and `isSelf`.
  - `GET /users/:id/permission-options` returns the allowed and movable keys per mode (`assignmentOptions`, pinned to the write by an agreement test).
  - `GET /users/delegable` lists whom a lead may assign to.
- Reads and writes share ONE geographic rule: `targetInScope`, with SQL form `adminsInScopeWhere` (AND-combined; Express's copy is `admin/lib/scope/admins-in-scope.ts`). Out of scope is 404. `scripts/audit/verify-admin-scope-queries.ts` checks that Express's two forms agree on real rows.

## Identity directory (ERP `/identity`)

- `GET /admin/v1/users` returns rows **and `statusCounts`**, both built on `adminsInScopeWhere(actorScope)`.
  - `statusCounts` is the viewer's **whole scoped population**. It ignores filters, so the summary stays stable while the table narrows; `total` is their sum.
  - Filters (`status`, `roleId`, `countryId`, `search`) only narrow inside scope. An unknown status is `400 INVALID_STATUS_FILTER`; malformed paging falls back.
  - An invalid scope gives no rows and all counts zero.
- **`createdById` ≠ `invitationSentById`.**
  - `createdById` is who created the record.
  - `invitationSentById` is who sent the **latest** invitation. It is set with `invitationSentAt` and cleared with it on reactivation, and backfilled only from `admin_user.invited` audit rows.
  - Never display the creator as the inviter. A sent invitation with no recorded sender (e.g. from the super-admin CLI) reads "Not recorded".
- **ERP pages:**
  - The directory is `/identity`, and one details page `/identity/[id]` serves every status.
  - Every old `/identity/manage[/...]` URL (including `/[id]/review`) redirects through one catch-all, keeping list filters.
  - **Account actions live only on the details page**; the table's row menu just links there.
  - Lifecycle actions (`components/identity/lifecycle/`) share one config, hook and AlertDialog. A dialog closes only after the backend accepts.
  - Permissions are edited in a Dialog on the details page (`permissions/PermissionEditor.tsx`).
  - `/identity/permissions[/:id]` stays for department leads who hold `permissions:manage` but not `profiles:read`. `/identity` sends them (and create-only admins) to the page they can use.
- **Pending permission setup** (`AdminPermissionSetup`, one row per account, PK `adminUserId`; ERP `/identity/setup`):
  - Opened in the invitation's transaction, only after Clerk accepted the invitation and only if the account holds no grants (idempotent: `createMany skipDuplicates`).
  - Completed by the first non-empty grant.
  - Reopened when a role or scope change clears an invited account's grants.
  - Cancelled on deactivation, and deleted on reactivation.
  - Acceptance never touches it, and nothing is granted automatically. Transitions live in the Go identity package, always inside the causing write's transaction.
- **Who sees a setup is never stored.** The Go identity package (pure) classifies each pending row per viewer from live authority via `assignmentOptions`:
  - `department`: same role + management key + placement. A GLOBAL target's GLOBAL leads; a COUNTRY/MARKET target's COUNTRY leads in that country.
  - `recovery`.
  - `oversight`: reach without being the normal audience (a GLOBAL lead over lower tiers, super_admin).

  The nav count (`attention`) is department rows, plus recovery and super-admin rows only when no department delegate currently exists. MARKET admins never see setups. The SQL pre-filter is `adminsInScopeWhere`, so nothing out of scope reaches rows or counts.
- **Permission saves carry `expectedGrants`** (the editor's baseline).
  - A mismatch is `409 PERMISSION_SETUP_COMPLETED` (someone completed the setup) or `PERMISSIONS_CHANGED`, checked after authorization.
  - Every permission save, in either mode, goes through a written-out review (`PermissionReview`: readable name, description and key for each addition and removal) before it is sent.
  - Editors key on the server's grants, so "Load latest" remounts them. Lifecycle refusals with 403/409 call `router.refresh()`.
- **Clerk refuses a second pending invitation** (`duplicate_record`, a 502 here), and it can hold a pending record its list API never returns.
  - The Go invite therefore creates with `ignoreExisting: true`, then revokes every *other* pending invitation for that exact address (send = resend, one live link).
  - Clerk errors carry their reason in `err.errors[].longMessage`; `err.message` is only the HTTP status text.
- The sidebar count is read uncached in the dashboard layout (`lib/identity/pending-setups.ts` → `NavIndicatorsProvider`) and refreshes with `router.refresh()`. No polling.
- **Editing an account is `/identity/[id]/update`** (SSR). It has three parts, each saved on its own:
  - profile: `PATCH /users/:id/profile`, key `admin_users:profiles:update`, identity pool only;
  - role + scope as ONE request: `PUT /users/:id/assignment`, `roles:assign`. The pair is validated together, grants are cleared once, the setup is reopened, and one audit row is written;
  - the permission editor.

  Both edits are provisioning authority (same rules as create) and send `expectedUpdatedAt`, giving `409 ACCOUNT_CHANGED` when stale. **The email is never editable** (`EMAIL_NOT_EDITABLE`): a wrong address means deactivate + create. The details page shows "Edit account" from `capabilities.editProfile || changeRole`; it no longer edits role or scope inline. The single-field `/role` and `/scopes` backend routes remain for API callers.
- The directory's country column and filter are for GLOBAL viewers only.
- `UserStatusBadge` is the one status pill: tinted, ringed, with a coloured dot that pulses while an invitation awaits acceptance (`size="md"` adds an icon). There are no global `status-*` classes.
