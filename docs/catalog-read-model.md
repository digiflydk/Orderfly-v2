# Catalog read model

`src/lib/catalog/read-model.ts` holds the rules for which catalog records a location shows and accepts. The functions are pure (no server-only import), so the menu, cart restore, checkout, the QR menu card and tests share one copy. Do not write these checks inline again.

## Predicates

| Function | Rule |
|---|---|
| `soldAtLocation(record, locationId)` | Products only: an empty or missing `locationIds` means every location of the brand |
| `assignedToLocation(record, locationId)` | Categories, combo menus (`comboMenus`), discounts, option groups and options: only the locations listed; empty = none |
| `isListableProduct(product)` | `isActive === true` and not a QA fixture (`isSyntheticProduct`) |
| `productAvailableAt(product, {brandId, locationId})` | The brand's listable product, sold at the location |
| `categoryShownAt(category, {brandId, locationId})` | Active, assigned to the location, and of the brand (a legacy category without `brandId` is shared) |
| `menuCategoryIds(categories, scope)` | IDs of the shown categories, or `null` when none is shown |
| `inMenuCategory(product, ids)` | The product's `categoryId` is shown; always true for `null` (the virtual menu) |
| `carriedByMenu(product, ids)` | `inMenuCategory` for products sold on their own online; always true for combo-only and restaurant-only products |
| `optionGroupInScope(group, product, locationId)` | The product has the option group and the group is assigned to the location (cart restore, checkout, combo modifiers, `resolveToppingOptions`) |
| `locationOpen(location)` | `isActive === true`: the menu page and its metadata, public product reads, cart restore (`restoreCartAction` refuses a closed location), linked option products and the QR menu card |

`orderableOnline` (`src/lib/online-product.ts`) stays the rule for "sold on its own in the webshop" (not `comboOnly`, not `dineInOnly`). Combo schedules and order types stay in `comboEligible` (`src/lib/combo-eligibility.ts`), which uses `assignedToLocation` and the shared schedule rule `scheduledNow` (`src/lib/promotion-schedule.ts`); `availableCombo` decides which options of a menu are offered.

## Shown versus orderable

- **Menu** (`getMenuForRender`, `src/lib/server/catalog.ts`): the shown categories, and in each only the available products whose `categoryId` is that category. A product sold on its own online whose category is inactive, deleted, of another brand or not assigned to the location is hidden; it is no longer moved into the first category. Combo-only and restaurant-only products stay in the menu data whatever their category (outside a shown category they ride in the first one), because combos and the QR menu card need them and the webshop never lists them on their own. A location without any shown category lists every available product under one virtual category `__virtual_menu__`.
- **Cart restore** (`restoreCartItems`, `src/lib/cart-restore.ts`, fed by `src/app/cart-actions.ts`) and **checkout** (`validateCheckoutItems` and `resolveCheckoutLines`, `src/app/checkout/actions.ts`) read the location's categories and refuse a standalone product the menu would hide, with the same predicates. Combo components and linked option products are checked with `productAvailableAt` only; the combo menu decides which components it offers.
- **Public product reads** (`publicMenuProducts`, `src/lib/server/menu-products.ts`) return available products in the one public projection `menuProduct` (`src/lib/server/menu-payload.ts`, also used by `createMenuPayload` for the menu) with images as `/api/storefront-image` URLs, never inline pictures.
- **m3pizza landing** (`src/app/brand-site/m3pizza/page.tsx`) lists only products sold on their own online (`orderableOnline`) in the public projection `menuProduct`.
- **QR menu card** uses the same menu (`getMenuForRender`), `productAvailableAt` and `categoryShownAt`, plus the menu's `offMenuProducts` (available online products of hidden categories): the card places dishes by its own sections, so a hidden webshop category does not hide a dish on the card.
- **Off-menu data in the webshop** (#972): the menu page sends the browser only the `offMenuProducts` that an offered combo menu or an option of the location refers to (`offMenuReferences`, `createMenuPayload`), projected through `menuProduct`. They are never listed or searchable; combos (`availableCombo`) and options (`resolveToppingOptions`) find them, so a component or linked product in a hidden category no longer hides its menu or option.
- **"Udsolgt i dag" per location** (`docs/udsolgt-i-dag-analyse-og-plan.md`): staff mark a product sold out at their location in `locationSoldOut/{locationId}` until the next opening. The menu page reads the unexpired ids fresh on every request with `readSoldOutProductIds` (`src/lib/server/sold-out.ts`), outside the shared 60-second `storefront` cache (a read error shows nothing as sold out), and passes them to `MenuClient` as `soldOutProductIds`. The listed card stays visible, also in search, greyed out with "Udsolgt i dag" and cannot be opened (also not by a product link) or added. `MenuClient` removes the product from the products that combos, options and upsells use (`StorefrontCatalog`), so it leaves combo choices (a menu stays while `availableCombo` can complete it), options linked to it (`Topping.productId`) disappear and upsell offers skip it; the upsell lookup (`getActiveUpsellForCart`) also skips it server-side. The product is blocked for every order, including pre-orders, until the marking expires. The server always rejects it: `restoreCartItems` takes `soldOutProductIds` in its catalog and treats a sold-out product as missing (item, combo component and linked option), so cart restore removes the line with the usual notice and `validateCheckoutItems` refuses it; `resolveCheckoutLines`, the combo component check and the chosen-option check (a linked option, also inside a combo component) in `src/app/checkout/actions.ts` answer "<produkt> er udsolgt i dag.". Cart restore and checkout read the markings strictly: if they cannot be read, the request fails closed.
- **Inactive location**: the menu page (`src/app/[brandSlug]/[locationSlug]/page.tsx`) returns not found, like its metadata, the QR menu card and product options. The order confirmation and review pages stay reachable for customers who ordered before the location closed. Checkout already refuses it (`resolveFulfillmentTime`, managed-delivery scope checks).

## Empty `locationIds`

Only products use "empty = all brand locations". Combo menus, discounts, categories and option groups require at least one location in their admin forms, and the storefront reads them with `array-contains`, so an empty list means the record is offered nowhere. `comboEligible` follows the same rule, so cart restore and checkout cannot accept a combo menu the storefront never showed.

## Admin rules that keep the read model orderable

- **"All brand locations"**: a product without locations is checked (category, option overrides and conditions) against the brand's open locations only; copying without chosen locations copies to the open locations and is refused when the brand has none. A copy is named "(kopi)", also in its English name.
- **Required option groups** (`minSelection > 0`, `uncompletableAt` in `src/lib/superadmin/topping-catalog-schema.ts`): admin refuses a change that leaves a product unable to complete the group where it is sold: deactivating, narrowing, lowering the maximum quantity of or deleting an option, raising the group's minimum or adding locations to it, and a product save whose overrides hide options (`isAvailable: false`) below the minimum. Capacity is the sum of `maxQuantity` (default 1) of the active options at the location.
- **Deleting an option** is refused only while a product's own settings (an override or a condition) name it.
- **Allergens** (owner decision 2026-12-16): a deactivated allergen stays shown on the products that have it, in the webshop and on the QR menu card (`getPublicAllergens` returns every allergen with its `isActive`). It can no longer be newly selected in the product form or on save; a product keeps the ones it already has.

Tests: `tests/unit/catalog-read-model.cjs`, `tests/unit/tilvalg-catalog-719.cjs`, `tests/unit/product-save.cjs`.
