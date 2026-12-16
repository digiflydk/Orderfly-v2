import { asDate } from '@/lib/loyalty/model';

// Win-back (owner decision 2026-12-16): a customer who has not bought for 3, 6
// or 9 weeks gets one Omnisend mail per stage. A Club member who returns after
// the 3-week mail and before the 6-week mail gets double stamps.
const DAY = 86_400_000;
export const WINBACK_STAGES = [{ stage: 1, weeks: 3 }, { stage: 2, weeks: 6 }, { stage: 3, weeks: 9 }] as const;
// A stage is sent within its first week only, so a run that was missed is
// caught up, while customers inactive long before launch are never mailed.
export const WINBACK_WINDOW = 7 * DAY;
const DOUBLE_FROM = 21 * DAY, DOUBLE_UNTIL = 42 * DAY;

/** Brands with win-back enabled, from the reviewed App Hosting configuration. */
export function winbackBrands(): string[] {
  return (process.env.ORDERFLY_WINBACK_BRANDS || '').split(',').map(id => id.trim()).filter(id => /^[A-Za-z0-9_-]{1,128}$/.test(id));
}
export const winbackEnabled = (brandId: string) => winbackBrands().includes(brandId);

type PurchaseSources = {
  customer?: { lastOrderDate?: unknown; externalPurchaseStats?: { dully?: { lastPurchaseAt?: unknown } } } | null;
  member?: { lastPurchaseAt?: number; lastActivityAt?: number } | null;
};
/** Latest purchase across Orderfly orders, imported Dully orders and Club purchase stamps. */
export function lastPurchaseAt({ customer, member }: PurchaseSources): number | null {
  const times = [
    asDate(customer?.lastOrderDate)?.getTime(),
    asDate(customer?.externalPurchaseStats?.dully?.lastPurchaseAt)?.getTime(),
    // Members stamped before the field existed fall back to their latest Club activity.
    member ? member.lastPurchaseAt ?? member.lastActivityAt : undefined,
  ].filter((t): t is number => typeof t === 'number' && Number.isFinite(t));
  return times.length ? Math.max(...times) : null;
}

/** The stage whose first week `now` falls in, or null. */
export function winbackStage(last: number | null, now: number) {
  if (last === null) return null;
  const gap = now - last;
  return WINBACK_STAGES.find(s => gap >= s.weeks * 7 * DAY && gap < s.weeks * 7 * DAY + WINBACK_WINDOW) ?? null;
}

/**
 * Stamps for a qualifying purchase: doubled when it is made 21–41 days after the
 * previous one, but never past the daily limit (`room` stamps left today, or null).
 */
export function purchaseStamps(stamps: number, last: number | null, now: number, room: number | null) {
  const due = last !== null && now - last >= DOUBLE_FROM && now - last < DOUBLE_UNTIL;
  return due ? Math.min(stamps * 2, room ?? Infinity) : stamps;
}

/** Last day a mailed code is valid (owner decision: 7 days), as shown in the mail, e.g. "23. december". */
export const codeExpiry = (sentAt: number) =>
  new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'long', timeZone: 'Europe/Copenhagen' }).format(new Date(sentAt + WINBACK_WINDOW));
