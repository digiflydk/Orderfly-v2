import { createHash } from 'node:crypto';

export const description = 'Esmeralda Amager menu clean-up (owner request 2026-12-21): Tilbehør and Dyppelse become one category "Tilbehør & dip", Vand and Sodavand become "Vand & Sodavand", Galvanina sodas and ice cream are switched off, and the San Pellegrino and Depanneur sodas are sold online as well; the QR menu card follows.';
export const MIGRATION = 'esmeralda-menu-categories-2026-12-21';
export const BRAND_ID = 'oeypKaMyYcQjIwaa1PtV';
export const LOCATION_ID = 'eibiesSbluQTmp3mUqly';
export const CARD_PATH = `brands/${BRAND_ID}/menuCards/${LOCATION_ID}`;

const TILBEHOER = '0wJG1wPIDV4zGkjueiwd', DYPPELSE = '3wEoIQkuOWSWiWXHwsGO', SODAVAND = 'hmzUpI5ZWzq2eeLYSL2p', VAND = 'GIibDVJEytD2swXuEGpj';
export const SIDES_TITLE = { da: 'Tilbehør & dip', en: 'Sides & dips' };
export const DRINKS_TITLE = { da: 'Vand & Sodavand', en: 'Water & soft drinks' };

/** Category document changes: `from` must still hold before `to` is written. */
export const CATEGORIES = [
  { id: TILBEHOER, from: { categoryName: 'Tilbehør' }, to: { categoryName: SIDES_TITLE.da } },
  { id: DYPPELSE, from: { categoryName: 'Dyppelse', isActive: true }, to: { isActive: false } },
  { id: SODAVAND, from: { categoryName: 'Sodavand' }, to: { categoryName: DRINKS_TITLE.da } },
  { id: VAND, from: { categoryName: 'Vand', isActive: true }, to: { isActive: false } },
];

const move = (category, names) => Object.entries(names).map(([id, productName]) => ({ id, productName, from: { categoryId: category }, to: { categoryId: category === VAND ? SODAVAND : TILBEHOER } }));
const set = (field, from, to, names) => Object.entries(names).map(([id, productName]) => ({ id, productName, from: { [field]: from }, to: { [field]: to } }));

/** Product document changes, by id with the expected name. */
export const PRODUCTS = [
  ...move(DYPPELSE, {
    '7d861942-aa99-45a0-a041-b0907adf50dc': 'Mayo', 'ef1ece34-9522-43c3-b6eb-7adda0b4ac47': 'Chili mayo', '7b10d2be-136b-4d43-8ca6-bf8f94d5b19c': 'Remoulade',
    '7c9be71c-01f7-4c0a-ae01-a71ea9f5e2fd': 'Ketchup', 'eb643661-bb1f-4311-b1cc-7bd65e6b46f5': 'Hvidløgsbæger', 'esmeralda-chilibaeger-20261214': 'Chilibæger',
    // Menu dip choices (combo only): moved so the switched-off category holds nothing.
    'esmeralda-v2-combo-dip-chili-20261030': 'Chili', 'esmeralda-v2-combo-dip-dressing-20261030': 'Dressing', 'esmeralda-v2-combo-dip-pesto-20261030': 'Pesto',
  }),
  ...move(VAND, { '909b4bbb-d7e1-4e29-84aa-9cb3db895c23': 'Kildevand 0,5 l' }),
  ...set('isActive', true, false, {
    '4d6b81af-220b-4aa3-9fe1-d0371ab75643': 'Galvanina BIO Ingefær 0,36 l', 'a5518770-348e-459e-a949-fd1c1df71c9e': 'Galvanina BIO Gassoa 0,36 l',
    'a6b05b07-1534-4ee7-be30-eb9bbc560fea': 'Galvanina BIO Cola Zero 0,36 l', 'e7d16014-677c-472b-9adc-71b9828129d4': 'Galvanina BIO Fersken 0,36 l',
    'f647a3c5-1826-4a1a-8ea8-25b5b768404a': 'Galvanina BIO Lemonade 0,36 l', 'esmeralda-galvanina-bio-appelsin-0-36-l-20261214': 'Galvanina BIO Appelsin 0,36 l',
    'esmeralda-galvanina-bio-blodappelsin-0-36-l-20261214': 'Galvanina BIO Blodappelsin 0,36 l', 'esmeralda-galvanina-bio-granataeble-0-36-l-20261214': 'Galvanina BIO Granatæble 0,36 l',
    'esmeralda-galvanina-bio-mandarin-0-36-l-20261214': 'Galvanina BIO Mandarin 0,36 l',
    'esmeralda-italiensk-gelato-1-kugle-20261214': 'Italiensk gelato, 1 kugle', 'esmeralda-italiensk-gelato-2-kugler-20261214': 'Italiensk gelato, 2 kugler',
    'esmeralda-italiensk-gelato-3-kugler-20261214': 'Italiensk gelato, 3 kugler',
  }),
  ...set('dineInOnly', true, false, {
    'esmeralda-san-pellegrino-limonata-zero-20261214': 'San Pellegrino Limonata Zero', 'esmeralda-san-pellegrino-aranciata-rossa-zero-20261214': 'San Pellegrino Aranciata Rossa Zero',
    'esmeralda-san-pellegrino-limonata-citron-20261214': 'San Pellegrino Limonata Citron', 'esmeralda-san-pellegrino-aranciata-appelsin-20261214': 'San Pellegrino Aranciata Appelsin',
    'esmeralda-san-pellegrino-aranciata-rossa-20261214': 'San Pellegrino Aranciata Rossa', 'esmeralda-san-pellegrino-limone-menta-20261214': 'San Pellegrino Limone & Menta',
    'esmeralda-sportivo-20261214': 'Sportivo', 'esmeralda-aranciata-20261214': 'Aranciata', 'esmeralda-limonata-20261214': 'Limonata',
  }),
];

/** Card sections: Dyppelse's and the nemPOS "Sides" section's dishes join Tilbehør under one title; Sodavand gets the new title. */
const SECTIONS = { sides: 'smxn627vze1yt', dips: 'smxn62dv8cxx7', extraSides: 'sides-20261214', drinks: 'smxn62nn2f3je' };

const check = (ok, message) => { if (!ok) throw new Error(message); };
const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const hash = value => createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
const ref = (db, path) => { const [a, b, c, d] = path.split('/'); const doc = db.collection(a).doc(b); return c ? doc.collection(c).doc(d) : doc; };
const matches = (data, fields) => Object.entries(fields).every(([key, value]) => data[key] === value);
const read = async (get, path) => { const snapshot = await get(path); return snapshot.exists ? snapshot.data() : undefined; };

/** One document change, or null when it is already applied. Throws on anything unexpected. */
function documentChange(path, data, change, scope) {
  check(data, `Required document missing: ${path}`);
  scope(data);
  if (matches(data, change.to) && (!change.productName || data.productName === change.productName)) return null;
  check(matches(data, change.from), `${path} is not as expected (${JSON.stringify(change.from)}).`);
  if (change.productName) check(data.productName === change.productName, `${path} is not "${change.productName}".`);
  return { path, to: change.to };
}

const categoryScope = path => data => check((data.brandId ?? BRAND_ID) === BRAND_ID && (data.locationIds || []).includes(LOCATION_ID), `${path} is not an Esmeralda Amager category.`);
const productScope = path => data => check(data.brandId === BRAND_ID && (data.locationIds ?? [LOCATION_ID]).includes(LOCATION_ID) && !data.isTestData, `${path} is not an Esmeralda Amager product.`);

function cardChange(card) {
  check(card && card.brandId === BRAND_ID && card.locationId === LOCATION_ID && Array.isArray(card.sections), 'Esmeralda Amager menu card not found.');
  const byId = new Map(card.sections.map(section => [section.id, section]));
  const sides = byId.get(SECTIONS.sides), drinks = byId.get(SECTIONS.drinks);
  const merged = [SECTIONS.dips, SECTIONS.extraSides].map(id => byId.get(id)).filter(Boolean);
  check(sides && drinks, 'Menu card sections Tilbehør and Sodavand not found.');
  if (!merged.length && sides.title?.da === SIDES_TITLE.da && drinks.title?.da === DRINKS_TITLE.da) return null;
  check(sides.title?.da === 'Tilbehør' && drinks.title?.da === 'Sodavand' && (!byId.get(SECTIONS.dips) || byId.get(SECTIONS.dips).title?.da === 'Dyppelse'), 'Menu card sections are not as expected.');
  const union = key => [...new Set([sides, ...merged].flatMap(section => section[key] || []))];
  const gone = new Set(merged.map(section => section.id));
  const sections = card.sections.filter(section => !gone.has(section.id)).map(section =>
    section.id === SECTIONS.sides ? { ...section, title: { ...SIDES_TITLE }, productIds: union('productIds'), ...(union('comboIds').length || 'comboIds' in section ? { comboIds: union('comboIds') } : {}) }
      : section.id === SECTIONS.drinks ? { ...section, title: { ...DRINKS_TITLE } } : section);
  return { path: CARD_PATH, sections, cardHash: hash(card.sections) };
}

async function planned(get) {
  const items = [];
  // Products move before their old categories are switched off, so a stopped run never hides one.
  for (const change of PRODUCTS) {
    const path = `products/${change.id}`;
    const item = documentChange(path, await read(get, path), change, productScope(path));
    if (item) items.push(item);
  }
  for (const change of CATEGORIES) {
    const path = `categories/${change.id}`;
    const item = documentChange(path, await read(get, path), change, categoryScope(path));
    if (item) items.push(item);
  }
  const card = cardChange(await read(get, CARD_PATH));
  if (card) items.push(card);
  return items;
}

/** Every product still in a category that is switched off must be one this migration moves. */
async function checkEmptied(db) {
  const moved = new Set(PRODUCTS.filter(change => change.from.categoryId).map(change => change.id));
  const left = (await db.collection('products').where('categoryId', 'in', [DYPPELSE, VAND]).get()).docs.map(doc => doc.id).filter(id => !moved.has(id));
  check(!left.length, `Products not covered by the migration are in Dyppelse or Vand: ${left.join(', ')}`);
}

export async function plan(db) {
  await checkEmptied(db);
  return planned(path => ref(db, path).get());
}

export async function applyItem(db, item) {
  await db.runTransaction(async tx => {
    const data = await read(path => tx.get(ref(db, path)), item.path);
    const now = new Date();
    if (item.path === CARD_PATH) {
      const expected = cardChange(data);
      check(expected && expected.cardHash === item.cardHash, 'Menu card changed since preview; rerun preview.');
      tx.update(ref(db, CARD_PATH), { sections: expected.sections, revision: (Number(data.revision) || 0) + 1, updatedAt: now, updatedBy: `migration:${MIGRATION}` });
      return;
    }
    const [collection, id] = item.path.split('/');
    const change = (collection === 'categories' ? CATEGORIES : collection === 'products' ? PRODUCTS : []).find(entry => entry.id === id);
    check(change, 'Unexpected migration target.');
    const expected = documentChange(item.path, data, change, (collection === 'categories' ? categoryScope : productScope)(item.path));
    check(expected && hash(expected.to) === hash(item.to), `${item.path} changed since preview; rerun preview.`);
    if (change.to.isActive === false) {
      // Its products moved in earlier items; one added since the preview stops the switch-off.
      const left = (await tx.get(db.collection('products').where('categoryId', '==', id))).docs.map(doc => doc.id);
      check(!left.length, `${item.path} still holds products: ${left.join(', ')}`);
    }
    tx.update(ref(db, item.path), { ...change.to, updatedAt: now });
  });
}
