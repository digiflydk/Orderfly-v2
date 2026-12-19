# Win-back mails and double stamps

Owner decision 2026-12-16. A customer who has not bought for 3, 6 or 9 weeks gets one mail per stage from Omnisend. Club members who come back after the 3-week mail get double stamps. Orderfly decides who is due; Omnisend only sends the mail for each event.

## Enabling

`ORDERFLY_WINBACK_BRANDS` in `apphosting.yaml` lists the brand IDs (comma-separated). It is set to Esmeralda. An empty value turns off both the events and the double stamps. The brand also needs its Omnisend mapping in `ORDERFLY_OMNISEND_BRANDS`; without it nothing is scanned or sent.

## Last purchase

`lastPurchaseAt` (`src/lib/marketing/winback-rules.ts`) is the latest of:

- `customers.lastOrderDate`: paid Orderfly orders (settlement);
- `customers.externalPurchaseStats.dully.lastPurchaseAt`: Dully orders from the daily import ([customer-dully-purchases.md](customer-dully-purchases.md)); the owner approved this marketing use on 2026-12-16;
- `loyaltyMembers.lastPurchaseAt`: the latest Club purchase stamp (counter or Orderfly order). Welcome and profile bonuses, redemptions and corrections are not purchases and never count; counter purchases made before release 1.18.0 are not recorded, so those members are covered by their Orderfly and Dully orders until their next purchase stamp.

A customer with no purchase is never mailed.

## Stages and events

| Stage | Weeks without a purchase | Mail (Club member / not a member) |
|---|---|---|
| 1 | 3 | double stamp + free tiramisu / free tiramisu |
| 2 | 6 | 15 % / 15 % |
| 3 | 9 | 25 % / 25 % |

A stage is due only in its first week (for example day 21–27), so a missed run is caught up, while customers who were inactive long before the launch are not mailed. Each mail carries the customer's own single-use Mealo discount code (see *Discount codes*), redeemed in the Dully basket.

The worker (`src/lib/marketing/winback-worker.ts`) runs in the authenticated heartbeat `/api/internal/feedback/send`:

1. **Daily scan.** Once per Copenhagen day per brand (`marketingWinbackRuns/{brandId}_{day}`, retaken after a 10-minute lease) it reads the brand's `marketingContacts`, keeps contacts that are `synced`, not unsubscribed and still the customer's primary address, and queues one job per customer, stage and purchase cycle in `marketingWinbackOutbox` (deterministic ID, so a rerun queues nothing new).
2. **Dispatch.** Every heartbeat sends pending jobs as the custom Omnisend event `win-back` with `properties: { stage, weeks, member, code, expires }` (`expires` is the last valid day shown in the mail, 7 days after sending, owner decision 2026-12-16; Mealo codes have no expiry of their own, so the date is the stated offer, not a technical block) and a UUID `eventID` derived from the job. The dispatcher claims a job (`pending` → `dispatching`) in one transaction that rechecks the subscription, that the job is still inside its stage's 7-day window counted from the last purchase (not from when it was queued) and that no purchase happened since it was queued (otherwise `suppressed`), so a parallel dispatcher or a late opt-out can never send it. The same transaction assigns the customer a free code of the stage; without one the job stays pending (counted as `noCode`) until codes are imported or the window ends. Each stage is fetched as its own batch of 50, so a depleted stage never holds back the others. If Omnisend cannot be reached, no job changes and they are retried every minute until the window ends. Any error after the send started marks the job `uncertain` and it is never resent, because Omnisend does not deduplicate automation events.

In Omnisend, the automations trigger on `win-back` and filter on `stage` and `member`. They were enabled on 2026-12-19; mails go out only once codes are imported.

**Test mails.** On `/superadmin/marketing` a superadmin enters a recipient and presses "Send 6 testmails" (`POST /api/superadmin/marketing/winback-test`). Orderfly sends the real `win-back` event for each stage, member and not, with the code `TESTKODE` and a real expiry date, so the live automations send the six mails exactly as customers get them. The address must be a subscribed Omnisend contact (otherwise Omnisend would not mail it and would create a stray contact). No job or Mealo code is touched, and nothing is recorded in Orderfly.

## Discount codes

Mealo has three win-back campaigns with single-use codes (tiramisu, 15 %, 25 %; one code per order, no expiry). Orderfly cannot create Mealo codes, and the public repository must not hold them, so a superadmin imports Mealo's code list on `/superadmin/marketing` ("Win-back-rabatkoder", CSV `code,tier`, tiers `tiramisu`, `15pct`, `25pct`). `POST /api/superadmin/marketing/winback-codes` (verified superadmin, same origin, at most 200 kB, the whole file is rejected on any invalid line) stores each code once in `marketingWinbackCodes/{brandId}_{code}` (`free` → `assigned` with `jobId`, `customerId`); a code that already exists keeps its state, so re-importing a list is safe. `GET` returns the free codes per stage. A code is assigned only when its job is claimed for sending and is never reused. Redemption shows on the imported Dully orders (`discountAmount`, `campaignName`).

## Double stamps

When win-back is enabled, a purchase stamp (counter, `grantStamp`, or paid Orderfly order, `prepareOrderStamps`) made 21–41 days after the previous purchase gives twice the program's stamps. That is after the 3-week mail and before the 6-week mail. The stamp event carries `winback: true`; the counter receipt shows "Velkommen tilbage – dobbelt stempel" and the member's history "Stempel – velkommen tilbage". The doubled stamps count towards the day's stamp total and never exceed the daily limit: the bonus is cut to what is left of it. Every purchase stamp sets `loyaltyMembers.lastPurchaseAt`.

## Verification

`tests/unit/marketing-winback.cjs` covers the stage windows, the last-purchase sources, the daily scan (subscribed, unsubscribed, pending, foreign brand, never bought, too old), idempotent reruns, the six test mails and their route's authorization, suppression after a new purchase, a provider outage and expiry after the window, a dispatcher that lost the race, no resend after an uncertain send, one unique code per mail, waiting without free codes, safe re-import and the import route's authorization and file validation. `loyalty-stamp-card-counter.cjs` and `settlement-preparation.cjs` cover double stamps at 21–41 days, the Dully purchase as previous purchase and the disabled switch.

Live: after deployment, the heartbeat response shows `winback` counts, and Omnisend shows the `win-back` events on contacts (event metadata and a segment on the event) before any automation is enabled.
