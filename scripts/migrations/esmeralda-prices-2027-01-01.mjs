export const description = 'Esmeralda Amager prices from 2027-01-01 (owner request 2026-12-31): pizza 2 Italiana, 3 Hawaii and 4 Pepperoni 95 kr. and 41 Steak burger 139 kr., in the webshop and on the QR menu card.';
export const BRAND_ID = 'oeypKaMyYcQjIwaa1PtV';
export const LOCATION_ID = 'eibiesSbluQTmp3mUqly';

/** Every price the product has (pickup, delivery, menu card) must still be `from` before `to` is written. */
export const PRODUCTS = [
  { id: '29438e4e-031b-4db0-a685-f00c663970be', productName: '2. Italiana', from: 89, to: 95 },
  { id: '4421b54e-6dc6-4e03-9871-f3abe1046498', productName: '3. Hawaii', from: 89, to: 95 },
  { id: '9e6202ff-1f3a-4ed8-81f8-1615c13be554', productName: '4. Pepperoni', from: 89, to: 95 },
  { id: '98e74c6a-2749-4d54-a935-0d6bfd0bd499', productName: '41. Steak burger', from: 160, to: 139 },
];

const check = (ok, message) => { if (!ok) throw new Error(message); };

/** The change for one product, or null when it is already applied. Throws on anything unexpected. */
function productChange(change, data) {
  const path = `products/${change.id}`;
  check(data, `Required document missing: ${path}`);
  check(data.brandId === BRAND_ID && (data.locationIds ?? [LOCATION_ID]).includes(LOCATION_ID) && !data.isTestData, `${path} is not an Esmeralda Amager product.`);
  check(data.productName === change.productName, `${path} is not "${change.productName}".`);
  const fields = ['price', 'priceDelivery', 'priceMenuCard'].filter(field => field === 'price' || typeof data[field] === 'number');
  if (fields.every(field => data[field] === change.to)) return null;
  for (const field of fields) check(data[field] === change.from, `${path} has ${field} ${data[field]}, expected ${change.from}.`);
  return { path, id: change.id, prices: Object.fromEntries(fields.map(field => [field, change.to])) };
}

export async function plan(db) {
  const items = [];
  for (const change of PRODUCTS) {
    const snapshot = await db.collection('products').doc(change.id).get();
    const item = productChange(change, snapshot.exists ? snapshot.data() : undefined);
    if (item) items.push(item);
  }
  return items;
}

export async function applyItem(db, item) {
  const change = PRODUCTS.find(entry => entry.id === item.id);
  check(change, 'Unexpected migration target.');
  const ref = db.collection('products').doc(change.id);
  await db.runTransaction(async tx => {
    const snapshot = await tx.get(ref);
    const expected = productChange(change, snapshot.exists ? snapshot.data() : undefined);
    check(expected && JSON.stringify(expected) === JSON.stringify(item), `${item.path} changed since preview; rerun preview.`);
    tx.update(ref, { ...expected.prices, updatedAt: new Date() });
  });
}
