# Orderfly releases

Every release bumps `version` in `package.json` (semver: minor for features, patch for fixes) and adds a line here. The number is shown at the bottom of the SuperAdmin and admin sidebars and returned by `/api/health` as `version`, so the owner can see what is live. The newest release is first.

| Release | Date | Issue/PR | What changed |
|---|---|---|---|
| 1.1.2 | 2026-11-28 | PR #943 follow-up | Checkout shows one consistent delivery time, survives a wrong device clock and never shows an outdated delivery price; long order details reach the courier marked as shortened. |
| 1.1.1 | 2026-11-28 | PR #941 | The daily Dully import handles more than 100 orders (several batches) without timing out. |
| 1.1.0 | 2026-11-28 | PR #942 | Release number shown in the admin portals; new development process for every task. |

Releases before 1.1.0 were not numbered; see `docs/CHANGELOG-SUMMARY.md` and the merged pull requests.
