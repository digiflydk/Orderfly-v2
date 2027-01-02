import { createHash } from 'node:crypto';
import { BRAND_ID, LOCATION_ID, CATEGORIES, IDS, SODAS, FRIES, MIGRATION as CAMPAIGN } from './esmeralda-campaign-menus-2026-12-14.mjs';
import { NEW as STEAK_PHOTO } from './esmeralda-steak-menu-photo-2026-12-30.mjs';
export { BRAND_ID, LOCATION_ID, IDS };

export const description = 'Esmeralda Amager menus as in nemPOS (owner request 2027-01-02): the lunch menus offer Pepsi, Pepsi Max, Faxe Kondi or Faxe Kondi free (required), the 3-course menus and Steak & fries get an optional dip, the steak menu is renamed "Steak & Fries 3 retters", and a restaurant-only "Sandwich menu" is added to the QR menu card after the burger menu, with English texts.';
export const MIGRATION = 'esmeralda-menus-pos-align-2027-01-02';
export const CARD_PATH = `brands/${BRAND_ID}/menuCards/${LOCATION_ID}`;
export const TRANSLATIONS_PATH = `brands/${BRAND_ID}/menuCardTranslations/${LOCATION_ID}`;
export const SANDWICH_MENU_PATH = 'comboMenus/esmeralda-sandwich-menu-20270102';

const product = (id, name, price, categoryId) => ({ id, name, price, categoryId });
/** The four sodas nemPOS offers in every menu (named with or without " 0,33 l", as in the campaign). */
export const DRINKS = SODAS.slice(0, 4).map(({ id, name, price }) => product(id, name, price, CATEGORIES.soda));
export const DIPS = [
  product('7d861942-aa99-45a0-a041-b0907adf50dc', 'Mayo', 10, CATEGORIES.side), product('ef1ece34-9522-43c3-b6eb-7adda0b4ac47', 'Chili mayo', 10, CATEGORIES.side),
  product('7b10d2be-136b-4d43-8ca6-bf8f94d5b19c', 'Remoulade', 10, CATEGORIES.side), product('7c9be71c-01f7-4c0a-ae01-a71ea9f5e2fd', 'Ketchup', 10, CATEGORIES.side),
];
export const SANDWICHES = [
  product('f1cad97e-e830-4b97-ac12-c0f76af43c7f', '34. Husets sandwich', 85, '7V66KNtkiLBCpEyyaKW3'),
  product('ae41f7cc-2623-4af4-988b-fa0dc9704245', '35. Kylling og bacon', 90, '7V66KNtkiLBCpEyyaKW3'),
];
const ADDED = [...DRINKS, ...DIPS, { ...FRIES, categoryId: CATEGORIES.side }, ...SANDWICHES];

const ids = list => list.map(p => p.id);
const group = (id, groupName, products, minSelection = 1) => ({ id, groupName, productIds: ids(products), minSelection, maxSelection: 1 });
const CAMPAIGN_DRINK = group('drink', 'Vælg sodavand 0,33 l', SODAS);
export const DRINK = group('drink', 'Vælg sodavand 0,33 l', DRINKS);
/** Optional and included in the price, as in nemPOS. */
export const DIP = group('dip', 'Vælg dip', DIPS, 0);

const STEAK_FRIES_TEXT = '200 g entrecote med pommes frites og sauce (champignon, peber eller bearnaise).';
/** Per campaign menu: each text may still be `from` or already be `to`; `drink` swaps the sodas, `dipAfter` adds the dip after that group. */
export const CHANGES = [
  { id: IDS.lunchPizza, comboName: ['Frokost: Pizza + sodavand'], drink: true },
  { id: IDS.lunchBurger, comboName: ['Frokost: Burgermenu'], drink: true },
  { id: IDS.lunchPasta, comboName: ['Frokost: Pasta + sodavand'], drink: true },
  { id: IDS.pizzaPastaMenu, comboName: ['Pizza & pasta-menu – 3 retter'], dipAfter: 'main',
    description: ['Forret, pizza eller pasta og hjemmelavet tiramisu. Kun i restauranten.', 'Forret, pizza eller pasta med dip og hjemmelavet tiramisu. Kun i restauranten.'] },
  { id: IDS.steakMenu, comboName: ['Steak-menu – 3 retter', 'Steak & Fries 3 retters'], dipAfter: 'steak',
    description: [STEAK_PHOTO.description, 'Tomatsuppe eller bruschetta, 200 g entrecote med pommes frites, dip og sauce samt hjemmelavet tiramisu. Kun i restauranten.'] },
  { id: IDS.steakFries, comboName: ['Steak & fries'], dipAfter: 'steak',
    description: [STEAK_FRIES_TEXT, '200 g entrecote med pommes frites, dip og sauce (champignon, peber eller bearnaise).'] },
];
const SANDWICH_TEXT = 'Husets sandwich (120 kr.) eller kylling og bacon (125 kr.) med pommes frites, dip og en 0,33 l sodavand.';
const ENGLISH = [
  ['Steak & Fries 3 retters', 'Steak & Fries 3 courses'],
  [CHANGES[3].description[1], 'Starter, pizza or pasta with a dip, and homemade tiramisu. Dine-in only.'],
  [CHANGES[4].description[1], 'Tomato soup or bruschetta, 200 g entrecôte with French fries, a dip and sauce, and homemade tiramisu. Dine-in only.'],
  [CHANGES[5].description[1], '200 g entrecôte with French fries, a dip and sauce (mushroom, pepper or béarnaise).'],
  ['Sandwich menu', 'Sandwich menu'],
  [SANDWICH_TEXT, 'House sandwich (120 kr.) or chicken and bacon (125 kr.) with French fries, a dip and a 0.33 l soft drink.'],
  ['Vælg sandwich', 'Choose a sandwich'],
  ['Vælg dip', 'Choose a dip'],
];

const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const hash = value => createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
const equal = (a, b) => hash(a) === hash(b);
const check = (ok, message) => { if (!ok) throw new Error(message); };
const ref = (db, path) => { const [a, b, c, d] = path.split('/'); const doc = db.collection(a).doc(b); return c ? doc.collection(c).doc(d) : doc; };
const comboPath = id => `comboMenus/${id}`, productPath = id => `products/${id}`;
const amager = row => row?.brandId === BRAND_ID && row.locationIds?.includes(LOCATION_ID) && row.isTestData !== true;
// Same rule as the campaign (and the combo admin form): the dearest choice of every group times its minimum.
const normalPrice = (groups, rows) => groups.reduce((total, g) => total + Math.max(...g.productIds.map(id => rows[productPath(id)].price)) * g.minSelection, 0);

async function readAll(paths, get) {
  const snaps = await Promise.all(paths.map(get));
  return Object.fromEntries(snaps.map((snap, i) => [paths[i], snap.exists ? snap.data() : null]));
}

/** Everything the plan depends on: menus, card, translations and every product the menus will hold. */
async function readSources(get) {
  const combos = await readAll([...CHANGES.map(c => comboPath(c.id)), CARD_PATH, TRANSLATIONS_PATH], get);
  const inMenus = CHANGES.flatMap(c => combos[comboPath(c.id)]?.productGroups?.flatMap(g => g.productIds ?? []) ?? []);
  return { ...combos, ...await readAll([...new Set([...inMenus, ...ids(ADDED)])].map(productPath), get) };
}

function verifyProducts(rows) {
  for (const { id, name, price, categoryId } of ADDED) {
    const row = rows[productPath(id)];
    const named = DRINKS.some(d => d.id === id) ? [name, `${name} 0,33 l`].includes(row?.productName) : row?.productName === name;
    check(amager(row) && row.isActive === true && row.comboOnly !== true && named && row.price === price
      && (row.priceDelivery === undefined || row.priceDelivery === price) && row.categoryId === categoryId, `Product changed: ${id}`);
  }
}

/** The update one campaign menu still needs ({} when done). Throws when it was edited in a way this migration does not expect. */
function menuUpdate(spec, combo, rows) {
  const path = comboPath(spec.id);
  check(amager(combo) && combo.setupMigration === CAMPAIGN && Array.isArray(combo.productGroups), `${path} is not the Esmeralda Amager campaign menu.`);
  const update = {};
  for (const field of ['comboName', 'description']) {
    if (!spec[field]) continue;
    const [from, to = from] = spec[field];
    check([from, to].includes(combo[field]), `${path} ${field} was edited since the campaign; review before rerunning.`);
    if (combo[field] !== to) update[field] = to;
  }
  let groups = combo.productGroups;
  if (spec.drink) {
    const drinks = groups.filter(g => g.id === 'drink');
    check(drinks.length === 1 && (equal(drinks[0], CAMPAIGN_DRINK) || equal(drinks[0], DRINK)), `${path} drink choice was edited; review before rerunning.`);
    if (!equal(drinks[0], DRINK)) groups = groups.map(g => g.id === 'drink' ? DRINK : g);
  }
  if (spec.dipAfter) {
    const dips = groups.filter(g => g.id === 'dip'), after = groups.findIndex(g => g.id === spec.dipAfter);
    check(after >= 0 && (dips.length === 0 || (dips.length === 1 && equal(dips[0], DIP))), `${path} groups were edited; review before rerunning.`);
    if (!dips.length) groups = [...groups.slice(0, after + 1), DIP, ...groups.slice(after + 1)];
  }
  if (groups !== combo.productGroups) {
    for (const id of groups.flatMap(g => g.productIds)) check(amager(rows[productPath(id)]) && typeof rows[productPath(id)].price === 'number', `${path} holds a product that is missing or not Esmeralda Amager: ${id}`);
    update.productGroups = groups;
    // Only kept up to date where the campaign stored it; a save in the combo admin removes these fields.
    if ('calculatedNormalPricePickup' in combo) {
      const normal = normalPrice(groups, rows);
      Object.assign(update, { calculatedNormalPricePickup: normal, calculatedNormalPriceDelivery: normal, priceDifferencePickup: normal - combo.pickupPrice });
    }
  }
  return update;
}

function sandwichMenu(rows) {
  const image = rows[productPath(SANDWICHES[0].id)].imageUrl;
  return {
    brandId: BRAND_ID, locationIds: [LOCATION_ID], comboName: 'Sandwich menu', description: SANDWICH_TEXT, pickupPrice: 120,
    ...(typeof image === 'string' && /^https:\/\//.test(image) ? { imageUrl: image } : {}),
    activeDays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'], activeTimeSlots: [], orderTypes: ['pickup'], dineInOnly: true,
    tags: [], upgradeProductIds: [], storefrontVersions: ['v1', 'v2'], isActive: true, isTestData: false, setupMigration: MIGRATION,
    productGroups: [
      // Kylling og bacon costs 5 kr. more, so each sandwich costs its normal price + 35 kr. as in nemPOS.
      { ...group('sandwich', 'Vælg sandwich', SANDWICHES), productPriceAdjustments: { [SANDWICHES[1].id]: 5 } },
      group('fries', 'Pommes frites', [FRIES]), DIP, DRINK,
    ],
  };
}

/** All writes, derived only from verified sources. */
function planned(rows) {
  verifyProducts(rows);
  const card = rows[CARD_PATH], english = rows[TRANSLATIONS_PATH];
  check(card && card.brandId === BRAND_ID && card.locationId === LOCATION_ID && Array.isArray(card.sections), 'Amager menu card missing or changed.');
  check(!english || (english.brandId === BRAND_ID && english.locationId === LOCATION_ID), 'Translation document belongs to another card.');
  const menus = CHANGES.map(spec => ({ path: comboPath(spec.id), update: menuUpdate(spec, rows[comboPath(spec.id)], rows) })).filter(m => Object.keys(m.update).length);
  const sandwichId = SANDWICH_MENU_PATH.split('/')[1], holding = card.sections.filter(s => s.comboIds?.includes(IDS.lunchBurger));
  check(holding.length === 1, 'The lunch burger menu is not on the menu card once; place it before rerunning.');
  check(!card.sections.some(s => s.comboIds?.includes(sandwichId)), 'The sandwich menu is already on the menu card.');
  const sections = card.sections.map(s => s !== holding[0] ? s : { ...s, comboIds: s.comboIds.flatMap(id => id === IDS.lunchBurger ? [id, sandwichId] : [id]) });
  const entries = Array.isArray(english?.entries) ? english.entries : [], known = new Set(entries.map(e => e?.da));
  const missing = ENGLISH.filter(([da]) => !known.has(da)).map(([da, en]) => ({ da, en }));
  return { menus, create: sandwichMenu(rows), sections, entries: missing.length ? [...entries, ...missing] : null };
}

/** true once this migration created the sandwich menu (it writes everything in one transaction); throws on a foreign record. */
function applied(sandwich) {
  check(!sandwich || (sandwich.setupMigration === MIGRATION && sandwich.brandId === BRAND_ID), `Target ID already belongs to another record: ${SANDWICH_MENU_PATH}`);
  return Boolean(sandwich);
}

export async function plan(db) {
  // Never overwrite: a completed run plans nothing, keeping later edits in admin.
  const get = path => ref(db, path).get();
  if (applied((await readAll([SANDWICH_MENU_PATH], get))[SANDWICH_MENU_PATH])) return [];
  const rows = await readSources(get);
  return [{ migration: MIGRATION, sourceHash: hash(rows), ...planned(rows) }];
}

export async function applyItem(db, item) {
  check(item.migration === MIGRATION, 'Unexpected migration item.');
  await db.runTransaction(async tx => {
    const get = path => tx.get(ref(db, path));
    check(!applied((await readAll([SANDWICH_MENU_PATH], get))[SANDWICH_MENU_PATH]), 'The sandwich menu appeared after preview; rerun preview.');
    const rows = await readSources(get), expected = planned(rows);
    check(hash(rows) === item.sourceHash && equal(expected, { menus: item.menus, create: item.create, sections: item.sections, entries: item.entries }),
      'Menus, products, menu card or translations changed since preview; rerun preview.');
    const now = new Date();
    for (const { path, update } of expected.menus) tx.update(ref(db, path), { ...update, updatedAt: now });
    tx.create(ref(db, SANDWICH_MENU_PATH), { ...expected.create, createdAt: now, updatedAt: now });
    // Same revision rule as saving in admin: an editor holding the old revision gets "changed by someone else".
    tx.update(ref(db, CARD_PATH), { sections: expected.sections, revision: (Number(rows[CARD_PATH].revision) || 0) + 1, updatedAt: now, updatedBy: `migration:${MIGRATION}` });
    if (expected.entries) tx.set(ref(db, TRANSLATIONS_PATH), { brandId: BRAND_ID, locationId: LOCATION_ID, entries: expected.entries }, { merge: true });
  });
}
