# PM / PO / Work development workflow

Last reviewed: 2026-11-28 (owner process decision; see AGENTS.md "Work process")

## Principle

Orderfly uses the same product-development lifecycle as Esmeralda. The repositories may run different technical test commands because their stacks differ, but the issue states, ownership, Work responsibilities, PO gate and definition of Done are the same.

## Roles

- **PM:** defines business goal, priority and product decisions.
- **PO:** converts requests and bugs into GitHub issues with scope, priority, acceptance criteria, dependencies, test requirements and documentation impact. PO approves plans; an explicit PO/PM instruction to merge is acceptance.
- **Work:** the implementation agent (Claude Code sessions). It writes code, tests and documentation on a feature branch, runs the tests itself, and merges and verifies under the [automatic merge rule](../AGENTS.md#automatic-merge-and-deploy).

GitHub issues, pull requests, CI evidence and repository documentation are the operational source of truth.

## Flow

No step waits for a person unless the issue needs a product decision.

1. PO creates an issue with scope and acceptance criteria. Work proposes a plan when the issue needs one and starts once it is approved. The plan states whether parallel agents will build independent parts, and related work is bundled into one release.
2. Work implements on a feature branch, adds or updates tests and documentation, and opens one PR into `main`. It bumps the release number in `package.json` and adds the release to `docs/releases.md` (AGENTS.md "Work process", rule 8).
3. **Tests run in Work's environment, not in GitHub Actions.** Work runs `npm run ci -- --base <main SHA>` on the exact head commit. It runs the steps in `scripts/ci/steps.mjs` that the change can affect plus a fixed core (see [Risk-based test selection](#risk-based-test-selection)); shared runtime, release infrastructure, database changes and any file the matrix does not know run every step (typecheck, unit, browser and HTTP regressions, isolated Firestore emulator proofs, Firestore rules tests and the build). It stops at the first failure. Work posts the summary on the PR.
4. Independent code review: Codex, or a separate Claude review agent when Codex is unavailable. Blocking findings are fixed; a new commit needs a new `npm run ci -- --base <main SHA>` run and a new review.
5. Work merges under the [automatic merge rule](../AGENTS.md#automatic-merge-and-deploy).
6. **Deployment is automatic.** Firebase App Hosting deploys `main`; the Firestore deployment workflows publish merged rules, indexes and migrations (`docs/firestore-operations.md`). GitHub Actions is used only for these deployments.
7. Work waits for `/api/health` to report the merge commit and the new release `version` and for any Firestore deployment run to succeed, then performs the issue's live verification (read-only unless the issue defines a controlled, reversible scenario). A failure leads to an immediate revert PR.
8. The issue is Done when the change is live and its live acceptance criteria are met. Work then emails the short, non-technical release note to the owner (AGENTS.md "Work process", rule 4).

## Process updates reach every session

The process lives on `main`: `AGENTS.md`, `CLAUDE.md` (which imports `AGENTS.md`), this file, `docs/deployment-flow.md` and `.claude/`. A process change takes effect when it is merged to `main`; nobody has to copy it into running chats.

- **New sessions** clone `main` and load `CLAUDE.md` and `AGENTS.md` at start.
- **Sessions on older feature branches:** the `.claude/hooks/process-sync.sh` hook (SessionStart and UserPromptSubmit in `.claude/settings.json`) fetches `origin/main` at start, resume and compaction, and during a session when a prompt is submitted (at most every 15 minutes). When `main` has process changes the branch does not have, it injects `AGENTS.md` and the diff from `main` into the session. The version on `main` then applies, and Work merges `origin/main` into the branch before the next commit or PR update.
- The hook only runs `git fetch` and never changes the working tree or blocks a session. The mid-session check runs when a prompt is submitted, at most every `PROCESS_SYNC_INTERVAL` seconds (default 900).
- A process change is written to the files above, not only in a chat or an issue comment, so the hook can carry it.

## Commands

- `npm run ci -- --base <main SHA>`: the risk-selected local CI for the changes since `main`. `--plan` (with `--base`) prints the selection and every reason without running anything; `--full` runs every step.
- `npm run ci`: every step (no `--base`). `--list` lists the steps with their domains, `--from <n>` resumes after a fix and `--only <text>` runs matching steps while developing; a merge still needs one complete run (risk-selected or full) on the final head.
- Optional post-deploy checks Work may run when the change touches them: `node scripts/qr-retention-readiness.mjs` (QR retention checkpoint, read only) and the Esmeralda mobile Lighthouse measurement in `docs/storefront/esmeralda-v2-thumbnails.md`.

The environment needs Node, Java 21 (Firestore emulator) and network access once to `cdn.playwright.dev` for the project's Playwright Chromium; `npm run ci` installs the pinned `firebase-tools` into `.cache/`.

## Risk-based test selection

PO decisions 2026-12-14: a release runs only the CI steps its changes can affect, plus a fixed core, **but only when every changed product file is inside the low-risk allowlist** (`LOW_RISK_DOMAINS`: `docs`, `release`, `menu-card`, `games`, `website`, `landing`) and no security rule fires; any other change runs every step. The allowlist replaced a deny-list design after four review rounds kept finding security-sensitive changes (tenant filters, local gates) a deny-list could not reliably detect. Test-only changes are selected too. `scripts/ci/select.mjs` decides, `tests/unit/ci-select.mjs` guards it, and the model is the Esmeralda preflight (risk classes, a fail-closed file/domain matrix, every step that does not run recorded with a reason).

- **Domains.** Every step in `scripts/ci/steps.mjs` names the product areas it protects in `domains`, from a closed vocabulary (`DOMAINS` in `select.mjs`): `core`, `build`, `docs`, `release`, `storefront`, `checkout`, `orders`, `payments`, `printing`, `receipts`, `qr`, `menu-card`, `loyalty`, `games`, `website`, `landing`, `admin`, `access`, `customers`, `feedback`, `mail`, `marketing`, `tracking`, `firestore`, `local-qa`.
- **Always.** Steps with `always: true` run on every change that is not documentation only: Typecheck, the CI selection regression, Platform administration (release number, access authority, sessions), Core browser regression, Shared admin access and endpoint audit, and Build.
- **Path matrix.** Every changed file (`git diff --name-only --no-renames <merge base>...HEAD`, plus uncommitted tracked changes) is classified, first match wins. A rename counts as its old and its new path, so moving a file out of a full-run path or a domain still selects them; a deleted file keeps its place in the dependency graph, so steps that still name or load it run.
  1. `FULL_RUN`: the whole run. Dependency or script changes in `package.json`/`package-lock.json` (a change of `version` alone is the release number and maps to `release`), `next.config.*`, `tsconfig.json`, Tailwind/PostCSS, `apphosting.yaml`, middleware, the app shell and global styles (`src/app/layout.tsx`, `globals.css`, error pages, fonts), shared UI primitives (`src/components/ui/**`, icons, logo, toast/mobile hooks), Firebase and the emulator guard (`src/lib/firebase*`, `firestore-*`, `local-qa-*`, `server/firestore-compat.ts`), shared runtime libraries (`utils`, `money`, `env`, `log`, types, …), authentication, access and sessions (`src/lib/access`, `auth`, `terminal-auth`, `permissions.ts`, Club portal session, `marketing/auth.ts`, `feedback/access.ts`, printer device auth), and every file or folder under `src` whose name contains `session`, `auth`, `login`, `logout`, `credential`, `password` or `token` (login pages, session routes, payment and device authorities) plus the Club membership session (`stamp-card/membership.ts`, `http.ts`), the Club login-link verification and invitation routes, `src/app/api/admin/**` and `integrations/mpanel/**`, the integration machine-secret check (`esmeralda-customer-contract.ts`) and role/user administration, Firestore rules, indexes (`docs/*-firestore-indexes.json`) and migrations, `supabase/**`, `scripts/ci/**`, `.github/**` and the shared test loader `tests/helpers/load-ts*.cjs`.
  - **Security by content** (`SECURITY_CONTENT`, `AUTHORIZATION_GATE`, `AUTHORIZATION_LINE`): a changed `src` file whose old or new content issues or checks a session, compares a secret or signs a request (`timingSafeEqual`, `createHmac`, `randomBytes`, `cookies()`, `secret`, `Bearer`, `canAccess`, `setSession`, `isValidMachineSecret`, a redirect to login, a credential header such as `authorization` or `x-…-token`, `*_TOKEN`, `WWW-Authenticate`, …) runs everything, wherever it lives; so does a file whose old or new content imports from the authentication/access libraries in the full-run list or calls a fixed authorization gate (`requireOrderflyAccess`, `orderflySession`, `verifiedOrderflyIdentity`, `authorizeTransaction`, `executeAuthority`, `AuthorityError`, `nativeCatalog`), even when the change itself is beside the check (the allowlist admits only files without security code); so does any added or removed line that names a permission (`'orderfly.…:…'`), denies access (`Unauthorized`, `Forbidden`, `status: 401/403`) or compares a brand/location boundary (`brandId !== …`). The path lists above are a floor; the content rules catch new and unexpected places.
  - Exception: a `scripts/ci/steps.mjs` change that only adds steps or changes a step's `run`/`inputs` selects exactly those steps (plus the always steps); removing or renaming a step or changing its `domains`, `always`, `needs` or `source` still runs everything (`stepsChangedOnly`).
  2. Test files (`tests/unit`, `tests/fixtures`, `tests/helpers`): the steps that run or load them.
  3. `RULES`: path to domains, for example `src/app/superadmin/menu-cards/**`, `src/lib/menu-card/**` and `src/components/menu-card/**` to `menu-card`, `src/lib/printing/**` to `printing`.
  4. Anything else (a new top-level folder, an unclassified file): the whole run (fail closed). Add a rule in the same PR when a new area appears; that PR changes `scripts/ci` and therefore runs everything once.
- **Selected steps** = the always steps + steps whose domains were touched + every step whose test files, or any repository file those tests load (imports, `require`, repository paths in string literals, src-relative strings such as `src('app/…')`, for a literal folder or the fixed part of a `${}` template every file under that folder, and a bare script name such as `path.join(__dirname, 'child.cjs')` as a sibling of the file naming it; transitively), changed. The dependency graph means a file read by a test in another domain still selects that test.
- **Documentation only** (`docs/**`, `*.md`, `developer*/`, `.claude/`): only the steps with domain `docs` (Typecheck, the selection regression and the release-number check that reads `docs/releases.md`).
- **Limit of the graph:** steps that drive the running app over HTTP or a browser (local QA runners, endpoint audits) only see the imports of their own test files, not the app code they exercise. Their domains select them; when a change reaches such a flow from another area, Work runs `--full`.
- **Not run by `npm run ci`:** the Playwright suites (`tests/*.spec.ts`, `tests/payments*`, `tests/integration`) and `tests/unit` files no step names. They select nothing; the plan lists changed test files that no step runs.

**Reading the summary** (`.cache/ci-summary.md`, posted on the PR): the title says `PASSED` for a full run, `PASSED (risk-selected)` for a selected run, `PASSED (partial run)` with `--from`/`--only`, or `FAILED`. Below it: the commit (marked when the tree has uncommitted or untracked files), the mode (`FULL` or `RISK-SELECTED (base … = <full SHA>, merge base <full SHA>)`; the base must be `main`), the changed domains, the full-run reason when there is one, and a table of every step with its result and why it ran (`always`, `domains printing changed`, `runs or loads changed <file>`, `full run`) or why it did not (`not run: domains printing not touched; …`, `not run: stopped at the first failure`). No step is left out of the table.

## Failure handling

- **`npm run ci` fails:** fix the root cause and run it again; when in doubt whether the selection covers a change, run `--full`; never skip, loosen or delete a test to get green, and never use `[skip ci]` on code.
- **Blocking review finding:** fix and re-review the new head.
- **Deployment or live verification fails after merge:** revert PR at once, then fix forward.
- **External blocker** (credentials, a third-party outage): report it on the issue with what is needed.
