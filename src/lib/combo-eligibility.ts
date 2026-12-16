import type { ComboMenu } from '@/types';
import { scheduledNow } from './promotion-schedule';
import { comboMinimumAdjustments } from './combo-pricing';
import { assignedToLocation } from '@/lib/catalog/read-model';

type Schedule = Pick<ComboMenu, 'isActive' | 'brandId' | 'locationIds' | 'orderTypes' | 'activeDays' | 'activeTimeSlots'> & {startDate?: unknown; endDate?: unknown; isTestData?: boolean; dineInOnly?: boolean};
/** Orderable online now. A restaurant-only (dineInOnly) menu never is; only the QR menu card shows it.
 *  Like the storefront read, a menu is offered only at the locations it names (empty = none). */
export function comboEligible(combo: Schedule, scope: {brandId?: string; locationId: string; deliveryType?: 'pickup' | 'delivery'; now?: Date}) {
  return combo.isActive && combo.isTestData !== true && combo.dineInOnly !== true && (!scope.brandId || combo.brandId === scope.brandId) &&
    assignedToLocation(combo, scope.locationId) &&
    (!scope.deliveryType || combo.orderTypes?.includes(scope.deliveryType)) &&
    scheduledNow(combo, scope.now);
}

/**
 * The menu with only its available options (PO decision 2026-12-16): it stays offered while every group can
 * still be completed (its minimum met by available products); an optional group without any is left out.
 * Null when it cannot be completed or its catalog data cannot be priced, so the storefront never renders it.
 */
export function availableCombo<T extends Pick<ComboMenu, 'productGroups'>>(combo: T, products: Array<{id: string}>): T | null {
  const available = new Set(products.map(product => product.id));
  const productGroups = (combo.productGroups || [])
    .map(group => ({...group, productIds: [...new Set(group.productIds || [])].filter(id => available.has(id))}))
    .filter(group => group.productIds.length || (group.minSelection ?? 0) !== 0);
  if (!productGroups.length || productGroups.some(({minSelection = 0, productIds}) => !Number.isSafeInteger(minSelection) || minSelection < 0
    || productIds.length < Math.max(1, minSelection))) return null;
  const offered = {...combo, productGroups};
  try { comboMinimumAdjustments(offered); } catch { return null; }
  return offered;
}

export function comboProductsAvailable(combo: Pick<ComboMenu, 'productGroups'>, products: Array<{id: string}>) {
  return availableCombo(combo, products) !== null;
}
