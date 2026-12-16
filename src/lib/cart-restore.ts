import { comboSelectionAdjustments } from './combo-pricing';
import { resolveComboProductModifiers } from './combo-modifiers';
import { resolveToppingOptions, cartTopping, toppingSelectionError } from './topping-options';
import { money, ore, sumMoney } from './money';
import type { CartItem, Category, ComboMenu, Product, StandardDiscount, Topping, ToppingGroup, Upsell } from '@/types';
import type { CartChoice } from './cart-snapshot';
import { checkoutLinePrices, minimumCheckoutPrices } from './checkout-price-validation';
import { comboEligible } from './combo-eligibility';
import { isSyntheticProduct } from './synthetic-product';
import { orderableOnline } from '@/lib/online-product';
import { inMenuCategory, menuCategoryIds, optionGroupInScope, productAvailableAt } from '@/lib/catalog/read-model';

export type RestoreCatalog = {
  products: Product[]; combos: ComboMenu[]; toppings: Topping[]; groups: ToppingGroup[]; discounts: StandardDiscount[]; upsells: Upsell[];
  /** The location's categories. A standalone product is accepted only in a category the menu shows; omitted = none shown (virtual menu). */
  categories?: Category[];
  /** "Udsolgt i dag" at this location: unavailable as item, combo component and linked option (docs/catalog-read-model.md). */
  soldOutProductIds?: string[];
};
export function restoreCartItems(choices: CartChoice[], catalog: RestoreCatalog, scope: { brandId: string; locationId: string; deliveryType: 'pickup' | 'delivery'; now?: Date }) {
  const now = scope.now || new Date();
  const soldOut = new Set(catalog.soldOutProductIds);
  // A missing product removes the line or combo choice and hides options linked to it, exactly like an inactive one.
  if (soldOut.size) catalog = { ...catalog, products: catalog.products.filter(product => !soldOut.has(product.id)) };
  const shownCategoryIds = menuCategoryIds(catalog.categories ?? [], scope);
  let removed = 0;
  const items: CartItem[] = [];
  for (const choice of choices) {
    const quantities = (choice as CartChoice & { toppingQuantities?: number[] }).toppingQuantities;
    const product = choice.itemType === 'product' ? catalog.products.find(p => p.id === choice.id || `${p.id}-offer` === choice.id) : undefined;
    const combo = choice.itemType === 'combo' ? catalog.combos.find(c => c.id === choice.id) : undefined;
    const record = product || combo;
    if (!record || (product ? !orderableOnline(product) || !productAvailableAt(product, scope) || !inMenuCategory(product, shownCategoryIds)
      : isSyntheticProduct(combo!) || !comboEligible(combo!, {...scope, now}))) { removed++; continue; }
    const rawPrice = product ? (scope.deliveryType === 'delivery' ? product.priceDelivery ?? product.price : product.price)
      : scope.deliveryType === 'delivery' ? combo!.deliveryPrice : combo!.pickupPrice;
    if (typeof rawPrice !== 'number' || !Number.isFinite(rawPrice) || rawPrice < 0) { removed++; continue; }
    let basePrice = money(rawPrice);
    const toppings: CartItem['toppings'] = [];
    const identities = choice.toppingIds;
    let valid = identities
      ? identities.length === choice.toppings.length && new Set(identities).size === identities.length
      : new Set(choice.toppings).size === choice.toppings.length;
    if (quantities !== undefined && (!Array.isArray(quantities) || !identities || quantities.length !== identities.length || quantities.some(n => !Number.isSafeInteger(n) || n < 1))) valid = false;
    if (product) {
      const groups = catalog.groups.filter(g => optionGroupInScope(g, product, scope.locationId));
      const allowed = resolveToppingOptions(product, groups, catalog.toppings, catalog.products, scope);
      const selected: Record<string, number> = Object.create(null);
      for (const [index, name] of choice.toppings.entries()) {
        // Legacy labels resolve only when unambiguous. New quantity/removal labels use stable IDs.
        const matches = allowed.filter(t => identities ? t.id === identities[index] : t.toppingName === name);
        const quantity = quantities?.[index] ?? 1;
        if (matches.length !== 1 || Object.hasOwn(selected, matches[0].id) || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > matches[0].maxQuantity) { valid = false; break; }
        selected[matches[0].id] = quantity;
        toppings.push(cartTopping(matches[0], quantity));
      }
      if (toppingSelectionError(product, groups, allowed, selected)) valid = false;
    }
    let comboSelections: CartItem['comboSelections'];
    if (combo) {
      if (choice.toppings.length || quantities?.length) valid = false;
      const selected = choice.comboSelections || [];
      const matchesGroup = (selection: typeof selected[number], group: typeof combo.productGroups[number]) =>
        selection.groupId ? selection.groupId === group.id : selection.groupName === group.groupName;
      // Every submitted group must still resolve exactly once. A newly added
      // optional group may be absent in an older cart; canonicalize it to no choice.
      // Unknown, ambiguous or duplicate groups must never be silently discarded.
      if (selected.some(selection =>
        combo.productGroups.filter(group => matchesGroup(selection, group)).length !== 1)) valid = false;
      comboSelections = combo.productGroups.map(group => {
        const matches = selected.filter(selection => matchesGroup(selection, group));
        if (matches.length > 1 || (matches.length === 0 && (group.minSelection ?? 0) !== 0)) valid = false;
        const ids = matches[0]?.products.map(p => p.id) || [];
        if (ids.length < group.minSelection || (group.maxSelection > 0 && ids.length > group.maxSelection) || new Set(ids).size !== ids.length) valid = false;
        const products = ids.flatMap(id => {
          const selectedProduct = catalog.products.find(p => p.id === id && productAvailableAt(p, scope) && p.dineInOnly !== true && group.productIds.includes(id));
          if (!selectedProduct) { valid = false; return []; }
          const modifiers = matches[0]?.products.find(p => p.id === id)?.modifiers;
          // Absence is the legacy plain-combo contract: no component customization.
          // An explicit array (including []) opts into the full product rules.
          const resolved = modifiers === undefined ? [] : resolveComboProductModifiers(selectedProduct, modifiers, catalog, scope);
          if (!resolved) { valid = false; return []; }
          toppings.push(...resolved.map(t => ({...t, name: `${selectedProduct.productName}: ${t.name}`})));
          return [{ id, name: selectedProduct.productName, ...(modifiers !== undefined ? {modifiers} : {}) }];
        });
        return { groupId: group.id, groupName: group.groupName, products };
      });
    }
    if (combo && valid) {
      try { basePrice = sumMoney([basePrice, comboSelectionAdjustments(combo, comboSelections || [])]); }
      catch { valid = false; }
    }
    if (!valid) { removed++; continue; }
    items.push({ ...(choice.upsellId ? {upsellId:choice.upsellId} : {}), id: record.id, cartItemId: choice.cartItemId, itemType: choice.itemType,
      productName: product ? product.productName : combo!.comboName, description: record.description,
      imageUrl: record.imageUrl || undefined, quantity: choice.quantity, basePrice, price: basePrice,
      itemTotal: basePrice, toppings, brandId: scope.brandId, categoryId: product?.categoryId,
      tags: product ? [...(product.isPopular ? ['Popular'] : []), ...(product.isFeatured ? ['Recommended'] : []), ...(product.isNew ? ['Campaign'] : [])] : [],
      ...(comboSelections ? { comboSelections } : {}),
    });
  }
  const lines = items.map(item => ({ id: item.id, categoryId: item.categoryId, tags: item.tags || [], isCombo: item.itemType === 'combo', price: item.basePrice }));
  const minimal = items.map(item => ({ upsellId: item.upsellId, name: item.productName, quantity: item.quantity, unitPrice: item.basePrice, totalPrice: item.basePrice * item.quantity }));
  const standard = minimumCheckoutPrices(minimal, lines, catalog.discounts, [], scope);
  // An offered line asks for the upsell price (unit 0); it gets it for at most the units the offer has left.
  // A line priced by a fallback campaign is relabelled; follow-up offers that depend on the parent campaign are then
  // priced again with the new labels, so checkout (which sees only the labels) accepts the returned basket.
  const asks = minimal.map((item, i) => ({ ...item, totalPrice: standard[i] * item.quantity,
    unitPrice: choices.find(c => c.cartItemId === items[i].cartItemId)?.offered ? 0 : standard[i] }));
  let priced = checkoutLinePrices(asks, lines, catalog.discounts, catalog.upsells, scope);
  for (let pass = 0; pass < 3; pass++) {
    const labels = asks.map((item, i) => priced[i].claimed?.upsellId ?? item.upsellId);
    if (labels.every((label, i) => label === asks[i].upsellId)) break;
    labels.forEach((label, i) => { asks[i].upsellId = label; });
    priced = checkoutLinePrices(asks, lines, catalog.discounts, catalog.upsells, scope);
  }
  const priceAt = (item: CartItem, quantity: number, price: number): CartItem =>
    ({ ...item, quantity, price, itemTotal: sumMoney([price, ...item.toppings.map(topping => topping.price)]) });
  const units = items.map((item, i) => Math.min(item.quantity, priced[i].claimed?.units ?? 0));
  // PO decision 2026-12-16: units beyond the offer's cap are charged at the normal price. They join a normal-price
  // line for the same product and options when the basket has one (#975), else a new line right after the offer.
  const same = (item: CartItem) => JSON.stringify([item.id, item.itemType, item.toppings.map(t => [t.id ?? t.name, t.quantity ?? 1]).sort(), item.comboSelections]);
  const normal = items.map((item, i) => units[i] || item.upsellId ? undefined : priceAt(item, item.quantity, standard[i]));
  const ids = new Set(items.map(item => item.cartItemId));
  const added: (CartItem | undefined)[] = [];
  items.forEach((item, i) => {
    const extra = item.quantity - units[i];
    if (!units[i] || !extra) return;
    const target = [...normal, ...added].find(line => line && same(line) === same(item) && line.quantity + extra <= 100);
    if (target) { Object.assign(target, priceAt(target, target.quantity + extra, standard[i])); return; }
    let n = 1;
    while (ids.has(`${item.cartItemId}-${n}`)) n++;
    ids.add(`${item.cartItemId}-${n}`);
    const { upsellId: _offer, ...rest } = item;
    added[i] = priceAt({ ...rest, cartItemId: `${item.cartItemId}-${n}` }, extra, standard[i]);
  });
  // The offer line names the campaign that priced it, so checkout and the upsell report credit that campaign.
  const pricedItems = items.flatMap((item, i) => [
    normal[i] ?? (units[i] ? priceAt({ ...item, upsellId: priced[i].claimed!.upsellId }, units[i], ore(priced[i].claimed!.unit) / 100) : priceAt(item, item.quantity, standard[i])),
    ...(added[i] ? [added[i]!] : []),
  ]);
  return { items: pricedItems, removed };
}
