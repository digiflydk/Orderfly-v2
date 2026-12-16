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

`orderableOnline` (`src/lib/online-product.ts`) stays the rule for "sold on its own in the webshop" (not `comboOnly`, not `dineInOnly`). Combo schedules and order types stay in `comboEligible` (`src/lib/combo-eligibility.ts`), which uses `assignedToLocation`.

## Shown versus orderable

- **Menu** (`getMenuForRender`, `src/lib/server/catalog.ts`): the shown categories, and in each only the available products whose `categoryId` is that category. A product sold on its own online whose category is inactive, deleted, of another brand or not assigned to the location is hidden; it is no longer moved into the first category. Combo-only and restaurant-only products stay in the menu data whatever their category (outside a shown category they ride in the first one), because combos and the QR menu card need them and the webshop never lists them on their own. A location without any shown category lists every available product under one virtual category `__virtual_menu__`.
- **Cart restore** (`restoreCartItems`, `src/lib/cart-restore.ts`, fed by `src/app/cart-actions.ts`) and **checkout** (`validateCheckoutItems` and `resolveCheckoutLines`, `src/app/checkout/actions.ts`) read the location's categories and refuse a standalone product the menu would hide, with the same predicates. Combo components and linked option products are checked with `productAvailableAt` only; the combo menu decides which components it offers.
- **Public product reads** (`publicMenuProducts`, `src/lib/server/menu-products.ts`) return available products in the one public projection `menuProduct` (`src/lib/server/menu-payload.ts`, also used by `createMenuPayload` for the menu) with images as `/api/storefront-image` URLs, never inline pictures.
- **QR menu card** uses the same menu (`getMenuForRender`), `soldAtLocation` and `categoryShownAt`, plus the menu's server-only `offMenuProducts` (available online products of hidden categories): the card places dishes by its own sections, so a hidden webshop category does not hide a dish on the card.
- **Inactive location**: the menu page (`src/app/[brandSlug]/[locationSlug]/page.tsx`) returns not found, like its metadata, the QR menu card and product options. The order confirmation and review pages stay reachable for customers who ordered before the location closed. Checkout already refuses it (`resolveFulfillmentTime`, managed-delivery scope checks).

## Empty `locationIds`

Only products use "empty = all brand locations". Combo menus, discounts, categories and option groups require at least one location in their admin forms, and the storefront reads them with `array-contains`, so an empty list means the record is offered nowhere. `comboEligible` follows the same rule, so cart restore and checkout cannot accept a combo menu the storefront never showed.

Tests: `tests/unit/catalog-read-model.cjs`.
