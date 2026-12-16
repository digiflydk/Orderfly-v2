import type { StandardDiscount } from '@/types';
import { promotionDate } from './promotion-date';
import { scheduledNow } from './promotion-schedule';

const list = <T>(value: unknown): T[] => Array.isArray(value) ? value : [];

/**
 * Stored standard-discount rows that apply now (#972). Pure: Firestore and the
 * storefront cache pass raw rows. Legacy rows are read defensively, so one old
 * record never breaks checkout: a single `referenceId` becomes `referenceIds`,
 * missing lists are empty. Dates, weekdays and time slots (also over midnight)
 * follow the shared `scheduledNow` rule.
 */
export function activeStandardDiscounts(rows: Record<string, any>[], deliveryType: 'pickup' | 'delivery', now = new Date()): StandardDiscount[] {
  return rows.flatMap(row => {
    const discount = {
      ...row, startDate: promotionDate(row.startDate), endDate: promotionDate(row.endDate),
      createdAt: promotionDate(row.createdAt), updatedAt: promotionDate(row.updatedAt),
      referenceIds: list<string>(row.referenceIds).length ? row.referenceIds : typeof row.referenceId === 'string' && row.referenceId ? [row.referenceId] : [],
      orderTypes: list(row.orderTypes), activeDays: list(row.activeDays), activeTimeSlots: list(row.activeTimeSlots),
    } as StandardDiscount;
    // The raw dates go to the shared schedule rule, so an unreadable date fails closed.
    // Callers read active rows only (`isActive == true` in the query).
    return discount.orderTypes.includes(deliveryType)
      && scheduledNow({ ...discount, startDate: row.startDate, endDate: row.endDate }, now) ? [discount] : [];
  });
}
