import { upsellTriggered, upsellParentEligible, upsellUnitCap } from './upsell-rules';
import { discountedUnit, ore } from './money';
import type { MinimalCartItem, StandardDiscount, Upsell } from '@/types';
import { scheduledNow } from './promotion-schedule';

export type CatalogPriceLine = {
  id: string; categoryId?: string; tags: string[]; isCombo: boolean; price: number;
};
type Scope = { brandId: string; locationId: string; deliveryType: 'pickup' | 'delivery'; now?: Date };
/** An upsell price a line may have, for at most `units` of it (Infinity when the offer gives no discount). */
export type UpsellOffer = { upsellId: string; unit: number; units: number };

/**
 * Per line: the standard minimum unit price, the upsell offers it is eligible for and the offer it draws on.
 * PO decision 2026-12-16: an upsell discounts at most as many units as trigger it. An upsell line (one with an
 * upsellId) priced below its standard price draws on those units in basket order (its own upsell first, else the
 * cheapest with units left), so a later line gets only what is left.
 * Catalog records and campaign rows are loaded by the server, never from the request.
 */
export function checkoutLinePrices(items: MinimalCartItem[], catalog: CatalogPriceLine[], discounts: StandardDiscount[], upsells: Upsell[], scope: Scope) {
  const now = scope.now || new Date();
  const active = (d: StandardDiscount | Upsell) => d.isActive && d.brandId === scope.brandId && Array.isArray(d.locationIds) && d.locationIds.includes(scope.locationId) &&
    Array.isArray(d.orderTypes) && d.orderTypes.includes(scope.deliveryType) && scheduledNow(d, now);
  const standardPrices = catalog.map(line => discounts.filter(d => active(d) && !line.isCombo &&
    ((d.discountType === 'product' && d.referenceIds.includes(line.id)) || (d.discountType === 'category' && !!line.categoryId && d.referenceIds.includes(line.categoryId))))
    .reduce((price,d) => Math.min(price,discountedUnit(line.price,d.discountMethod,d.discountValue)),line.price));
  // Legacy campaign rows may lack a list; read them as empty so one old row cannot break every checkout.
  const list = <T,>(value: T[] | undefined) => Array.isArray(value) ? value : [];
  const live = upsells.filter(active).map(upsell => ({ ...upsell, offerProductIds: list(upsell.offerProductIds),
    offerCategoryIds: list(upsell.offerCategoryIds), triggerConditions: list(upsell.triggerConditions) })), used = new Map<string, number>();

  return items.map((item, index) => {
    const line = catalog[index];
    if (!line || !Number.isFinite(line.price) || line.price < 0 || !Number.isSafeInteger(item.quantity) || item.quantity <= 0 ||
        !Number.isFinite(item.unitPrice) || item.unitPrice < 0 || !Number.isFinite(item.totalPrice) || item.totalPrice < 0) throw new Error('Invalid basket price or quantity.');
    const standard = standardPrices[index];
    const offers: UpsellOffer[] = line.isCombo ? [] : live.flatMap(upsell => {
      const offered = upsell.offerType === 'product' ? upsell.offerProductIds.includes(line.id) : !!line.categoryId && upsell.offerCategoryIds.includes(line.categoryId);
      if (!offered || !upsellParentEligible(upsell, live, items, catalog, standardPrices) || !upsellTriggered(upsell, line.id, items, catalog, standardPrices)) return [];
      const unit = discountedUnit(line.price, upsell.discountType, upsell.discountValue);
      const units = unit < line.price ? Math.max(0, upsellUnitCap(upsell, line.id, items, catalog, standardPrices) - (used.get(upsell.id) ?? 0)) : Infinity;
      return [{ upsellId: upsell.id, unit, units }];
    });
    // Only an accepted upsell line (one with an upsellId) may claim upsell units; a standard discount alone never does.
    const candidates = item.upsellId && ore(item.unitPrice) < ore(standard) ? offers.filter(offer => offer.units > 0 && offer.unit < standard) : [];
    const claimed = candidates.find(offer => offer.upsellId === item.upsellId) ?? candidates.sort((a, b) => a.unit - b.unit)[0];
    if (claimed && Number.isFinite(claimed.units)) used.set(claimed.upsellId, (used.get(claimed.upsellId) ?? 0) + Math.min(item.quantity, claimed.units));
    return { standard, offers, claimed };
  });
}

/** The lowest unit price of each line: the price of the upsell whose units the line claimed, when it covers the whole line. */
function lineMinimums(items: MinimalCartItem[], lines: ReturnType<typeof checkoutLinePrices>, verifiedUpsellIds?: Set<string>, verifiedLines?: Set<number>) {
  return lines.map(({ standard, offers, claimed }, index) => {
    const quantity = items[index].quantity, upsellId = items[index].upsellId;
    if (offers.some(offer => offer.upsellId === upsellId && offer.units >= quantity)) { verifiedUpsellIds?.add(upsellId!); verifiedLines?.add(index); }
    return ore(Math.min(standard, claimed && claimed.units >= quantity ? claimed.unit : standard)) / 100;
  });
}
export function minimumCheckoutPrices(items: MinimalCartItem[], catalog: CatalogPriceLine[], discounts: StandardDiscount[], upsells: Upsell[], scope: Scope) {
  return lineMinimums(items, checkoutLinePrices(items, catalog, discounts, upsells, scope));
}

export function validateCheckoutPrices(items: MinimalCartItem[], catalog: CatalogPriceLine[], discounts: StandardDiscount[], upsells: Upsell[], scope: Scope, verifiedLines?: Set<number>) {
  const verifiedUpsellIds = new Set<string>();
  const lines = checkoutLinePrices(items, catalog, discounts, upsells, scope);
  const minimums = lineMinimums(items, lines, verifiedUpsellIds, verifiedLines);
  items.forEach((item, index) => {
    const minimum = minimums[index];
    // A newly activated/better item offer must also invalidate an older, higher quote.
    if (!catalog[index].isCombo && ore(item.unitPrice) > ore(lines[index].standard)) {
      throw new Error('Priser eller tilbud er ændret. Opdatér kurven, før du fortsætter.');
    }
    // More units at the upsell price than the units that trigger it.
    const capped = lines[index].offers.find(offer => ore(offer.unit) <= ore(item.unitPrice) && offer.units < item.quantity);
    if (ore(item.unitPrice) < ore(minimum) && capped) {
      throw new Error(`Tilbudsprisen gælder højst ${capped.units} stk. Opdatér kurven, før du fortsætter.`);
    }
    // Round a unit once, before quantity. Eligibility never bypasses this floor.
    if (ore(item.unitPrice) < ore(minimum) ||
        ore(item.totalPrice) < ore(item.unitPrice) * item.quantity) {
      throw new Error('Basket prices have changed. Please refresh your basket.');
    }
  });
  return [...verifiedUpsellIds];
}

/** Verified upsell merchandise after item discounts, before order-wide discounts and fees. */
export function verifiedUpsellAmount(items: MinimalCartItem[], verifiedLines: Set<number>): number {
  return items.reduce((sum, item, index) => sum + (verifiedLines.has(index) ? ore(item.totalPrice) : 0), 0) / 100;
}
