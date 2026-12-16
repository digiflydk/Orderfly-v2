# Cart and pre-cart upsell

## Customer behavior

- On mobile, editing a basket line returns to the basket after saving or cancelling. The customer does not need to find and reopen the basket to review the result.
- Quantity, remove and close controls preserve 44px touch targets. The checkout area stays outside the scrolling basket and respects the device bottom safe area.
- The shared storefront provider shows one upsell popup before opening the basket from mobile, desktop or header controls. The desktop side panel is now a basket summary with “Se kurv”. No recommendations are rendered inside the basket.
- The popup offers at most three native products. Adding one successfully opens the basket; “Fortsæt til kurven”, Escape, backdrop and close continue without an addition. Product customization remains available and required choices are enforced.
- Offer lookup happens on basket entry only, with a two-second abort limit. Missing, invalid or unavailable offers fall through to the basket. There is no background minute polling or offer request during checkout. Duplicate clicks share one pending gate; stale restaurant responses cannot open a basket.
- Offer products are taken from the current native catalog, in configured offer order. Missing, inactive, duplicate, standalone already-added and combo-included products are removed from the visible recommendations. Server matching additionally owns brand/location/channel eligibility.
- Completing or dismissing a popup marks its campaign handled for the browser session. Reopening or editing the basket does not repeat it.
- Quick add and configured products both preserve the offer ID in the basket. Checkout continues to validate the offer and price on the server. Required product options still must be selected; a recommendation never bypasses them.

## Measurement

An actually visible recommendation emits `upsell_offer_shown`. Its stable interaction ID is passed to acceptance and dismissal events. Acceptance fires only following a successful cart save. One shared popup produces one impression, and hidden offers do not count as visible impressions. These interaction events are not paid conversions or proof of sales uplift.

## Matching and accounting (2026-11-07)

Campaigns sort by `priority` descending (integer 0–9999, legacy default 0), then ID for deterministic ties. Only the first matching campaign with available products is shown. Conditions remain OR, with a strict “greater than” cart threshold.

The public request now includes bounded quantities, line totals and combo selections. Native product/category/tag identities and channel prices are resolved server-side. Combo supplements come from the native group configuration. `upsellTriggered` is shared with checkout: the offered product cannot trigger itself, and each other line contributes at most its server standard-discounted price × quantity, capped by its submitted line total. Options and fees cannot inflate that cap. Browser line totals use the same integer-øre calculation as checkout. Legacy requests without totals contribute zero to amount thresholds. Linked options only suppress repeated suggestions.

Checkout records `paymentDetails.upsellAmount` from individually verified upsell lines, including quantity and paid options, after item discounts and **before order-wide discounts**. It excludes delivery, bags, administration fees and tips. This is attributed merchandise revenue, not incremental uplift or a net-after-voucher metric. An ineligible line cannot borrow an eligible line's campaign ID. Existing paid-order filters govern dashboard reporting; historical orders are not backfilled. Paid campaign conversions remain atomically incremented at settlement, once per campaign per paid order.

## Quantity cap (#972, PO decision 2026-12-16)

An upsell discount covers at most as many units as the items that trigger it ("pizza → cola 50 %": one pizza gives one cola at half price). Extra units cost the normal price. `upsellUnitCap` (`src/lib/upsell-rules.ts`) counts the triggering units; a campaign without a discount (`discountType: 'none'`) is not capped. `checkoutLinePrices` (`src/lib/checkout-price-validation.ts`) gives each line its standard price and the offers it may use; only an accepted upsell line (one with an `upsellId`) priced below its standard price draws on the campaign's units, in basket order (its own `upsellId` first, else the cheapest campaign with units left), so the units are shared across lines and products of one campaign. A line with only a standard discount never takes an upsell's units or price (#975). Checkout refuses a discounted line with more units than are left ("Tilbudsprisen gælder højst N stk.") and counts only lines inside the cap as upsell revenue (`upsellAmount`, `upsellMeasurement`, the upsell report).

Orders keep one unit price per line, so the basket shows the excess as its own line: cart restore (`restoreCartItems`) keeps the offer price for the capped units and moves the rest to a normal-price line without the offer. The excess joins an existing normal-price line for the same product with the same options (toppings, combo selections) when the basket has one, such as an earlier split line, so repeated quantity changes and restores never add more lines; otherwise it gets a new line `<cartItemId>-n` right after the offer line (#975). The offer line stores the campaign that actually priced it (`upsellId`, which can be a fallback campaign when its own has no units left), so checkout and the upsell report credit that campaign. Restore then prices follow-up offers again with the new campaign labels, so an offer that depends on a parent campaign (`afterUpsellId`) loses its discount when no line of that parent is left, exactly as checkout will see it; the browser adopts the new campaign on its next refresh, as `upsellId` is part of the cart price signature. The basket reprices at once when a line changes while an offer is in it (and on focus and every 30 seconds as before), so the customer sees the right total before checkout. Raising the trigger quantity later does not merge the lines back.

## Validation

`tests/unit/relevant-upsell-products.cjs` verifies native catalog authority, configured order, duplicate/availability filtering, cart/combo exclusions and the three-offer display cap. Commerce browser coverage verifies quick add, required options, cart editing, rejection and checkout non-blocking behavior. Typecheck, independent review, production build and read-only post-deploy acceptance remain release gates. GitHub Actions are not used under the PM's explicit instruction.

### Combo upgrades and product modifiers (#780)

Combo selections now optionally carry `products[].modifiers`, a bounded list of
stable option IDs and quantities. Existing modifier-free combo snapshots remain
valid. Upgrading a configured product transfers its additions, removals and
quantities; the builder exposes each selected product's option groups, including
required and conditional groups. Editing a combo retains these choices. Failed
option loading blocks saving and offers a retry.

Only choices are persisted or submitted. Restore and checkout resolve each
component product within the combo's allowed group, brand and location, then
apply the shared product override, linked-product, availability, quantity,
conditional and required-group rules. Checkout loads component option catalogs
and linked products, rejects changed combo base prices and option totals, and
never accepts client modifier prices. For compatibility with existing cart,
receipt and total calculations, resolved modifiers are projected into the cart
line's `toppings` with the component product name. This projection is omitted
from saved/request choices and rebuilt authoritatively; it is never charged twice.

Validation: `npm run typecheck`; `node --test tests/unit/combo-modifiers.cjs
 tests/unit/cart-restore.cjs tests/unit/checkout-price-validation.cjs
 tests/unit/tilvalg-cart-choices.cjs`; isolated production-component Playwright
coverage in `tests/unit/combo-modifiers-browser.cjs` covers 390/1280px preservation,
required validation, totals, reopening/editing and failed option loading. Tests
use synthetic data and do not create production orders.

Compatibility contract: an absent component `modifiers` field retains the V1
plain-combo behavior: product defaults and required customization groups do not
apply and no extras are charged. V2 explicitly includes an array, even when empty,
for every component; that opt-in is preserved by restore, storage and checkout
and applies all product-option rules. Any supplied modifier must pass those
rules. Omitting the field can only order the existing plain legacy combo without
extras; it cannot retain unvalidated options. V1 does not show product option
configuration or apply paid defaults, unless editing an already configured combo.
Regression tests cover required groups and paid defaults in the legacy path and
empty explicit configurations remaining strict after serialization.


### Slow upsell lookup correction (2026-11-07)

An active two-pizza campaign returned correctly in production but took 8.45 seconds,
exceeding the former 2-second cart-entry abort. The storefront now prepares the
read-only offer after cart changes (250 ms debounce), reuses the in-flight request
on cart entry and retains its result for at most 30 seconds. The key includes the
restaurant, order channel, complete cart and handled campaign IDs. Changes discard
the prepared result; prefetching does not mark an offer shown or handled.

A request has a 15-second deadline; a cart-entry click waits at most 10 seconds,
then continues without a popup. Errors also continue to the cart, and late results
never open a popup after navigation. Checkout validation remains authoritative.

The server resolves one request-local public catalog snapshot through the existing
brand/location/product availability boundary. Trigger evaluation, suppression and
offer selection reuse that snapshot. Standard discounts load concurrently, and
native combos and selected topping links retain their existing scoped validation.
No shared cross-request product cache or change to checkout pricing is introduced.

Validation: typecheck; upsell rule/public catalog tests; Playwright synthetic mobile
and desktop flows, slow responses with and without prefetch, quantity invalidation,
failed service and bounded hanging-service fallback. No GitHub Actions are used.
