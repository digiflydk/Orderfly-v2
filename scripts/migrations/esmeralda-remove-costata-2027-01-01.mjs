export const description = 'Esmeralda Amager QR menu card (owner decision 2027-01-01): "47. Costata di Manzo (240 g)" is removed because Esmeralda does not serve Black Angus steak. The restaurant-only product is deactivated (kept for history) and taken off the menu card.';
export const MIGRATION = 'esmeralda-remove-costata-2027-01-01';
export const BRAND_ID = 'oeypKaMyYcQjIwaa1PtV';
export const LOCATION_ID = 'eibiesSbluQTmp3mUqly';
export const PRODUCT_ID = 'esmeralda-47-costata-di-manzo-240-g-20261214';
export const PRODUCT_PATH = `products/${PRODUCT_ID}`;
export const CARD_PATH = `brands/${BRAND_ID}/menuCards/${LOCATION_ID}`;

const check = (ok, message) => { if (!ok) throw new Error(message); };
const ref = (db, path) => { const [a, b, c, d] = path.split('/'); const doc = db.collection(a).doc(b); return c ? doc.collection(c).doc(d) : doc; };

/** The writes still needed, or null when applied. Throws on anything unexpected. */
function changes(product, card) {
  check(product, `Required document missing: ${PRODUCT_PATH}`);
  check(product.brandId === BRAND_ID && product.locationIds?.includes(LOCATION_ID) && product.isTestData !== true
    && product.setupMigration === 'esmeralda-menu-card-nempos-2026-12-14' && product.productName === '47. Costata di Manzo (240 g)', `${PRODUCT_PATH} is not the Esmeralda Amager Costata di Manzo.`);
  check(card && card.brandId === BRAND_ID && card.locationId === LOCATION_ID && Array.isArray(card.sections), 'Amager menu card missing or changed.');
  check(card.coverProductId !== PRODUCT_ID, 'Costata di Manzo is the menu card cover; choose another cover first.');
  const onCard = card.sections.some(s => s.productIds?.includes(PRODUCT_ID));
  if (product.isActive === false && !onCard) return null;
  // sections ties the write to the card seen in preview, so a card edited in between is never overwritten.
  return { deactivate: product.isActive !== false, sections: onCard ? card.sections.map(s => s.productIds?.includes(PRODUCT_ID) ? { ...s, productIds: s.productIds.filter(id => id !== PRODUCT_ID) } : s) : null };
}

const read = async (get, db) => {
  const [product, card] = await Promise.all([PRODUCT_PATH, CARD_PATH].map(path => get(ref(db, path))));
  return [product.exists ? product.data() : undefined, card.exists ? card.data() : undefined];
};

export async function plan(db) {
  const planned = changes(...await read(r => r.get(), db));
  return planned ? [{ migration: MIGRATION, path: PRODUCT_PATH, ...planned }] : [];
}

export async function applyItem(db, item) {
  check(item.migration === MIGRATION, 'Unexpected migration item.');
  await db.runTransaction(async tx => {
    const [product, card] = await read(r => tx.get(r), db), expected = changes(product, card);
    check(expected && JSON.stringify(expected) === JSON.stringify({ deactivate: item.deactivate, sections: item.sections }), 'Product or menu card changed since preview; rerun preview.');
    const now = new Date();
    if (expected.deactivate) tx.update(ref(db, PRODUCT_PATH), { isActive: false, updatedAt: now });
    // Same revision rule as saving in admin: an editor holding the old revision gets "changed by someone else".
    if (expected.sections) tx.update(ref(db, CARD_PATH), { sections: expected.sections, revision: (Number(card.revision) || 0) + 1, updatedAt: now, updatedBy: `migration:${MIGRATION}` });
  });
}
