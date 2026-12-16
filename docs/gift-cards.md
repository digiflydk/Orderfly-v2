# Gavekort (gift cards)

Superadmin issues a gift card by hand to a named recipient, for example a competition winner. The recipient gets an e-mail with a QR code; staff redeem it once in the counter view (`/merchant/stamp-card`).

## Issue (SuperAdmin → Loyalitet → Gavekort, `/superadmin/loyalty/gift-cards`)

- Platform superadmin only (`requirePlatformSuperuser`), for brands where the actor holds `orderfly.stamp_cards:settings` brand-wide.
- Fields: recipient name and e-mail, title (what the card covers), description and terms (one line per point), last valid day (`YYYY-MM-DD`, valid through that whole Copenhagen day; not in the past) and an optional https booking link.
- A link can prefill the form: `?brand=<id>&title=…&description=…&terms=…&validUntil=…&bookingUrl=…&name=…&email=…`. Nothing is created or sent until the form is submitted.
- **Udsted og send gavekort** creates a live card. **Send testmail** creates a test card: the subject gets `[TEST] `, and the card can be scanned but never redeemed.
- Each filled-in form carries a random request key (new when a field changes or a card was created). A repeated request with the same key returns the same card and only resends its mail if it was not accepted (`giftCardRequests`), so an unknown result never creates a second card.
- The list shows code, recipient, validity, mail status and redemption. **Send igen** retries a mail that failed or whose result is unknown.

## Data and secrets

- A random 32-byte token is the QR secret. The card document id is `sha256(["gift-card", token])`; the token itself is kept (`pendingToken`) only until the mail is accepted by the notification platform, then removed. A retry reuses the same token and idempotency key, so the platform never delivers two different codes.
- A short code `GK-XXXX-XXXX` (alphabet without I, O, 0, 1) is the fallback when the QR code cannot be scanned; `giftCardCodes` keeps it unique per brand.
- Collections: `giftCards`, `giftCardCodes`, `giftCardRequests` (see [firestore-schema.md](firestore-schema.md)). Two winners per campaign, so growth is negligible.

## E-mail

Template `orderfly.gift_card.issued` in the central notification platform (Esmeralda Work release 1.4.0, digiflydk/esmeralda-restaurant-operations#545), sent through `NotificationPlatformClient` with the brand's loyalty mail mapping (`ORDERFLY_LOYALTY_NOTIFICATION_BRANDS`, otherwise `ORDERFLY_GAMES_NOTIFICATION_BRANDS`).

- Idempotency key `gift-card-<id>` (live) or `gift-card-test-<id>-1` (test); related entity `{type: 'gift_card', id}`.
- Variables (all strings): `brand_id`, `brand_name`, `logo_url` (brand logo if https, else empty), `name`, `title`, `description`, `terms`, `valid_until` (Danish date, e.g. "31. januar 2027"), `code`, `qr_url`, `booking_url` (may be empty), `mode` (`live`/`test`).
- `qr_url` is `https://orderfly.dk/api/gift-cards/qr/<token>`: a public PNG (480 px) of the payload `gavekort:<token>`. It reads no data and accepts only 64 lowercase hex characters.

## Redeem (counter view)

- **Scan QR-kode** accepts both stamp-card tokens and `gavekort:<token>`. **Søg e-mail eller gavekortkode** accepts an e-mail or a `GK-` code (any case).
- `POST /api/merchant/gift-cards/lookup` (`orderfly.stamp_cards:counter`) and `POST /api/merchant/gift-cards/redeem` (`orderfly.stamp_cards:redeem`), see [api-overview.md](api-overview.md). Same origin, session and per-transaction authorization as the stamp-card counter endpoints; lookups share the employee's lookup limit.
- The screen shows name, title, contents, validity and terms. Used, expired and test cards show why and offer no redemption. Redemption asks for confirmation, is single-use and is written to `auditLogs` (`module: 'gift_cards'`).
- The counter buttons follow the stamp-card program: if the brand's program is switched off at the counter, gift cards cannot be scanned there either.

## Tests

`tests/unit/gift-cards.cjs` (issue and mail contract, token handling, resend, lookup, single redemption, expiry, tenant and permission boundaries, QR image) and the gift card scenarios in `tests/unit/loyalty-counter-browser.cjs`.
