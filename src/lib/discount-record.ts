import type { Discount } from '@/types';
import { promotionDate } from './promotion-date';
import { discountApplicationType } from './promotion-rules';
import { upsellClientData } from './upsell-serialization';

/** Normalize the complete record, including nested audit timestamps, without writing it back. */
export function discountRecord(id: string, data: Record<string, any>): Discount {
  return {
    ...upsellClientData(data),
    id,
    applicationType: discountApplicationType(data),
    startDate: promotionDate(data.startDate),
    endDate: promotionDate(data.endDate),
    createdAt: promotionDate(data.createdAt) ?? null,
    updatedAt: promotionDate(data.updatedAt) ?? null,
  } as Discount;
}

/** What the basket needs to price a code in the browser; usage counters, history and the assigned customer stay on the server. */
export type CheckoutDiscount = Pick<Discount, 'id' | 'code' | 'applicationType' | 'discountType' | 'discountValue' | 'minOrderValue' | 'gameProductId' | 'allowStacking'>;
export function checkoutDiscount(d: CheckoutDiscount): CheckoutDiscount {
  return {
    id: d.id, code: d.code, applicationType: d.applicationType, discountType: d.discountType, discountValue: d.discountValue,
    ...(d.minOrderValue !== undefined ? { minOrderValue: d.minOrderValue } : {}), ...(d.gameProductId ? { gameProductId: d.gameProductId } : {}),
    allowStacking: d.allowStacking === true,
  };
}
