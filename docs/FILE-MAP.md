# File Map (nuværende placeringer — opdater løbende ved ændringer)

All routes live under `src/app`. Shared code lives in `src/lib`, `src/components`, `src/context`, `src/hooks` and `src/types`. The former unreferenced copies outside `src/app` (for example `src/products`, `src/feedback`, `src/[brandSlug]`) and the stale `usr/` snapshot were removed; do not recreate route files outside `src/app`.

## Customer Webshop (Frontend)
- **Brand Homepage (Location List):** `src/app/[brandSlug]/page.tsx`
- **Menu Page (Server):** `src/app/[brandSlug]/[locationSlug]/page.tsx`
- **Menu Page (Client):** `src/app/[brandSlug]/[locationSlug]/menu-client.tsx`
- **Menu Layout:** `src/app/[brandSlug]/[locationSlug]/layout.tsx` (not found for an unknown, foreign or inactive location)
- **Catalog read model:** `src/lib/catalog/read-model.ts` (shown/orderable predicates, `docs/catalog-read-model.md`); menu loader `src/lib/server/catalog.ts` (`getMenuForRender`), client projection `src/lib/server/menu-payload.ts` (`menuProduct`, `createMenuPayload`), public product reads `src/lib/server/menu-products.ts`
- **Checkout Page:** `src/app/[brandSlug]/[locationSlug]/checkout/page.tsx`
- **Confirmation Page:** `src/app/[brandSlug]/[locationSlug]/checkout/confirmation/page.tsx`
- **Stamp card portal (Esmeralda Club):** `src/app/[brandSlug]/club/*` (start with the member card `member-card.tsx` and QR code `member-qr.tsx`, `tilmeld`, `login`, `vilkaar`, `historik`, `profil`, menu `club-nav.tsx`, home screen `home-screen.ts`, `manifest.webmanifest` and `ikon/[size]`; server reads in `data.ts`, brand look in `brand-preset.ts`), paths in `src/lib/loyalty/portal-path.ts`
- **Cart Context:** `src/context/cart-context.tsx`
- **Cart Components:** `src/components/cart/*`
- **Checkout Components:** `src/components/checkout/*`
- **Product Components:** `src/components/product/*`
- **Layout Components:** `src/components/layout/*`

## Superadmin Core
- **Layout:** `src/app/superadmin/layout.tsx`
- **Sidebar:** `src/components/superadmin/sidebar-client.tsx`
- **Dashboard:** `src/app/superadmin/dashboard/page.tsx`

## Catalog Management
- **Brands:** `src/app/superadmin/brands/page.tsx` (List) / `.../new` (Create) / `.../edit/[brandId]` (Edit)
- **Locations:** `src/app/superadmin/locations/page.tsx` (List) / `.../new` (Create) / `.../edit/[locationId]` (Edit)
- **Products:** `src/app/superadmin/products/page.tsx` (List) / `.../new` (Create) / `.../edit/[productId]` (Edit)
- **Categories:** `src/app/superadmin/categories/page.tsx` (List) / `.../new` (Create) / `.../edit/[categoryId]` (Edit)
- **Toppings:** `src/app/superadmin/toppings/page.tsx` (List)
- **Allergens:** `src/app/superadmin/allergens/page.tsx` (List), `new/page.tsx`, `edit/[allergenId]/page.tsx`, `allergen-form.tsx` (English name for the QR menu card)

## Promotions
- **Games / Scratch Card:** `src/app/superadmin/games/*`, `src/components/games/*`, `src/lib/games/scratch-card.ts`
- **Standard Discounts:** `src/app/superadmin/standard-discounts/page.tsx`
- **Voucher Codes:** `src/app/superadmin/discounts/page.tsx`
- **Combo Menus:** `src/app/superadmin/combos/page.tsx`
- **Upsells:** `src/app/superadmin/upsells/page.tsx`

## QR-menukort
- **Admin:** `src/app/superadmin/menu-cards/page.tsx` (dashboard of locations), `[brandId]/[locationId]/page.tsx` + `client-page.tsx` (one location's editor), `actions.ts`; server logic `src/lib/menu-card/admin.ts`
- **Shared model and pages:** `src/lib/menu-card/schema.ts`, `src/lib/menu-card/pages.ts`; translation suggestions `src/ai/flows/translate-menu-text.ts`
- **Public page:** `src/app/[brandSlug]/menukort/[locationSlug]/page.tsx`, loader `src/lib/menu-card/public.ts`, texts `src/lib/menu-card/presentation.ts`, reader `src/components/menu-card/`; allergens `src/lib/server/public-allergens.ts`
- **Product sheet:** menu-card price and English texts in `src/components/superadmin/product-form-page.tsx`; suggestion action `src/app/superadmin/products/translation-actions.ts`
- **Documentation:** `docs/qr-menukort/` (plan, `admin.md`, `produktark.md`, `offentlig-side.md`)

## Loyalty (stempelkort)
- **Backend:** `src/lib/loyalty/stamp-card/*` (rules, counter, membership, admin; standard texts in `texts.ts` (pure) and `program-texts.ts` (server)), routes `src/app/api/merchant/loyalty/*` and `src/app/api/loyalty/[brandSlug]/*`
- **Admin:** `src/app/superadmin/loyalty/*` (overview, stamp card settings/members/log/text versions, customer score; texts card `stamp-card/program-texts-card.tsx`); standard text versions for superusers in `src/app/superadmin/settings/stamp-card-texts/*`
- **Counter view (phase 3):** `src/app/merchant/stamp-card/*` (page, `counter-view.tsx`, `lock-screen.tsx`, `qr-scanner.tsx`, `messages.ts`)

## People & Access
- **Users:** `src/app/superadmin/users/page.tsx`
- **Roles:** `src/app/superadmin/roles/page.tsx`

## Feedback (Questions)
- **List:** `src/app/superadmin/feedback/page.tsx`
- **Question Versions UI:** `src/app/superadmin/feedback/questions/page.tsx`
- **Question Form:** `src/components/superadmin/feedback-question-version-form.tsx`
- **Server Action:** `src/app/superadmin/feedback/actions.ts`

## Debug & System
- **Debug Endpoints:** `/api/debug/all/route.ts`
- **OpenAPI Spec:** `src/lib/openapi/spec.ts`, `src/app/api/docs/route.ts` (UI)
- **Firebase Admin Init:** `src/lib/firebase-admin.ts`

## Standard takeaway website (OF-221)
- Standard landing components: `src/components/storefront/*`
- Permission-scoped overview: `src/lib/superadmin/storefront-overview.ts`
- Public footer compatibility adapter: `src/lib/storefront-links.ts`
- Documentation: `docs/standard-takeaway-website.md`
