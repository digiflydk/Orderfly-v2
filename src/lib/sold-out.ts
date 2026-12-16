import { addDays, format, parseISO } from 'date-fns';
import { fromZonedTime, toZonedTime } from 'date-fns-tz';
import { clockMinutes, type KitchenHours } from '@/lib/orders/kds-settings';

/** "Udsolgt i dag" per location: product id -> marking, instants in ms since epoch. See docs/udsolgt-i-dag-analyse-og-plan.md. */
export type SoldOutItems = Record<string, { until: number; markedAt: number; markedBy: string }>;

const zone = 'Europe/Copenhagen';
const day = (date: string, offset: number) => format(addDays(parseISO(date), offset), 'yyyy-MM-dd');
const instant = (date: string, time: string) => fromZonedTime(`${date}T${time}:00`, zone).getTime();

/** The opening period that starts on a local date (it may end after midnight), or null when closed or invalid. */
function period(hours: KitchenHours, date: string): { start: number; end: number } | null {
  const row = hours[format(parseISO(date), 'eeee').toLowerCase()];
  if (!row?.isOpen) return null;
  const open = clockMinutes(row.open), close = clockMinutes(row.close);
  if (open === null || close === null) return null;
  return { start: instant(date, row.open), end: instant(close <= open ? day(date, 1) : date, row.close) };
}

/**
 * When a marking made at `now` expires, in Copenhagen time: during an opening period (an overnight period belongs to
 * the day it started), at the next opening after it; before today's opening, at the opening after today's (the whole
 * day); after today's period has ended or on a closed day, at the next opening. Before 05:00 with no period running,
 * it still counts as the previous evening (after closing), so it expires at the next opening. Without usable hours:
 * the next local midnight.
 */
export function soldOutUntil(openingHours: KitchenHours | undefined | null, now: Date): number {
  const local = toZonedTime(now, zone), today = format(local, 'yyyy-MM-dd'), at = now.getTime(), night = local.getHours() < 5;
  let skip = false;
  // Yesterday covers an overnight period still running; two weeks bound the scan (a location open one day a week).
  for (let offset = -1; openingHours && offset <= 14; offset++) {
    const next = period(openingHours, day(today, offset));
    if (!next || next.end <= at) continue;
    if (skip) return next.start;
    // A running period, or today's upcoming one (not at night), is the period the marking covers.
    if (next.start <= at || (offset === 0 && !night)) skip = true;
    else return next.start;
  }
  return instant(day(today, 1), '00:00');
}

/** Product ids whose marking has not expired; malformed entries are ignored. */
export function activeSoldOutIds(items: SoldOutItems | undefined | null, nowMs: number): string[] {
  if (!items || typeof items !== 'object') return [];
  return Object.entries(items).filter(([, item]) => typeof item?.until === 'number' && item.until > nowMs).map(([id]) => id);
}
