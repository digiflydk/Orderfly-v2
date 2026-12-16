import 'server-only';

import type { Firestore, Transaction } from 'firebase-admin/firestore';

const includesProduct = (value: unknown, productId: string): boolean =>
  Array.isArray(value) && value.includes(productId);
const label = (kind: string, name: unknown, id: string) =>
  typeof name === 'string' && name.trim() ? `${kind} "${name.trim()}" (${id})` : `${kind} (${id})`;

/**
 * Combo menus, product discounts and upsells of the brand that use the product,
 * including inactive/scheduled records. With a transaction the reads join it.
 */
export async function getProductBrandReferences(
  db: Firestore,
  brandId: string,
  productId: string,
  tx?: Transaction,
): Promise<string[]> {
  const [combos, discounts, upsells] = await Promise.all(
    ['comboMenus', 'standard_discounts', 'upsells'].map(collection => {
      const query = db.collection(collection).where('brandId', '==', brandId);
      return tx ? tx.get(query) : query.get();
    }),
  );
  const references: string[] = [];

  for (const doc of combos.docs) {
    const combo = doc.data();
    if ((Array.isArray(combo.productGroups) && combo.productGroups.some(group =>
      includesProduct(group?.productIds, productId),
    )) || includesProduct(combo.upgradeProductIds, productId)) {
      references.push(label('Combo menu', combo.comboName, doc.id));
    }
  }
  for (const doc of discounts.docs) {
    const discount = doc.data();
    // Category discounts use the same field for category IDs.
    if (discount.discountType === 'product' && includesProduct(discount.referenceIds, productId)) {
      references.push(label('Discount', discount.discountName, doc.id));
    }
  }
  for (const doc of upsells.docs) {
    const upsell = doc.data();
    if (includesProduct(upsell.offerProductIds, productId) ||
        (Array.isArray(upsell.triggerConditions) && upsell.triggerConditions.some(condition =>
          condition?.type === 'product_in_cart' && condition.referenceId === productId,
        ))) {
      references.push(label('Upsell', upsell.upsellName, doc.id));
    }
  }
  return references;
}

/**
 * Upsells (trigger "combo in cart" or excluded combo) and QR menu cards of the brand that use the combo menu,
 * including inactive records and unpublished cards. With a transaction the reads join it.
 */
export async function getComboBrandReferences(
  db: Firestore,
  brandId: string,
  comboId: string,
  tx?: Transaction,
): Promise<string[]> {
  const queries = [db.collection('upsells').where('brandId', '==', brandId), db.collection('brands').doc(brandId).collection('menuCards')];
  const [upsells, cards] = await Promise.all(queries.map(query => tx ? tx.get(query) : query.get()));
  const references: string[] = [];
  for (const doc of upsells.docs) {
    const upsell = doc.data();
    if (includesProduct(upsell.excludeComboIds, comboId) ||
        (Array.isArray(upsell.triggerConditions) && upsell.triggerConditions.some(condition =>
          condition?.type === 'combo_in_cart' && condition.referenceId === comboId,
        ))) {
      references.push(label('Upsell', upsell.upsellName, doc.id));
    }
  }
  for (const doc of cards.docs) {
    const card = doc.data();
    if (card.coverComboId === comboId || (Array.isArray(card.sections) && card.sections.some(section => includesProduct(section?.comboIds, comboId)))) {
      references.push(label('QR-menukort', undefined, doc.id));
    }
  }
  return references;
}
