# Freemium user and role access (#139)

## Product contract

All functions are commercially available during freemium. Subscription plans and expiry do not grant or deny access. Access requires a verified identity, active company membership, the requested company/location scope and explicit function/action permission. Role names are display text. Company administrators may delegate only permissions and scope they possess; only platform superusers administer global principals and companies. The final active superuser cannot be removed.

## Current candidate

- `access/policy.ts` validates the permission catalogue, principals, companies, roles and memberships. Company bindings uniquely reference native Orderfly brands and Opsfly organizations. Null location scope means all locations in one company; an empty list never grants unrestricted access.
- `access/authority.ts` stores policy in the existing browser-denied `platformAdminControl/access-v1` document. Policy and immutable audit events commit in one Firestore transaction. Revision checks prevent lost updates. Maximums are 500 records per collection and 750 KB. Explicit initialization accepts only the runtime-configured verified Opsfly owner and never resets a populated authority; that bootstrap identity does not override later grants.
- Native identities are namespaced hashes of provider and immutable subject, including organization for Opsfly employees. `enroll` verifies an existing native account and atomically adds its central principal and company membership. It preserves create authorization on idempotent retries and rechecks current grants. Existing inactive principals cannot be reactivated through enrollment. Native login creation and linking two provider accounts to one person are not implemented.
- `/api/integrations/mpanel/access` authenticates the fixed Opsfly machine bridge and its strict actor envelope. `initialize`, `list`, `check`, `checkNative`, `session`, `nativeGrants`, `enroll` and revision/request-ID checked `change` are validated commands. Browser actor injection and unknown commands deny. Opsfly targets are verified by the authenticated bridge; Firebase targets must exist and be active in Firebase Auth.
- The paired mPanel editor creates companies/roles and enrolls or edits/deactivates existing users, using native directory selectors and mobile dialogs. Only superusers see the Firebase directory. Delegated native Opsfly directory reads require company-wide member-view permission. Listings never initialize or grant access automatically. The new screen does not contain subscriptions.
- `/admin-login` and `/api/admin/session` establish an HTTP-only session only after same-origin verification, a fresh revoked-checked Firebase ID token and current central Orderfly access. Every runtime guard verifies the session cookie with revocation checking. `getSuperadminUserContext` reads the verified Firebase account, never the first directory record.
- Legacy global `hasPermission` moved to a server-only module and now requires a current central superuser. Its shared client catalogue contains no always-allow implementation. This is a global administration guard; company operations require explicit native scope.

## Runtime integration status

| Surface | Candidate behavior |
| --- | --- |
| Orderfly order list | Queries are restricted to granted brands and native-owned locations. |
| Orderfly order detail | Checks `orderfly.orders:view` for the stored brand/location before returning the detail. |
| Orderfly order status | Checks `orderfly.orders:edit`; transaction rejects changed ownership and preserves payment requirements. |
| Orderfly websites | Legacy Brand Website and Orderfly Website marketing editors are retired. Native storefront overview requires scoped `orderfly.website:view`; games still use website permissions. Marketing compatibility redirects and platform cookie settings require platform-superuser access. |
| Orderfly existing global permission checks/API helpers | Require verified central superuser instead of an always-allow placeholder. |
| Opsfly shared customer API | Uses current company-wide `opsfly.customers:view`, or `edit` for backfill, after native session and active organization verification. Native admin role alone is insufficient. |
| Orderfly products | Scoped create/edit/delete/copy/reorder and list/detail. Writes recheck current policy, old ownership and resulting ownership in the same transaction. Legacy product mutations delegate to these actions. |
| Orderfly discounts and customers | Current company/location guards on list/detail/create/edit/delete. Customer records require company-wide scope. Customer creation uses a bounded authorized brand selector with visible load/save failures. |
| Orderfly settings and payment credentials | Global settings require a current superuser. Private Stripe keys are internal server-only helpers; the public action returns only the publishable key. |
| Orderfly navigation | Sidebar entries use the verified session permission set; each server operation still performs its own check. |
| Public product lookup | The native location determines the brand. Only active, non-test menu fields for that brand/location are returned; lookup without a location requires authenticated catalogue access. |
| Opsfly booking and notifications | Every known action selects an explicit current permission before business I/O. Booking uses the native resolved location; notifications require company-wide `platform.notifications` rights. |
| Other Orderfly/Opsfly protected operations | Migration and full entrypoint audit remain incomplete. |

`nativeGrants` returns explicit native tenants and permitted location lists, never an all-tenant wildcard. Native location ownership is checked independently of catalogue mappings. Public storefront/checkout helpers and worker credentials remain separate from employee authority; mixed public/admin files must be classified at operation level before applying guards.

## Remaining release blockers

This is an **incomplete paired draft, not an activated RBAC release**. The following are required before issue completion:

1. Complete the protected API/Server Action and Opsfly operation inventory and migrate all remaining operations, query scopes, database RPCs and navigation to current authority. Menus/layouts alone do not protect direct calls.
2. Finish user onboarding and native account provisioning/binding, delegated administration UX, and the broader company/location access scenarios.
3. Review Firestore data rules and all native client write paths together. The existing protected authority collections do not imply that the legacy business database has been secured.
4. Preserve the independently released Opsfly #281 inventory notification work during branch integration.
5. Complete affected browser tests, full paired type/contract/R3 preflight, independent exact-head review and acceptance. Then perform controlled bootstrap and coordinated deployment with live allow/deny verification. No production initialization or write has been performed by this development work.

## Verification

`tests/unit/freemium-access.cjs` and `access-authority.cjs` cover scope, revocation, delegation, last-superuser invariants, namespace isolation, native mapping, concurrent revisions, explicit bootstrap, enrollment and verified cookies. `order-access.cjs` executes the actual order query/status code with external I/O replaced, including denied edits and ownership changes during a transaction. `admin-session.cjs` verifies current central authorization, caller identity, fresh login, origin rejection and HTTP-only cookies. Existing brand/location and legacy catalogue regression fixtures keep their original assertions and replace the relocated permission I/O boundary.

The paired Opsfly browser tests exercise company, role, membership and error flows on desktop/mobile. Customer handler tests use the real central decision adapter and fixture business queries. These are development tests, not deployment proof. The draft must remain unmerged until every release blocker is resolved.

## Additional implementation checkpoint (2026-09-14)

The candidate remains incomplete and must not be activated. New focused verification: 89 policy/authority/scoped-data/product/menu/discount/settings/navigation tests and 18 actual-component browser tests passed (the browser suite includes customer creation at widths 390 and 1280 and the existing product image/retry cases). The unchanged order/session/website/legacy policy group also passed, and `npm run typecheck` passed.

The broader checkout selection has 94 passes and two failures: the cart-restoration unavailable-topping-group case and the webhook atomic-retry fixture. Both failures reproduce on the untouched starting commit `d8f4ee77bee451117adcb3995fb21b759446521f`. They have not been skipped, weakened or counted as green. The Opsfly paired gate additionally cannot resolve its required npm dependency in this environment (`Connection refused` from registry.npmjs.org). Full exact-head preflight, independent review and live verification therefore have no passing evidence.

Remaining implementation is substantial: HR/PIN and employee self-service, production/inventory/procurement and privileged SQL RPCs, remaining Orderfly catalogue/loyalty/feedback/billing/analytics/legacy client write paths, native account creation/linking and full delegated navigation still require migration. This checkpoint is not evidence that the whole access module is finished.


## Continuation checkpoint, 2026-09-14 (not released)

Feedback now derives current permissions and company scope from the transactional central authority after revoked-checked Firebase authentication. Historical environment grants and the dummy-data bypass no longer authorize access. Global feedback question versions still require a platform superuser; full-company feedback aggregates deliberately reject location-only grants. The real central authority is exercised by the updated feedback fixtures: 68 tests pass. Global loyalty settings mutations now require a current platform superuser. Its nonsecret scoring reads remain available to existing checkout/integration callers.

Categories and legacy topping/group actions use native-location catalogue guards. Records without brandId are resolved through every native location; a supplied primary brand never establishes ownership. Create/edit/delete/reorder check current central policy; mutations cover stored and resulting scope in the same transaction. Group cascades authorize every child before any delete, and reducing a group scope cannot orphan its toppings. Public category/topping lookups require an active native location and return finite menu fields. Ten scoped/location-catalogue tests pass; broader browser acceptance is still required.

The permission catalogue includes separate own-time/schedule/training/checklist features and explicit deletion rights for time/production/inventory/procurement. Paired Opsfly labels these in mPanel. These additions do not assign any production user rights. TypeScript checks pass at this checkpoint.

The paired module is still incomplete. Remaining blockers include the other Orderfly catalogue/analytics/billing/legacy-client paths, complete delegated navigation, native account provisioning/linking, native Opsfly SQL and profile/document integration, full preflight and independent review. No bootstrap, production change, merge or deployment is claimed.

The private order-detail loader lives in a server-only library rather than a Next.js page export. The public feedback form reads its order internally after resolving the invitation, preserves customer/completion/brand/location validation, and exposes only the existing finite feedback context. It does not call the administrative order permission gate.

Native permission discovery now evaluates one product, native tenant and location scope against the current policy in a read-only transaction. It never uses a union across company memberships. The paired employee portal consumes this command for current company-wide module descriptors. Tests cover location restrictions, unlinked tenants and immediate membership revocation. This completes that discovery path but does not resolve the remaining release blockers above.

Combo CRUD/list/detail now uses current catalogue rights and native company/location scope. Writes authorize the stored and resulting record in one transaction and re-read selected product brand ownership before commit. The editor product/category selectors are scoped, and legacy combo actions delegate to these canonical actions. Existing public active-combo lookup remains on the public storefront path. Blank-image create/reopen/edit regressions and rejected access are covered; broader end-to-end acceptance remains pending.

Upsell administration and its legacy alias now use the same current catalogue scope guards for list/detail/create/edit/delete and editor lookups. Transactional updates preserve current view/conversion counters instead of overwriting concurrent events with a previously read value. Public recommendations and conversion telemetry retain their public paths; the recommendation API still projects display-only fields and checks the native location. Thirty form/order-flow tests pass, including denied administration and public recommendation cases.

## Runtime completion checkpoint (2026-09-14, not deployed)

Standard-discount administration now checks current discount permissions and stored/resulting native scope in the same transaction. Product/category ownership is re-read inside the write transaction. Analytics event and purchase queries use authorized tenant/location predicates; the sales dashboard and filters use the same native catalog. Shared allergen/food dictionaries, QA operations, debugging data, native tenant deletion and user-directory reads require the current platform superuser. Legacy duplicate actions delegate to the canonical guarded implementation. Billing detail and portal creation check the brand's billing permission; Stripe portal creation uses the server-only secret key.

Native identity management now checks every target membership before credentials, login-email or activation changes. Company administrators cannot take over a stronger account. Active platform memberships must be removed centrally before native deactivation, so simultaneous native disables cannot bypass atomic last-superuser protection.

The server-only Firestore compatibility adapter moves the remaining modular SDK calls in checkout, consent, settings and QA onto Admin SDK without changing checkout's ownership, reservation or idempotency contracts. `firestore.access.rules` is the proposed final deny-all browser policy; public storefront/checkout access goes through its validated server handlers. The emulator suite covers anonymous, authenticated and forged-admin-claim access to business collections and descendants, plus trusted server operations. This rules file is not deployment evidence and must not be installed before the server migration is deployed and verified.

Validation is in progress. The broader legacy unit selection was stopped because it includes browser/long-running tests without the configured browser launcher; its partial failures are not claimed green. The targeted checkout and authority suites remain the relevant verification for this checkpoint. Remaining release work includes the complete UI/scope audit, SQL migration validation, exact-head preflight/review, coordinated activation and live allow/deny verification. Native account provisioning and identity linking have not been implemented by this checkpoint.

## Current authority follow-up (2026-09-14)

Diagnostic API handlers now require current central superuser authority before data access. Marketing administration uses the same current authority. The legacy mPanel bridge verifies the configured owner's current active central session once initialization exists; only an uninitialized authority allows the explicit pre-bootstrap owner path. Diagnostic and legacy revocation tests pass (59 selected tests).

Checkout reservation and cancellation now use the server-only Admin adapter as well, preserving reservation scope, atomic counters and paid-order protection. Typechecking passes; focused reservation selection has 38 passes and the same two baseline cart/legacy-webhook fixture failures already recorded above. They are visible and have not been weakened.

Onboarding for this issue means enrolling verified existing native identities, including employees created through the existing HR form. Cross-provider account linking and a separate native-login provisioning product were not part of the issue acceptance and are not release prerequisites. The actual outstanding gates remain full runtime/UI audit, SQL validation, exact-head preflight/review and coordinated deployment with trusted owner bootstrap and live allow/deny verification.

Brand/location selector lists now require a current verified session and independently evaluated native scopes for every contributing feature. Non-superusers receive finite display metadata, with each location checked against its native brand. Revoked per-feature grants disappear; authority outages remain errors. Sixteen selector/native-identity regression tests and typechecking pass. Public single-record getters still require the remaining finite-field projection audit before a complete entrypoint audit can be claimed.

The paired local Core run has 12 passes and six network failures (ERR_EMPTY_RESPONSE on live Esmeralda entrypoints / unavailable live endpoints). Those checks remain enabled. Neither these results nor draft workflow bookkeeping are full-preflight evidence.

Public brand and location lookup projections are now explicit allowlists. Owner identity, subscription binding and arbitrary integration fields are excluded. The private brand editor uses a separate current-superuser lookup; its authorization runs before reading the database. Eighteen native selector, privacy, identity and legacy editing regressions pass, and typechecking passes. This resolves the public single-record projection item above. The paired candidate is proceeding through full engineering gates; deployment and live authority activation remain separate and unproven until completed.

The brand browser fixture now loads the private editor lookup used by the real edit page, rather than the newly redacted public lookup. All nine actual-form browser regressions pass, including stale-deployment recovery, explicit retries, storage failure, immutable identity and native owner selection. No form validation or recovery assertion was removed. The production build also passes with the public/private lookup separation.

### Coordinated release procedure

Use the approved main commits for both repositories. Confirm the existing App Hosting/Supabase owner organization, owner employee, enabled flag and shared bridge secret match; these values are runtime configuration, not a first-user fallback. Keep the existing owner authenticated for explicit initialization.

1. Release the Orderfly server migration through its existing App Hosting main-branch route. Verify the deployed server version before changing browser database rules.
2. Deploy the mPanel/platform-admin bridge and UI from the paired reviewed Opsfly merge. The configured owner explicitly initializes People & Access and creates/assigns the intended company roles to verified native users. Do not fabricate an owner login or seed arbitrary users as administrators.
3. Apply the reviewed central SQL actor-guard migration and deploy every changed authorization consumer plus UI dependencies, including the employee portal's historical `timeclock-ui` alias. Verify active-actor/tenant checks, RPC ACLs and native login behavior.
4. Publish the tested browser-denial rules specifically to the **data project**, using `firebase deploy --config firebase.access.json --only firestore:rules --project orderfly-39325` through an authenticated Firebase operator, or with the approval-gated GitHub workflow **Firestore rules** ([firestore-operations.md](firestore-operations.md)), which publishes the same file. This standalone configuration does not target App Hosting or the image bucket. Confirm server checkout/consent/reservations continue to work and direct browser business reads/writes are denied.
5. Record matching deployment evidence and run the paired read-only `@issue-279-live` test with the existing authenticated owner's session. Keep credentials out of issue comments, repository files and trace attachments. Missing operator access, owner authentication or a failed gate leaves release verification incomplete; merge alone is not deployment proof.

### Independent review corrections (2026-09-14)

Review of `6f7f375569ba0fbe8159a272073bd4465feded04` found two blocking residual surfaces: the actual storefront data loaders still serialized full native documents, and the catalog repair preview lacked current authorization. All three loaders in `lib/data/brand-location.ts` now use public projections, with new cache namespaces to prevent cached private records surviving deployment. Both catalog repair methods require the same current platform-superuser API guard as the other diagnostics; POST retains its additional operator token. Executable tests cover actual loaders, serialized combined props, and rejection before database access. No release or activation is claimed by this correction.


### Projection consumer audit after second review

The second independent review of `6fab0378c0b3b0623c00235255d15e5f23d384ee` confirmed the privacy and diagnostic fixes, but found a tracking regression: the public brand projection omitted Google Ads conversion ID/purchase label and Meta pixel ID. The complete mounted storefront/checkout/confirmation/review consumer audit found no other required stored-field omissions; location support flags and brandSlug are derived by their existing callers. Only these three public destination identifiers are added. Owner identity remains redacted and subscription bindings, private contact and arbitrary integration fields remain excluded. The existing browser regression now passes the actual public loader result into the real tracking runtime and retains purchase destination, tenant-isolation, attribution privacy and teardown assertions.

## Preserve native employee rights (#141, paired Opsfly #284)

The central permission catalogue adds `opsfly.production_batches` view/create/edit/delete/approve and `opsfly.booking_summary:view`. These are independent grants: none implies `opsfly.production` or `opsfly.booking` administration. Existing roles keep their exact grants. Explicit assignment is required after catalogue deployment; batch operators retain only their existing batch workflow, while production administrators receive both permission families. The own-shift summary remains constrained by the native handler's current-day published-shift and location checks.

The policy unit suite covers the new rights within an allowed location, cross-location rejection, revocation and denial of broader production/booking actions. TypeScript validation remains required. Owner and Esmeralda catalogue initialization is complete; employee migration and coordinated Opsfly runtime/SQL/Firestore-rules release remain separate pending operations, tracked in #139 and Opsfly #279/#284. This correction does not create native login accounts or imply a completed cutover.

## Inventory-count cutover isolation (#141 / Opsfly #284)

The complete employee/admin permission-family audit found one further collision: employee inventory counting shared `opsfly.inventory` with purchased-item administration and unrestricted count detail. The catalogue now adds `opsfly.inventory_count` view/create/edit/approve for the four employee counting operations. Inventory administration retains the original permission family. Neither family implies the other, and only native counting-module holders receive the new employee grants during migration.

The policy fixture covers counting permissions at the allowed location, cross-location rejection and denial of inventory-administration actions. Paired Opsfly fixtures cover all counting actions, administrative create/edit/cancel/detail rejection, revoked counting grants and module-card separation. Production batch, booking summary and the five own-data families retain their existing separate boundaries. The inventory correction must be deployed before the unassigned provisional count role is corrected and assigned; no broad counting-role assignment was made.

## Existing Opsfly login in Orderfly (#146, paired Opsfly #291)

`/superadmin` redirects unauthenticated visitors to `/admin-login`. The default login accepts the existing Opsfly email/name and six-digit PIN; the optional separate Firebase account login remains available. `/api/admin/session` sends credentials only to the fixed existing Esmeralda `timeclock-admin-auth` endpoint. It then introspects the native session and requires the same current central principal to be a superuser or hold an Orderfly permission. Native roles and email matching never assign grants. This closes the earlier excluded native-login gap without creating another account or requiring Firebase Email/Password activation. The native tenant supported by this release is Esmeralda, matching the existing auth endpoint; it is not a generic organization directory.

The signed `__session` cookie is HTTP-only, Secure in production, SameSite=Lax, host-only and expires after at most eight hours. Its domain-separated HMAC uses the existing server-only MPANEL secret. Server expiry is enforced, and every protected request rechecks native expiry/revocation and the active employee/organization, then current central rights. Credentials never enter URLs, local storage, logs or responses to the login form. Same-origin checks protect login/logout. Logout revokes the native session before clearing the cookie; an upstream outage leaves a retryable error. Opsfly display context uses the central identity instead of a Firebase lookup.

Deploy the backward-compatible Opsfly #291 verifier first, then this Orderfly release. No new secret, account, provider, migration or grant is needed. `opsfly-login.cjs` covers signed-cookie tampering/expiry, current native validity, role separation, deny/cleanup, CSRF, throttling, upstream failure and logout. `opsfly-login-browser.cjs` runs the real components and session route with synthetic native auth, covering desktop/mobile success, denial, logout and provider selection; both are CI gates. Typecheck, existing permission tests, build and independent review remain required. After deployment verify owner login and visible Orderfly superuser navigation with the secure browser login; do not publish tokens or inspect browser credentials.

The native session response accepts explicit ISO timezone offsets returned by PostgreSQL, including `+00:00`. Expiry comparison uses the represented instant; tests cover equivalent UTC/nonzero offsets and expired/malformed values.

## Opsfly Finance permission candidate (2026-09-27)

The catalogue includes independent `opsfly.finance:view`, `:create` and `:edit` rights. A company-scoped role must receive these rights explicitly; existing roles are unchanged. Finance reads and writes are additionally checked by the Opsfly `finance-admin` operation map against the verified employee and organization. Supplier creation also requires `opsfly.procurement:create`. mPanel only reveals the Finance launcher after a successful scoped view check. Release the catalogue before enabling Finance and verify a granted and a denied native employee in the correct organization.

## Opsfly Marketing permissions (2026-12-13, Esmeralda #536)

The catalogue includes independent `opsfly.marketing:view`, `:create`, `:edit`, `:delete` and `:approve` rights. A company-scoped role must receive them explicitly; existing roles are unchanged. Every Marketing read and write is additionally checked by the Opsfly `marketing-admin` operation map against the verified employee and organization (view: reads and dashboards; create: new records, manual metrics and sales import; edit: changes, archive, channels and agent keys; approve: campaign and asset approval; delete: draft records without results). mPanel only reveals the Marketing launcher after a successful scoped view check. Release the catalogue before enabling Marketing.

## Loyalty permissions and the customer-score rename (stempelkort phase 1)

The catalogue adds `orderfly.stamp_cards` with the actions `overview`, `counter`, `redeem`, `correct`, `settings`, `members` and `log`, one per right in `docs/stempelkort/fase-1-stempelkort-backend.md` §9. The rights are assigned to no role on release. Administrators add them to existing or new roles in mPanel.

The internal customer score's `orderfly.loyalty` is renamed to `orderfly.customer_score` (same actions). Because `policySchema` rejects unknown permissions, removing the old name before stored roles change would invalidate the whole policy. The release is therefore staged:

1. `LEGACY_FEATURES` in `src/lib/access/policy.ts` reads a stored `orderfly.loyalty:<action>` as `orderfly.customer_score:<action>` before any decision. Existing roles keep exactly the same access. The catalogue, `session`, `list` and every later policy write use only the new name. New decisions requested with the old name are denied.
2. `{action:'migratePermissions', dryRun, revision, requestId}` (platform superuser only) reports the stored legacy grants per role. Without `dryRun` it persists the normalized policy in one transaction and writes a `platformAdminAudit` entry (`access.migratePermissions`) with each role's from/to pairs. The revision is unchanged because no decision changes. Re-running with nothing to migrate writes nothing, and a repeated request ID with different input is a `request_conflict`. Work does not run it in production; the platform superuser runs it from mPanel or an operator runs it through the existing bridge.
3. After a read-only dry run in production reports `migrated: 0`, a follow-up release removes the alias.

Stage 3 is done (stempelkort phase 1, PR 6). After the platform superuser ran the migration in mPanel on 2026-10-17, the alias and the one-time `migratePermissions` command were removed. A stored `orderfly.loyalty` grant is now an unknown permission and makes the policy invalid, and `migratePermissions` is rejected as `invalid_payload`. mPanel's dry-run check ignores that error and keeps the **Migrér rettigheder** action hidden.

**Counter view (stempelkort phase 3).** `canNavigate('/merchant/stamp-card')` requires `orderfly.stamp_cards:counter` (or superuser), and `/merchant` also admits it. `counterOnly(access)` in `navigation.ts` is true when a non-superuser's only Orderfly permissions are `counter`, `redeem` and `correct`. Such an employee gets the counter view full screen without the admin menu, is sent there from `/merchant`, after login (`/api/admin/session` answers `home: '/merchant/stamp-card'`) and from mPanel (`mpanel-launch.ts`, also for location-scoped counter grants). This is display policy only: every counter API call is authorized again for the exact location in its transaction.

`tests/unit/access-permission-migration.cjs` covers that the catalogue has no legacy feature or alias, that a migrated policy grants exactly the customer-score rights, that the old name is rejected in a stored policy and in a role change, and that the migration command is gone.
