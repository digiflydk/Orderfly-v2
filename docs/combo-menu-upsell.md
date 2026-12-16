# Combo deals as menu upgrades

A native Combo Deal remains one catalog record, used by both the Menuer section and eligible product upgrades. Admin selects eligible dishes in “Opgradering fra produkt”; each must also be a choice in a combo product group.

V2 product pages offer a persistent “Køb som menu” button. With one eligible combo it opens directly; with multiple combos it takes the customer to the list. Upgrading carries the product quantity and selected modifier IDs/quantities to the first matching combo group. Returning to the dish preserves its draft. A successful upgrade from cart editing replaces the expected line rather than inserting an additional dish.

The combo builder validates required group and dish choices. The same dish may appear in different groups (for example Pizza 1 and Pizza 2) with independent modifiers. Optional single-choice groups can be cleared using “Ingen tak”. Product supplements are shown beside each choice. V2 shows the total only in the pinned bottom action.

Product group `productPriceAdjustments` maps product IDs to nonnegative DKK supplements, shared between pickup and delivery. The displayed minimum upgrade amount includes the retained dish and the cheapest remaining required group choices. The final line price is the combo's fulfillment base price plus selected product supplements plus dish modifiers. Server checkout and restoration recompute from catalog data; client prices are never authoritative.

Optional `storefrontVersions` controls merchandising visibility: absent or empty means both storefronts, while `['v2']` exposes the deal and upgrade only in V2 browsing. This is not an authorization restriction or a separate catalog.

Optional `dineInOnly: true` (admin checkbox "Kun i restauranten") makes a deal restaurant-only: it is shown on the QR menu card but never offered online. `comboEligible` (`src/lib/combo-eligibility.ts`) rejects it for every online use, so the storefront list, product upgrades, upsell pricing, cart restoration and checkout leave it out or reject it server-side, whatever its `orderTypes`. The QR menu card (`menuCardComboVisible`) is the only reader that ignores the flag. `orderTypes` and `pickupPrice` are still saved as usual; the card shows `pickupPrice` as the restaurant price.

Validation: real-component Chromium suites `combo-modifiers-browser.cjs` and `tilvalg-storefront-browser.cjs` cover modifier continuity, editing, required-choice rejection, option-load failure, V1 legacy behavior, mobile pinned actions, surcharge totals, independent same-dish groups and clearing optional choices. These use local synthetic catalogs and create no real orders or payments. Release/live verification is recorded separately in issue #780.

## Dish-origin upgrade correction

In V2, when a customer opens a dish and chooses “Køb som menu”, the first matching combo group retains the dish. A single-dish group is represented once by the dialog header (`<dish>-menu`) and its image, without a repeated “Din valgte ret” box or another dish selector. For a multi-dish group, the retained dish still counts toward its limits and remaining slots stay selectable.

Dish customization panels are initially closed behind “Tilpas”. Selected customization summaries remain visible; opening and closing a panel does not modify quantities or prices. Missing required choices keep submission blocked and automatically open the relevant panel when the customer presses the bottom action. Included menu groups are completed through the guided steps described below. Standalone deals retain their normal dish choices and saved-cart editing preserves the selections.

Optional `excludedToppingGroupIds` on a combo lists topping (modifier) groups the menu does not offer because it already covers them, for example larger extra drinks when the menu includes a 0.33 l drink (#975). The combo builder reads only this field, never brand, combo or group ids or translated names: an optional (minimum 0) listed group is hidden from the dish customization, a previously selected choice from it is removed with a notice, and a required listed group stays available. Server validation, checkout pricing and the QR menu card do not read the field. The Esmeralda Pizzamenu `esmeralda-v2-pizzamenu-20261030` gets `['D7lnGx57JS0BnSFqSzHn']` (the "Drikke til maden" group) from migration `esmeralda-combo-excluded-drinks-2026-12-16`, which runs automatically after merge, writes only that document, does nothing when the value is already set and refuses a missing, foreign or differently configured menu. The field is not in the admin form; an admin save keeps it. The dip setup is described in the separate migration documentation.

Local real-component browser coverage includes compact 320/1280 layouts, hidden/expanded customization, required-choice recovery, retained modifiers and quantity, standalone dish selection, optional drink suppression driven by `excludedToppingGroupIds` (also on another brand's menu), removal of optional drink extras, and unchanged required groups and menus without the field. `esmeralda-combo-excluded-drinks-migration.cjs` covers the migration with a fake database. CI and deployed verification remain separate release gates recorded in #780.

### V2 guided menu choices (30 October 2026)

V2 now shows one configured combo product group per step, followed by a compact overview. A retained single dish is shown only in the header and is excluded from the selection steps. Standalone menu selection still starts with the dish. Existing cart edits start on the overview, with `Skift` returning to the corresponding group. Back navigation preserves all choices. Product modifiers stay under `Tilpas`; invalid required modifiers open for correction and block adding to the cart. Quantity and the final cart action appear on the overview; the total and next action remain at the bottom throughout.

Optional groups retain an explicit empty selection, including `Ingen dip`. Dip prices come from the combo rather than the standalone product price. Cards use actual catalog images when available and otherwise use neutral text cards. No inferred product photos are displayed.

A combo's optional `excludedToppingGroupIds` groups (the Esmeralda Pizzamenu's extra-drinks group) are excluded. Previously selected choices from them are removed from outgoing modifiers and the recalculated total, with the notice “Sodavand vælges som en del af menuen.” Required rules and menus without the field are unchanged. Native combo selections, modifiers, validation and pricing still use the existing server contract. V1 rendering remains unchanged.

Validation: `npm run typecheck`; `CART_CHROMIUM_PATH=/tmp/chromium node --test tests/unit/combo-modifiers-browser.cjs`. Browser coverage includes 320/390 px layouts, sequential drink/dip steps, overview edits, no-dip serialization, unchanged base pricing, required-modifier rejection, retained ingredients, duplicate drink removal, and V1 behavior.

## Combo rules (#972)

- **One schema.** `comboMenuSchema` (`src/lib/combo-schema.ts`) is used by the admin form and the save action. A group's minimum must be a whole number and at most the number of distinct products in the group, the maximum is 0 (unlimited) or at least the minimum, and the end date may not lie before the start date. Messages are in Danish.
- **Offered while completable (PO decision 2026-12-16).** `availableCombo` (`src/lib/combo-eligibility.ts`) gives the menu with only its available options: the storefront keeps the menu while every group can still be completed by available products, hides sold-out (also "Udsolgt i dag" at the location, see `docs/catalog-read-model.md`) or restaurant-only options and an optional group without any, and leaves out a menu that cannot be completed or priced, so `comboMinimumAdjustments` never throws while the menu renders. The "from" price uses the cheapest available options. Cart restore and checkout still refuse an unavailable chosen product server-side (`restoreCartItems`). The QR menu card uses the same rule (`comboProductsAvailable`).
- **Hidden-category components.** Components and linked option products whose category the webshop hides reach the browser as data only (`offMenuProducts` in the menu payload, see `docs/catalog-read-model.md`), so such a menu and its options work again.
- **Clearing.** The form always sends start date, end date, pickup price and delivery price; an empty value removes the field instead of keeping the previous one.
- **No stale normal prices.** `calculatedNormalPrice*` and `priceDifference*` are no longer computed, stored or sent to the browser (a save removes them); the form still shows the live difference while editing.
- **Deleting.** `deleteCombo` refuses while an upsell uses the menu (trigger "combo in cart" or excluded combo) or a QR menu card lists it or has it as cover, inactive and unpublished ones included (`getComboBrandReferences`).
- **Schedule.** `comboEligible` uses the shared `scheduledNow` (time slots past midnight included).
- The separate test page `offers-combos-validation` (its own copies of the logic, no access control) is removed.

Tests: `tests/unit/combo-pricing.cjs`, `tests/unit/menu-payload.cjs`, `tests/unit/checkout-price-validation.cjs`.
