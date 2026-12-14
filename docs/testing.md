# Testing: what local CI runs

`npm run ci` (`scripts/ci/run.mjs`) runs every step in `scripts/ci/steps.mjs` on the head commit (see `docs/development-workflow.md`). GitHub Actions does not run tests.

## Every unit and browser test is run

Every test file in `tests/unit` is run by a step in `scripts/ci/steps.mjs`. A step can name the file or match it with a glob. The step **Local CI test coverage guard** (`tests/unit/ci-test-coverage.cjs`) fails when a file in `tests/unit` is not matched by any step and is not listed in its `NOT_RUN` map with a reason. A new test file therefore has to join a step, or be documented below, before it can merge.

Helpers and fixtures live in `tests/helpers` and `tests/fixtures`, not in `tests/unit`, so they are not counted.

Tests are grouped by domain. Browser tests (`*-browser.cjs`) sit in their own step with `--test-concurrency=1`. Tests that start the built standalone server, such as `storefront-static-assets.cjs`, run after the **Build** step.

## Test files not run by local CI

None. If a test ever needs an external service that local CI cannot reach (a real payment provider, courier API or production database), list it in `NOT_RUN` in `tests/unit/ci-test-coverage.cjs` and in this table with the reason.

| File | Reason |
|---|---|

## Release 1.9.1: unrun tests brought back into CI

A survey found 206 of the 516 files in `tests/unit` that no CI step ran. These covered delivery, Wolt, Worldline, kitchen display, terminal, tilvalg, upsell, promotions, checkout, feedback, games and loyalty. All of them now run in the domain steps added before **Build**.

195 of the 206 passed unchanged. The other 11 failed identically on `main`. In each case the product had changed on purpose and the test had not been updated. None tested removed functionality and none needed an external service, so all 11 were fixed and none was removed. No assertion was loosened.

| File | Cause and fix |
|---|---|
| `delivery-method-labels-browser.cjs` | The location form now imports the Worldline server actions. The test's bundle stub was added, copied from `brand-location-browser.cjs`. |
| `location-header-browser.cjs` | The header now imports the Club session action, and the layout imports the `server-only` delivery schedule. Both are stubbed, as in `checkout-browser.cjs`. |
| `delivery-routing-attribution.cjs` | The quote component now imports `customer-eta`. It is loaded in the test's module shim. |
| `upsell-form-data.cjs` | The upsell actions now read through `upsell-request-cache`. The real module is loaded. |
| `order-flow-71.cjs` | The upsell route now returns the current public display fields and prepared follow-ups, and reads one restaurant-scoped catalog. The test asserts the current public shape. Private fields are still asserted absent. |
| `superadmin-promotion-pages.cjs` | The pages now flag ineligible promotions (#247), and the combo actions use a `server-only` timestamp module. Both are mocked, and a new assertion checks the eligibility flag. |
| `delivery-native-checkout.cjs` | The Stripe/courier mode check moved into `resolveManagedStripeGateway`. The test now runs that real gateway instead of a mock that ignored the mode, and still asserts that a mismatch is rejected before any order or Stripe session. |
| `cart-browser.cjs` | The saved cart used the real clock while the page clock was fixed at 2026-11-13, so the cart counted as being from the future and was discarded. Both now use the same fixed time. |
| `terminal-views-browser.cjs` | Kitchen display preorders are table rows grouped by date, and history shows a second status for the daily total. Locators were updated, and the exact rows and status texts are now asserted. |
| `location-terminal-login-browser.cjs` | The Merchant app link moved from `/mapp` to `/kds` (#877). Expected links were updated. |
| `storefront-static-assets.cjs` | Needs the standalone build. Runs in the post-build HTTP step. |
