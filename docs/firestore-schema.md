# Firestore Schema (Orderfly)

## Collection: `brands`
Stores information about each restaurant brand on the platform.

| Field | Type | Required | Notes |
|---|---|---|---|
| `name` | string | ✅ | Public brand name (e.g., "Gourmet Burger") |
| `slug` | string | ✅ | URL-friendly identifier (e.g., "gourmet-burger") |
| `companyName` | string | ✅ | Legal company name |
| `companyRegNo` | string | ✅ | CVR / Organization number |
| `ownerId` | string | ✅ | Reference to `users` collection |
| `status` | string | ✅ | `active`, `pending`, `suspended` |
| `subscriptionPlanId`| string | | Reference to `subscription_plans` |
| `...` | | | See `src/types.ts` for a complete list |

---

## Collection: `locations`
Stores details for each physical restaurant location.

| Field | Type | Required | Notes |
|---|---|---|---|
| `brandId` | string | ✅ | Reference to `brands` collection |
| `name` | string | ✅ | Location name (e.g., "Copenhagen K") |
| `slug` | string | ✅ | URL-friendly identifier |
| `address` | string | ✅ | Full street address |
| `isActive` | boolean | ✅ | `false` = closed: the menu route, its checkout and the QR menu card are not found, and checkout rejects orders |
| `openingHours` | map | ✅ | Nested object with hours for each day |
| `deliveryFee` | number | ✅ | |
| `minOrder` | number | ✅ | |
| `...` | | | See `src/types.ts` for a complete list |

---

## Collection: `products`
The global catalog of all menu items across all brands. Which products a location shows and accepts is decided by the catalog read model (`docs/catalog-read-model.md`).

| Field | Type | Required | Notes |
|---|---|---|---|
| `brandId` | string | ✅ | Reference to `brands` collection |
| `locationIds` | string[] | | Empty or missing = every location of the brand (products only; see below) |
| `categoryId` | string | ✅ | Reference to `categories`. The menu shows, and checkout accepts, a standalone product only while this category is active and assigned to the location |
| `productName` | string | ✅ | |
| `price` | number | ✅ | Base price for pickup |
| `priceDelivery` | number | | Optional delivery-specific price |
| `priceMenuCard` | number | | Optional dine-in price shown only on the QR menu card; absent = `price`. Never used for ordering or checkout |
| `dineInOnly` | boolean | | "Kun i restauranten" (1.12.0): shown on the QR menu card only, never sold in the webshop (category cards, offers, search, product links, upsells, linked options, cart restore and checkout reject it; `src/lib/online-product.ts`). Absent = false |
| `translations.en.productName` | string ≤ 120 | | Person-written English name for the QR menu card; absent = the stored menu-card translation (`menuCardTranslations`), else the Danish name |
| `translations.en.description` | string ≤ 1000 | | Person-written English description for the QR menu card; absent = the stored menu-card translation (`menuCardTranslations`), else the Danish description |
| `isActive` | boolean | ✅ | Controls visibility on menu |
| `comboOnly` | boolean | | Combo component only; never sold on its own |
| `isTestData` | boolean | | QA fixture; never shown or accepted (also detected by name/description, `src/lib/synthetic-product.ts`) |
| `priceMenuCard`, `toppingGroupConditions`, `toppingOverrides`, `isFeatured`, `isNew`, `isPopular`, `imageUrl`, `description` | | | See `Product` in `src/types.ts` |
| `toppingGroupIds`| string[] | | Reference to `topping_groups` |
| `allergenIds` | string[] | | Reference to `allergens` |
| `sortOrder`| number | | Used for drag-and-drop sorting |

---

## Collection: `allergens`
Global allergen list shared by all brands (edited by platform superusers).

| Field | Type | Required | Notes |
|---|---|---|---|
| `allergenName` | string | ✅ | Danish name |
| `icon` | string | | Icon name |
| `isActive` | boolean | ✅ | Inactive allergens are hidden from the public API |
| `translations.en.allergenName` | string ≤ 60 | | English name for the QR menu card; absent = the stored menu-card translation (`menuCardTranslations`), else the Danish name |

---

## Collection: `brands/{brandId}/menuCards` (QR-menukort)
One document per location, ID `{locationId}` (`menuCardPath` in `src/lib/menu-card/schema.ts`). Server-only like every collection; written by `/superadmin/menu-cards` (`src/lib/menu-card/admin.ts`) and read by the public page `/menukort/{location}`. It stores product and menu (Combo Deal) IDs only, never copies of names, prices or images. No index is needed (direct document read).

| Field | Type | Required | Notes |
|---|---|---|---|
| `brandId`, `locationId` | string | ✅ | Match the path; the location is an active location of the brand when saved |
| `published` | boolean | ✅ | Unpublished = the public page is 404 (except the admin preview) |
| `showImages` | boolean | | Shows dish photos on the guest card (dishes, menus, categories, dish sheet); `false` = a classic card without photos, the cover keeps its photo. Absent on cards saved before the setting existed (= true) |
| `coverProductId` | string \| null | ✅ | Dish on the cover |
| `coverComboId` | string \| null | | Menu (`comboMenus`) on the cover instead of a dish; at most one of the two is set. Absent on cards saved before 1.11.0 (= null) |
| `sections` | `{id, title: {da, en?}, productIds[], comboIds[]}`[] | ✅ | At most 30 sections of 60 products and 30 menus; a product and a menu appear once on the card. Every product ID was a product of the brand sold at the location when saved; every `comboIds` entry was a `comboMenus` document of the brand whose `locationIds` contains the location. `comboIds` is absent on cards saved before 1.11.0 (= none) |
| `revision` | number | ✅ | Counts up on every save; a save with an older revision is rejected (two editors cannot overwrite each other) |
| `updatedAt`, `updatedBy` | timestamp, string | ✅ | Server time and the actor ID of the last save |

The menu-card module never writes products. Person-written English lives on the products' and allergens' `translations.en` fields (product sheet, allergen sheet).

## Collection: `brands/{brandId}/menuCardTranslations` (QR-menukort, English released by Work)
One document per card, ID `{locationId}` (`menuCardTranslationsPath` in `src/lib/menu-card/translations.ts`). Server-only; written only by reviewed migrations in a release (owner decision 2026-12-14, 1.11.1), never by the app, which never calls AI for the menu card. Read uncached by the public page.

| Field | Type | Required | Notes |
|---|---|---|---|
| `brandId`, `locationId` | string | ✅ | Match the path |
| `entries` | `{da, en}`[] | | English for Danish texts on the card, keyed by the exact Danish text: category title `title.da`, dish `productName`, trimmed `description`, allergen `allergenName`, menu `comboName`, trimmed menu `description`, trimmed group `groupName` and the `productName` of the menus' dishes. Person-written English on the product, section or allergen wins; a Danish text without an entry is shown in Danish |

---

## Collection: `categories`
Used to group products on the menu page.

| Field | Type | Required | Notes |
|---|---|---|---|
| `brandId` | string | ✅ | Owning brand; a legacy category without `brandId` is shared by the brands of its locations |
| `locationIds` | string[] | ✅ | The locations the category appears in; empty = none |
| `categoryName` | string | ✅ | |
| `description` | string | | |
| `sortOrder` | number | | Used for drag-and-drop sorting |
| `isActive` | boolean | ✅ | `false` hides the category and its products on the menu, and checkout refuses those products |
| `icon` | string | | Lucide icon name |

A location without any shown category lists every available product under one virtual "Menu" category (`__virtual_menu__`), and then no category restricts ordering.

---

## Collection: `topping_groups` and `toppings`
Option groups (`topping_groups`: `groupName`, `displayName`, `kind`, `selectionMode`, `minSelection`, `maxSelection`, `sortOrder`, `locationIds`) and their options (`toppings`: `groupId`, `toppingName`, `price`, `maxQuantity`, `isDefault`, `isActive`, optional linked `productId`, `locationIds`). Both apply only at the locations they name (empty = none). A product attaches groups with `toppingGroupIds`; see `ToppingGroup` and `Topping` in `src/types.ts`.

---

## Meaning of an empty `locationIds`

| Collection | Empty or missing `locationIds` |
|---|---|
| `products` | Every location of the product's brand |
| `categories`, `comboMenus`, `discounts`, `standardDiscounts`, `topping_groups`, `toppings`, `upsells` | No location: the record is not shown or accepted anywhere. The admin forms for combo menus and discounts require at least one location |

The predicates are `soldAtLocation` (products) and `assignedToLocation` (everything else) in `src/lib/catalog/read-model.ts`.

---

## Collection: `orders`
Stores all customer orders after successful payment.

| Field | Type | Required | Notes |
|---|---|---|---|
| `brandId` | string | ✅ | |
| `locationId`| string | ✅ | |
| `customerId`| string | ✅ | Reference to `customers` collection |
| `status`| string | ✅ | Enum: `Received`, `In Progress`, `Ready`, `Completed`, `Canceled` |
| `paymentStatus`| string | ✅ | Enum: `Paid`, `Pending`, `Failed` |
| `totalAmount` | number | ✅ | Final amount charged |
| `productItems`| array | ✅ | Array of `MinimalCartItem` objects |
| `paymentDetails`| map | ✅ | Subtotal, discounts, fees, etc. |
| `createdAt`| timestamp | ✅ | Server-generated timestamp |

**Example Document:**
```json
{
  "id": "ORD-123456",
  "status": "Completed",
  "paymentStatus": "Paid",
  "totalAmount": 245.50,
  "customerName": "John Doe",
  "productItems": [
    { "name": "Margherita", "quantity": 1, "price": 89 },
    { "name": "Coke", "quantity": 2, "price": 25 }
  ]
}
```

---

## Collection: `customers`
Aggregates data for each unique customer.

| Field | Type | Required | Notes |
|---|---|---|---|
| `email` | string | ✅ | Unique identifier |
| `fullName`| string | ✅ | |
| `phone`| string | ✅ | |
| `totalOrders`| number | ✅ | Aggregated count |
| `totalSpend`| number | ✅ | Aggregated sum |
| `lastOrderDate`| timestamp | | |
| `loyaltyScore`| number | | Calculated score (0-100) |
| `loyaltyClassification`| string | | `New`, `Occasional`, `Loyal`, `At Risk` |
| `pendingNewsletterDiscountId` | string | | Retains newly granted incentive eligibility across canceled checkout retries; paid usage remains authoritative |
| `marketingConsent`| boolean | | Customer has opted in to marketing/newsletters |
| `discountUsage`| map | | Discount document ID to successful-use count; updated after paid checkout |

## Collection: `feedbackSettings`

One document per brand. `questionVersionId` optionally assigns an active feedback question version to that brand. The document also owns public-review activation, feedback-mail activation, automatic invitation delay, reminder settings, language and optional thank-you behavior. Server-side writes validate brand scope and question-version compatibility.

## Collections: `feedbackMailJobs` and `orderNotificationJobs`

Durable, idempotent notification outboxes. Jobs store source identifiers, state, attempts, timestamps and an opaque event ID. `orderNotificationJobs.kind` is `orderConfirmation` (paid order, id from `['order-confirmation', brandId, orderId]`) or `pickupReceived` (accepted pay-at-pickup order, id from `['pickup-received', brandId, orderId]`). Recipient email and signed feedback URL are resolved from authoritative records immediately before dispatch and are not stored in admin projections. `accepted` means accepted by the central mPanel queue; Mailtrap delivery remains authoritative in mPanel.

## Collection: `marketingOrderOutbox`

Consent-gated Omnisend paid-order delivery queue. Each deterministic job stores
only brand, location, order and customer identifiers, the event time, an opaque
event ID, state, attempts and lease timestamps. The worker resolves the current
customer and immutable invoice, rechecks paid/canceled state and current synced
email consent, and then sends Omnisend's native `paid for order` event. Unknown
post-dispatch outcomes enter terminal `uncertain` state to prevent duplicate
real-time automation. Clients must have no direct read or write access.

---

## Stamp-card collections (stempelkort phase 1)

Server-only, like every other collection (`firestore.access.rules` denies browser access). Times are epoch milliseconds and money is integer øre. Every document carries `brandId` and, where relevant, the tenant snapshot `companyId`. Types are in `src/lib/loyalty/stamp-card/model.ts`.

| Collection | ID | Content |
|---|---|---|
| `loyaltyPrograms` | `{brandId}` | `{brandId, version, settings, texts}`. `settings` follows `programSettingsSchema`. A missing document means an inactive program. Written by the admin settings (PR 4). `settings.counterIdleMinutes` (1–60, default 5) locks the counter view after inactivity; versions saved before the field existed read as 5. Standard texts: `settings.consentText`, `consentHelp`, `termsAccept` and `terms` are templates with placeholders (`src/lib/loyalty/stamp-card/texts.ts`), and `settings.minimumAge` (13–99, default 15) fills `{aldersgrænse}`. `texts` is `{version, effectiveFrom, key, templateVersion}`: the published text version, set only by the server. It counts up when an active program is saved with a different text key (the templates plus the settings they mention). `templateVersion` is the standard version the texts are an unchanged copy of, or `null`. Documents saved before the fields existed read as version 0 with an empty explanation and the default acceptance text. A program that was active before text versions keeps its saved texts as the baseline key on its first save, and its first active save publishes version 1. Members who signed up before that have `textVersion: 0`; the texts they saw are still stored in `loyaltyRenderedTexts`. |
| `loyaltyMembers` | random | `customerId`, `name`, `normalizedEmail`, `status` (`active`/`deleted`), `joinedAt`, `currentCardId`, `stampDay`/`stampsOnDay` for the optional daily limit, `consent` (`given`/`withdrawn`, time, source `portal`/`omnisend`, consent event and text version), `termsVersion`, `textVersion` and `textHash` (the published text version and filled texts shown at sign-up), `sessionEpoch` and `lastActivityAt` (latest stamp, redemption or correction). Deletion keeps only `companyId`, `brandId`, `status`, `joinedAt`, `deletedAt` and the epoch, so the log stays pseudonymous. |
| `loyaltyProgramVersions` | `{brandId}_{version}` | Immutable snapshot of each saved program version (settings and `texts`) with the employee and time. The settings change itself is logged as a `settings_changed` event with every field's old and new value and the text version. |
| `loyaltyTextVersions` | `{brandId}_{textVersion}` | Immutable record of each published text version: `templates` (the four templates), `rendered` (filled with the brand details at publication), `renderedHash`, `effectiveFrom`, `templateVersion`, `programVersion` and the employee. Shown under Stempelkort → Tekstversioner. |
| `loyaltyRenderedTexts` | sha256 of brand, text version and text hash | `{brandId, textVersion, hash, texts}`: one filled variant of a text version. Created at publication, and at sign-up when brand details changed after publication. A member's `textHash` points to the variant they accepted. |
| `loyaltyMemberIdentities` | `sha256(["loyalty-member", brandId, email])` | `{brandId, memberId}`. Prevents duplicates and powers e-mail lookup. |
| `loyaltyCards` | random | The card freezes the rules it was issued under: `programVersion`, `stampsRequired`, `crossLocation`, `cardValidityMonths`, `rewardValidityMonths`, reward snapshot. Also `stamps`, `status` (`active`/`completed`/`expired`), `locationId` (bound location or `null`), `lastStampAt` and `expiresAt` (`null` until the first stamp). |
| `loyaltyRewards` | `sha256([eventId, "reward", n])` | Reward snapshot, `description`, `locationId`, `earnedAt`, `expiresAt`, `status` (`available`/`redeemed`/`expired`/`cancelled`) and the redeeming employee and location. |
| `loyaltyEvents` | `sha256([operation, brandId, idempotencyKey])` or a deterministic job key | Append-only log with tenant, brand, member, type, quantity, amount, channel, source, location, employee ID and name, reason, idempotency key, request hash, card and reward. The primary event stores the operation's `result` receipt. |
| `loyaltyQrTokens` | `sha256(["qr", token])` | `{brandId, memberId, createdAt, expiresAt, usedAt}`. The raw token is never stored; it is valid for 60 seconds and consumed by the first lookup. |
| `giftCards` | `sha256(["gift-card", token])` | `{brandId, code, name, email, title, description, terms, validUntil (YYYY-MM-DD, Copenhagen), bookingUrl, mode: live\|test, status: issued\|redeemed, pendingToken (only until the mail is accepted), mailState, mailError, mailAttempts, createdAt, createdBy, redeemedAt, redeemedBy, redeemedLocationId, redeemKey}`. Issued by hand in superadmin; see [gift-cards.md](gift-cards.md). |
| `giftCardCodes` | `sha256(["gift-card-code", brandId, code])` | `{brandId, giftCardId}`. Makes the short code unique per brand and finds the card from a typed code. |
| `giftCardRequests` | `sha256(["gift-card-request", brandId, live\|test, requestKey])` | `{brandId, giftCardId, createdAt}`. One per filled-in issue form, so a repeated request returns the same card. |
| `loyaltyRateLimits` | `sha256([scope, key, window])` | Fixed-window counters: employee lookups (60/min), sign-up per IP (20/h), login links per e-mail (5/h) and per IP (30/h), link verification per IP (30/h), QR tokens per member (20/min). Keys are hashed, so no raw e-mail or IP is stored. |
| `loyaltyLoginTokens` | `sha256(["login", token])` | `{brandId, memberId, createdAt, expiresAt (15 min), usedAt}`. Single use. |
| `loyaltySessions` | `sha256(["session", token])` | `{brandId, memberId, epoch, createdAt, expiresAt (program sessionDays, default 180 days), revokedAt}`. The raw token exists only in the `__Host-orderfly-loyalty` cookie. |
| `loyaltyMailOutbox` | same ID as the login token | Login mail job. It holds the link only until it is accepted, expires or fails permanently. States: `pending`, `dispatching`, `accepted`, `failed`, `uncertain`, `expired`. |

Newsletter consent from the program uses the existing `marketingConsents`, `marketingOutbox` and `marketingContacts` with `source: 'loyalty'`, the program's consent text and a version derived from that text. A portal opt-out is a consent event with `action: 'unsubscribe'`.

Required composite indexes for the expiry job and the reward lookup are listed in `docs/loyalty-firestore-indexes.json`. Add them additively to the production data project `orderfly-39325`; the file is not a full index inventory. Create them with the manual GitHub workflow **Firestore indexes** (`.github/workflows/firestore-indexes.yml`, script `scripts/firestore-indexes.mjs`): it creates only missing indexes from the chosen `docs/*-firestore-indexes.json` files, never deletes one, and waits until all are `READY`. Locally, the same script runs with `FIRESTORE_ACCESS_TOKEN=$(gcloud auth print-access-token) node scripts/firestore-indexes.mjs docs/loyalty-firestore-indexes.json`. The script first logs which principal it uses (`account <client_email> (key project <id>), target project orderfly-39325`, or the principal of `FIRESTORE_ACCESS_TOKEN` when that variable is set and takes precedence); the account e-mail and project ids are not secret. The CI key belongs to a service account in another Firebase project, so that account needs the IAM role **Cloud Datastore Index Admin** in `orderfly-39325`. If it is missing, the run stops at the first index with `HTTP 403 <Google's error message>. If the role is missing, grant "Cloud Datastore Index Admin" in orderfly-39325 to <principal>`; when Google's message points to a missing permission, grant that role to the named principal in Google Cloud IAM for `orderfly-39325` and rerun the workflow (existing indexes are reported as `exists`). Other 403 causes, such as a disabled Firestore API or an organization policy, are named in Google's message and are not fixed by the role. Do not deploy these partial files with `firebase deploy --only firestore:indexes`, which offers to delete every index not in the file.

## Collection: `discounts`
Defines customer-entered discount codes and automatic newsletter-signup incentives.

| Field | Type | Required | Notes |
|---|---|---|---|
| `brandId` | string | ✅ | Tenant scope |
| `locationIds` | string[] | ✅ | Eligible restaurant locations |
| `applicationType` | string | ✅ | `code` or `newsletter_signup` |
| `code` | string | ✅ | Entered by the customer for `code`; internally `NEWSLETTER_SIGNUP` for newsletter incentives |
| `discountType` | string | ✅ | `percentage` or `fixed_amount` |
| `discountValue` | number | ✅ | Percentage or DKK amount |
| `minOrderValue` | number | | Minimum eligible basket value |
| `orderTypes` | string[] | ✅ | `pickup`, `delivery`, or both |
| `usageLimit` | number | ✅ | Global successful-use limit; `0` means unlimited |
| `perCustomerLimit` | number | ✅ | Successful-use limit per customer; newsletter incentives default to `1` |
| `usedCount` | number | ✅ | Incremented by the paid-order webhook |
| `isActive` | boolean | ✅ | Controls checkout eligibility |

---

## Collection: `standardDiscounts`
Defines automatic discounts (e.g., "2-for-1 Tuesdays").

| Field | Type | Required | Notes |
|---|---|---|---|
| `brandId` | string | ✅ | |
| `locationIds`| string[] | ✅ | |
| `discountType`| string | ✅ | `product`, `category`, `cart`, `free_delivery` |
| `referenceIds`| string[] | | IDs of products/categories this applies to. Legacy rows with a single `referenceId` are read as `[referenceId]` (#972) |
| `discountMethod`| string | ✅ | `percentage`, `fixed_amount` |
| `discountValue`| number | | |
| `minOrderValue`| number | | Required for cart/delivery discounts |
| `isActive`| boolean | ✅ | |

---

## Collection: `comboMenus`
Defines combo meal deals (Combo Deals).

| Field | Type | Required | Notes |
|---|---|---|---|
| `brandId` | string | ✅ | |
| `locationIds`| string[] | ✅ | Locations offering the menu; empty = none (storefront, cart restore, checkout and QR menu card) |
| `comboName` | string | ✅ | |
| `pickupPrice`| number | ✅ | |
| `productGroups`| array | ✅ | Defines the structure of the combo |
| `orderTypes` | (`pickup` \| `delivery`)[] | ✅ | Online fulfillment types; ignored when `dineInOnly` is true |
| `excludedToppingGroupIds` | string[] | | Optional topping groups the combo builder does not offer inside this menu because it already covers them (e.g. extra drinks when a drink is included); earlier choices from them are dropped, required groups stay. Not read by checkout or the QR menu card. Absent = none (#975) |
| `dineInOnly` | boolean | | "Kun i restauranten": shown on the QR menu card only, never offered or accepted online (storefront, cart restore, checkout). Absent = false |

---

## Collection: `settings`
Stores platform-wide settings (e.g., payment keys, languages).

| Document ID | Purpose |
|---|---|
| `general` | Website title, contact info, opening hours |
| `branding` | Platform logo, favicon, and main heading |
| `payment_gateway`| Stripe API keys (test and live) |
| `analytics`| Global GA4/GTM tracking IDs |
| `languages`| Supported languages for UI and feedback |
| `loyalty` | Weights and thresholds for loyalty score calculation |

---

## Collection: `users` & `roles`
Manages admin access control.

| Collection | Key Fields | Notes |
|---|---|---|
| **users** | `name`, `email`, `roleIds[]` | RoleIds reference the `roles` collection. |
| **roles** | `name`, `permissions[]` | Permissions is an array of strings (e.g., `products:create`). |
