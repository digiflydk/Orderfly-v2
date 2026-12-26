import { createHash } from 'node:crypto';

export const description = 'Esmeralda Amager QR menu card, "Vand & Sodavand" (owner request 2026-12-26): small soft drink 0,25 l 35 kr. and large 0,5 l 49 kr. as in nemPOS, with the flavours listed below them, instead of the bottled 0,33/0,5/1,5 l sodas. New products are restaurant-only (dineInOnly); the webshop is unchanged.';
export const MIGRATION = 'esmeralda-menu-card-soft-drinks-2026-12-26';
export const BRAND_ID = 'oeypKaMyYcQjIwaa1PtV';
export const LOCATION_ID = 'eibiesSbluQTmp3mUqly';
export const CARD_PATH = `brands/${BRAND_ID}/menuCards/${LOCATION_ID}`;
export const TRANSLATIONS_PATH = `brands/${BRAND_ID}/menuCardTranslations/${LOCATION_ID}`;
const SODAVAND = 'hmzUpI5ZWzq2eeLYSL2p', DRINKS_SECTION = 'smxn62nn2f3je', DRINKS_TITLE = 'Vand & Sodavand';

const FLAVOURS = ['Pepsi', 'Pepsi Max', 'Faxe Kondi', 'Faxe Kondi free', 'Marinda Orange', 'Marinda Lemon'];
/** In this order at the top of the section; price 0 shows "Inkl." on the card. */
export const NEW_PRODUCTS = [
  { id: 'esmeralda-lille-sodavand-0-25-l-20261226', name: 'Lille sodavand 0,25 l', en: 'Small soft drink 0.25 l', price: 35, description: '' },
  { id: 'esmeralda-stor-sodavand-0-5-l-20261226', name: 'Stor sodavand 0,5 l', en: 'Large soft drink 0.5 l', price: 49, description: '' },
  { id: 'esmeralda-sodavand-smage-20261226', name: 'Vælg smag', en: 'Choose a flavour', price: 0,
    description: [...FLAVOURS, 'Dansk vand'].join(' · '), descriptionEn: [...FLAVOURS, 'Sparkling water'].join(' · ') },
];
/** Bottled sodas taken off the card (they stay in the webshop). */
export const REMOVED = new Set([
  'f10a57a7-ecfa-4f70-86b0-b0b435120440', '53102f7c-a218-4028-804b-61a10aa3e646', '40adc2d6-2b59-4cc1-94b1-901e9758f5b0', '8d43f3df-69f5-4a7f-80ca-6303d7210e0d',
  '5b844338-c03e-42a7-8a84-7662d007d0ce', '43c64a04-f23e-4677-9800-5427f1029afc', 'd0fba39a-9064-49f0-8f73-22423c041d78',
  '7695f60b-5712-4f85-8592-4138cdc8a59c', '65de460c-6278-421f-8d48-2fcb108f0fe5', 'da0e00aa-88d5-4320-8ca5-86235905916f', '355a5db7-edb8-4165-a0a6-932b1cc2f43a',
]);
const ENGLISH = NEW_PRODUCTS.flatMap(p => [[p.name, p.en], ...(p.description ? [[p.description, p.descriptionEn]] : [])]);

const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const hash = value => createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
const check = (ok, message) => { if (!ok) throw new Error(message); };
const ref = (db, path) => { const [a, b, c, d] = path.split('/'); const doc = db.collection(a).doc(b); return c ? doc.collection(c).doc(d) : doc; };
const TARGETS = NEW_PRODUCTS.map(p => `products/${p.id}`);
const SOURCES = [`categories/${SODAVAND}`, CARD_PATH, TRANSLATIONS_PATH];

async function readAll(paths, get) {
  const snaps = await Promise.all(paths.map(get));
  return Object.fromEntries(snaps.map((snap, i) => [paths[i], snap.exists ? snap.data() : null]));
}

/** null when this migration already ran; throws on foreign or partial targets. */
function alreadyApplied(targets) {
  const present = TARGETS.filter(path => targets[path]);
  for (const path of present) check(targets[path].setupMigration === MIGRATION && targets[path].brandId === BRAND_ID, `Target ID already belongs to another record: ${path}`);
  check(present.length === 0 || present.length === TARGETS.length, 'Only part of the products exists; review before rerunning.');
  return present.length === TARGETS.length;
}

/** The new products, the drinks section and the English entries, derived only from verified sources. */
function planned(rows) {
  const category = rows[`categories/${SODAVAND}`], card = rows[CARD_PATH], english = rows[TRANSLATIONS_PATH];
  check(category && (!category.brandId || category.brandId === BRAND_ID) && category.locationIds?.includes(LOCATION_ID) && category.isActive === true, 'Category Vand & Sodavand changed.');
  check(card && card.brandId === BRAND_ID && card.locationId === LOCATION_ID && Array.isArray(card.sections), 'Amager menu card missing or changed.');
  check(!english || (english.brandId === BRAND_ID && english.locationId === LOCATION_ID), 'Translation document belongs to another card.');
  const section = card.sections.find(s => s.id === DRINKS_SECTION);
  check(section?.title?.da === DRINKS_TITLE, 'Menu card section Vand & Sodavand changed.');
  const onCard = new Set(card.sections.flatMap(s => s.productIds ?? []));
  for (const { id } of NEW_PRODUCTS) check(!onCard.has(id), `Already on the menu card: ${id}`);
  const products = NEW_PRODUCTS.map(({ id, name, price, description: text }, i) => ({
    id, brandId: BRAND_ID, locationIds: [LOCATION_ID], categoryId: SODAVAND, productName: name, description: text,
    price, priceDelivery: price, isActive: true, isTestData: false, comboOnly: false, dineInOnly: true, allergenIds: [], toppingGroupIds: [],
    isFeatured: false, isNew: false, isPopular: false, sortOrder: 900 + i, setupMigration: MIGRATION,
  }));
  const sections = card.sections.map(s => s.id === DRINKS_SECTION ? { ...s, productIds: [...NEW_PRODUCTS.map(p => p.id), ...s.productIds.filter(id => !REMOVED.has(id))] } : s);
  const entries = Array.isArray(english?.entries) ? english.entries : [], known = new Set(entries.map(e => e?.da));
  return { products, sections, entries: [...entries, ...ENGLISH.filter(([da]) => !known.has(da)).map(([da, en]) => ({ da, en }))] };
}

export async function plan(db) {
  // Never overwrite: a completed run plans nothing, keeping later edits in admin.
  if (alreadyApplied(await readAll(TARGETS, path => ref(db, path).get()))) return [];
  const rows = await readAll(SOURCES, path => ref(db, path).get());
  return [{ migration: MIGRATION, sourceHash: hash(rows), ...planned(rows) }];
}

export async function applyItem(db, item) {
  check(item.migration === MIGRATION, 'Unexpected migration item.');
  await db.runTransaction(async tx => {
    const targets = await readAll(TARGETS, path => tx.get(ref(db, path)));
    check(TARGETS.every(path => !targets[path]), 'A target appeared after preview; rerun preview.');
    const rows = await readAll(SOURCES, path => tx.get(ref(db, path))), expected = planned(rows);
    check(hash(rows) === item.sourceHash && hash(expected) === hash({ products: item.products, sections: item.sections, entries: item.entries }), 'Catalog, menu card or translations changed since preview; rerun preview.');
    const now = new Date();
    for (const { id, ...data } of expected.products) tx.create(ref(db, `products/${id}`), { ...data, createdAt: now, updatedAt: now });
    // Same revision rule as saving in admin: an editor holding the old revision gets "changed by someone else".
    tx.update(ref(db, CARD_PATH), { sections: expected.sections, revision: (Number(rows[CARD_PATH].revision) || 0) + 1, updatedAt: now, updatedBy: `migration:${MIGRATION}` });
    tx.set(ref(db, TRANSLATIONS_PATH), { brandId: BRAND_ID, locationId: LOCATION_ID, entries: expected.entries }, { merge: true });
  });
}
