# Upsell form submission

The upsell editor submits React Hook Form's controlled values using `upsellFormData`, rather than relying on native form controls. Custom selects previously omitted brand and offer type, checkboxes could send `on` instead of IDs, and trigger/time arrays were absent.

The serializer preserves repeated IDs, JSON trigger/time arrays, dates and unchecked activation. Both create and edit use the same contract; the disabled brand selector on edit remains included. The existing server schema remains authoritative, including mandatory location, offer and trigger validation. This change does not create or modify production campaigns during verification.

Verification: `npm run typecheck` and `node --test tests/unit/upsell-form-data.cjs`.

Submission uses a prevented submit event and dispatches the action in a transition. A form action's automatic native reset could clear custom checkbox/select state after a returned validation error. No reset is requested now; server errors retain entered values for correction and retry. Pending state comes from the action and disables repeat submissions. Successful actions retain the existing redirect.

Persistence follow-up: optional description/image fields store explicit null, while undefined optional properties are omitted from the Firestore write. New records receive createdAt. Read paths convert database timestamps recursively to Date values before passing upsells and related catalog data to client components. Regression mocks now reject undefined writes like Firestore; edit loading covers actual Timestamp prototypes, including nested metadata. Live creation and edit still require post-deployment verification.

QA #45 on release 691dedb confirmed create/edit, saved selections and the tested cart amounts. Issue #48 fixes the remaining confirmed code failure: empty trigger lists were rejected without visible feedback. The form now renders the server action's errors in a persistent accessible alert and renders the root triggerConditions error directly beside the trigger list. It does not depend on a toast or React Hook Form's array-error mapping. Required validation and selection preservation remain unchanged.

Targeted tests render the actual feedback component using the real action's empty-trigger response, assert the alert and inline message, then retry with a valid rule and verify persistence of the location. Tests also check both feedback components are mounted by the form. Database I/O and hooks in these unit tests remain mocked; this is not a live browser verification.

Work QA after release: repeat the empty-trigger case in #45, verify the explicit message in Trigger Conditions and the form summary, add a valid rule and retry, then reopen to verify selections. Payment/receipt testing still needs an approved safe test-payment setup. Negative live location testing still needs a suitable second location. Neither blocked test is claimed fixed or passed by this change.

## Pre-cart upsell follow-up (2026-11-07)

The editor now supplies scoped menu selectors for `combo_in_cart` and the native Popular/Recommended/Campaign selector for `product_tag_in_cart`. Changing trigger type clears its incompatible reference. Brand changes cancel stale selector responses. Campaign priority is an integer 0–9999; higher values win, and existing campaigns default to 0. Priority is shown in the campaign table.

Clearing a start/end date submits an explicit empty field and writes null, rather than retaining the previous database date. Dates that were not submitted by an older client remain untouched, and unchanged selected dates still preserve the original timestamp. Editing preserves paid conversions. The never-counted `views` field is no longer stored (it is removed on the next save) and the campaign list shows paid conversions only ("Køb"); impressions are in the upsell report (#972).

Regression coverage: `tests/unit/upsell-before-cart.cjs`, the existing upsell form/API/price tests, and production-component Playwright in `tests/unit/commerce-p2-browser.cjs`. Release uses local typecheck, build, tests and independent review; all pushed and merged commits carry `[skip ci]` as requested by the PM. Production release verification is read-only.

## Display exclusions
Campaigns optionally store `excludeProductIds`, `excludeCategoryIds`, and `excludeComboIds`. Any match suppresses the whole campaign and selection continues by priority. Product/category matching includes selected combo products and linked native toppings, resolved through the scoped public catalog. Existing campaigns default to empty exclusions. Clearing all selections persists empty arrays. These are display rules only: checkout trigger and discount validation remains unchanged so accepted discounts are not revoked by a subsequent excluded item. No production campaign is automatically configured.

## Quantity ranges and customer headings
Product/category/tag/menu triggers accept optional minQuantity (default 1) and maxQuantity (default unlimited). Quantities sum across matching standalone catalog rows; menu triggers count menus, not their nested components. The same rule validates checkout pricing. Value-over triggers retain existing arithmetic. When multiple OR triggers match, the first matching trigger supplies the heading count.

Campaigns accept headingSingular and headingPlural (160 characters each). `{antal}` is substituted server-side using the matching quantity. The public DTO exposes only displayHeading, not templates or trigger rules. Empty templates retain upsellName for legacy campaigns. Example: category Pizza, quantity 1–2 offers cans; quantity 3+ offers a large bottle. Explicit exclusions still take precedence. No bottle capacity inference, automatic production campaign changes, or drink-to-meal coverage ratio is introduced.

## Reference and trigger validation (#972)

Saving checks, inside the save transaction, that every offered product and category and every product, category or combo trigger exists and belongs to the campaign's brand, and that every excluded record that still exists belongs to it. An excluded product, category or combo menu that has since been deleted (the form cannot show it) is dropped on save instead of blocking the campaign (a legacy category without brand is shared, as in the catalog read model). A "cart value over" trigger must be an amount in kroner (digits, optional decimals with a point) and a tag trigger one of Popular/Recommended/Campaign. A rejected save writes nothing. Coverage: `tests/unit/upsell-before-cart.cjs`.

The schedule (dates, weekdays, time slots) is the shared `scheduledNow` (`src/lib/promotion-schedule.ts`), also used for combo menus and checkout prices: a time slot that ends before it starts runs past midnight and belongs to the weekday it starts on.
