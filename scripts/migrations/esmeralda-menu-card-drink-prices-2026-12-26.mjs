export const description = 'Esmeralda Amager QR menu card shows the restaurant drink prices from nemPOS (owner request 2026-12-26): 0,33 l sodas and Kildevand 25 kr., 0,5 l sodas 35 kr. Only the menu card price (priceMenuCard) changes; webshop and checkout prices stay as they are.';
export const MIGRATION = 'esmeralda-menu-card-drink-prices-2026-12-26';
export const BRAND_ID = 'oeypKaMyYcQjIwaa1PtV';
export const LOCATION_ID = 'eibiesSbluQTmp3mUqly';

const prices = (from, to, names) => Object.entries(names).map(([id, productName]) => ({ id, productName, from, to }));

/** Menu card price changes: the card must still show `from` (priceMenuCard, or price when unset) before `to` is written. */
export const PRODUCTS = [
  ...prices(20, 25, {
    'f10a57a7-ecfa-4f70-86b0-b0b435120440': 'Pepsi 0,33 l', '53102f7c-a218-4028-804b-61a10aa3e646': 'Pepsi Max 0,33 l',
    '40adc2d6-2b59-4cc1-94b1-901e9758f5b0': 'Faxe Kondi 0,33 l', '8d43f3df-69f5-4a7f-80ca-6303d7210e0d': 'Faxe Kondi free 0,33 l',
    '909b4bbb-d7e1-4e29-84aa-9cb3db895c23': 'Kildevand 0,5 l',
  }),
  ...prices(30, 35, { '7695f60b-5712-4f85-8592-4138cdc8a59c': 'Pepsi Max 0,5 l', '65de460c-6278-421f-8d48-2fcb108f0fe5': 'Faxe Kondi 0,5 l' }),
];

const check = (ok, message) => { if (!ok) throw new Error(message); };
const shown = data => typeof data.priceMenuCard === 'number' ? data.priceMenuCard : data.price;

/** The change for one product, or null when it is already applied. Throws on anything unexpected. */
function productChange(change, data) {
  const path = `products/${change.id}`;
  check(data, `Required document missing: ${path}`);
  check(data.brandId === BRAND_ID && (data.locationIds ?? [LOCATION_ID]).includes(LOCATION_ID) && !data.isTestData, `${path} is not an Esmeralda Amager product.`);
  check(data.productName === change.productName, `${path} is not "${change.productName}".`);
  if (data.priceMenuCard === change.to) return null;
  check(shown(data) === change.from, `${path} shows ${shown(data)} kr. on the menu card, expected ${change.from}.`);
  return { path, id: change.id, priceMenuCard: change.to };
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
  check(change && item.priceMenuCard === change.to, 'Unexpected migration target.');
  const ref = db.collection('products').doc(item.id);
  await db.runTransaction(async tx => {
    const snapshot = await tx.get(ref);
    const expected = productChange(change, snapshot.exists ? snapshot.data() : undefined);
    check(expected, `${item.path} changed since preview; rerun preview.`);
    tx.update(ref, { priceMenuCard: change.to, updatedAt: new Date() });
  });
}
