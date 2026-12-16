import { promotionDate } from './promotion-date';
import { restaurantClock } from './promotion-rules';

export type PromotionSchedule = {
  startDate?: unknown; endDate?: unknown;
  activeDays?: string[]; activeTimeSlots?: { start: string; end: string }[];
};
const WEEK = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

/**
 * The one schedule rule for combo menus, upsells and checkout prices: start/end date, weekdays and time
 * slots in restaurant time (Europe/Copenhagen). A slot that ends before it starts runs past midnight and
 * belongs to the weekday it starts on (Friday 22:00–02:00 covers Saturday 01:00). An unreadable date fails closed.
 */
export function scheduledNow(schedule: PromotionSchedule, now = new Date()): boolean {
  for (const [value, end] of [[schedule.startDate, false], [schedule.endDate, true]] as const) {
    if (value == null || value === '') continue;
    const date = promotionDate(value);
    if (!date || (end ? now > date : now < date)) return false;
  }
  const { day, time } = restaurantClock(now);
  const days = schedule.activeDays ?? [], slots = schedule.activeTimeSlots ?? [];
  const on = (weekday: string) => !days.length || days.includes(weekday);
  if (!slots.length) return on(day);
  const yesterday = WEEK[(WEEK.indexOf(day) + 6) % 7];
  return slots.some(({ start, end }) => start <= end
    ? on(day) && time >= start && time <= end
    : (on(day) && time >= start) || (on(yesterday) && time <= end));
}
