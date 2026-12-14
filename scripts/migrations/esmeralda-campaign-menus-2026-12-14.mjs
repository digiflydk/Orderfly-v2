import { createHash } from 'node:crypto';

export const description = 'Create the Esmeralda Amager campaign menus (three lunch menus, two 3-course restaurant menus, Steak & fries) with Cheese burger, Entrecote 200 g and the steak sauce choice, atomically from verified catalog sources.';
export const MIGRATION = 'esmeralda-campaign-menus-2026-12-14';
export const BRAND_ID = 'oeypKaMyYcQjIwaa1PtV';
export const LOCATION_ID = 'eibiesSbluQTmp3mUqly';

export const CATEGORIES = {
  pizza: '1GI7k6LbgpPuTzRBXXxb', pasta: 'yVIPNyszPTt8qCnvZNsF', burger: '9tAvGBLwUSkpPlwyI2P9', starter: 'cg9NHlXfbYMDKmCgY0jg',
  side: '0wJG1wPIDV4zGkjueiwd', soda: 'hmzUpI5ZWzq2eeLYSL2p', steak: 'vkcFwOnf6vYn91LUqzEf',
};
// [id, exact product name, pickup (= delivery) price, category key or null]. Verified against the public webshop 2026-12-14.
const product = (id, name, price, category) => ({id, name, price, category});
export const PIZZAS = [
  product('a401ceb4-3638-4bad-9a39-0088827eade4', '1. Margherita (V)', 79, 'pizza'),
  product('29438e4e-031b-4db0-a685-f00c663970be', '2. Italiana', 89, 'pizza'),
  product('4421b54e-6dc6-4e03-9871-f3abe1046498', '3. Hawaii', 89, 'pizza'),
  product('9e6202ff-1f3a-4ed8-81f8-1615c13be554', '4. Pepperoni', 89, 'pizza'),
  product('c90c5f41-09ec-459f-8125-3cc18c44a34b', '5. Romana', 95, 'pizza'),
  product('4a663f7b-4137-4f3c-b9f2-8f58485f278c', '7. Rocco', 95, 'pizza'),
  product('8bd60d2d-189f-4125-a9ea-8cdee62da24b', '8. Salat pizza', 100, 'pizza'),
  product('9093764d-3e09-4426-b3b6-c786a6000d26', '9. Pollo Speciale', 95, 'pizza'),
  product('2840ec1c-e8eb-410b-ace6-5ab1b8627204', '12. Montanara Speciale', 99, 'pizza'),
  product('deb2547a-e459-4825-8185-039a7d4a77db', '13. Ortalana', 95, 'pizza'),
  product('cbdefe9c-c780-4d47-aeed-953314bb6562', '14. Vegetariana (V)', 95, 'pizza'),
  product('bd132f04-bf7d-43c7-9ed8-aa4fe6cfad21', '15. Pastrami Speciale', 99, 'pizza'),
  product('4e830bb7-fe85-43fd-95b3-ecef14097818', '16. Gorgonzola', 99, 'pizza'),
  product('b83e124e-987c-4953-a3c1-5576daf8fb72', '18. Esmeralda Speciale', 99, 'pizza'),
];
export const PASTAS = [
  product('3f85e95b-948e-454d-adbb-19412b7fc298', '21. Penne al Pollo', 115, 'pasta'),
  product('1263b216-64e2-416d-bf75-bb4dd9a56007', '24. Spaghetti alla Bolognese', 89, 'pasta'),
  product('783f365d-cbf2-499d-8d1a-01e106f43184', '25. Spaghetti alla Carbonara', 115, 'pasta'),
];
export const CRISPY = product('d34ab2d4-b960-453b-a8dd-48f1253972bf', '38. Crispy Fried Chicken burger', 99, 'burger');
/** Reference only (sort position of the new Cheese burger); not part of any menu. */
export const ESMERALDA_BURGER = product('1565efb9-5fab-4883-a707-013a2db1e3db', '39. Esmeralda burger', 99, 'burger');
export const STARTERS = [
  product('46845d4a-02fc-4603-af1f-48b982f01878', '36. Zuppa del Giorno', 59, 'starter'),
  product('02e6efa5-ccba-4d18-8007-df4fe311c758', '37. Bruschetta (2 stk) (V)', 45, 'starter'),
];
export const TIRAMISU = product('f2a4e977-7162-44ec-b20f-25630c831fd8', 'Hjemmelavet Tiramisu', 45, null);
export const FRIES = product('d813fc0a-3334-4cb6-b445-109c977b17ae', 'Pommes frites', 35, 'side');
/** Drinks are named with or without the size suffix (` 0,33 l`); both are accepted, nothing else. */
export const SODAS = [
  ['f10a57a7-ecfa-4f70-86b0-b0b435120440', 'Pepsi'], ['53102f7c-a218-4028-804b-61a10aa3e646', 'Pepsi Max'],
  ['40adc2d6-2b59-4cc1-94b1-901e9758f5b0', 'Faxe Kondi'], ['8d43f3df-69f5-4a7f-80ca-6303d7210e0d', 'Faxe Kondi free'],
  ['d0fba39a-9064-49f0-8f73-22423c041d78', 'Faxe Kondi Appelsin'], ['43c64a04-f23e-4677-9800-5427f1029afc', 'Faxe Kondi Eksotisk'],
  ['5b844338-c03e-42a7-8a84-7662d007d0ce', 'Faxe Kondi Pink'],
].map(([id, name]) => product(id, name, 20, 'soda'));
/** Source of the photo and the required cooking choice of the new Entrecote 200 g. */
export const ENTRECOTE = product('427c8cfe-9714-44ad-b71a-7193e03fc0b9', '43. Entrecote', 219, 'steak');
export const MEAT_GROUP_ID = 'hS2ETBOgQ5kPiN9PvEAn';
const SOURCES = [...PIZZAS, ...PASTAS, CRISPY, ESMERALDA_BURGER, ...STARTERS, TIRAMISU, FRIES, ...SODAS, ENTRECOTE];

// NEW deterministic IDs. Never aliases for existing records.
export const IDS = {
  cheeseBurger: 'esmeralda-cheese-burger-20261214',
  entrecote200: 'esmeralda-entrecote-200g-20261214',
  sauceGroup: 'esmeralda-sauce-til-steak-20261214',
  sauces: [['esmeralda-sauce-champignon-20261214', 'Champignonsauce'], ['esmeralda-sauce-peber-20261214', 'Pebersauce'], ['esmeralda-sauce-bearnaise-20261214', 'Bearnaise']],
  lunchPizza: 'esmeralda-frokost-pizza-20261214',
  lunchBurger: 'esmeralda-frokost-burger-20261214',
  lunchPasta: 'esmeralda-frokost-pasta-20261214',
  pizzaPastaMenu: 'esmeralda-pizza-pasta-3-retter-20261214',
  steakFries: 'esmeralda-steak-fries-20261214',
  steakMenu: 'esmeralda-steak-3-retter-20261214',
};
const WEEK = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const LUNCH = {start: '11:00', end: '15:00'};
// Ends at 23:59, which the QR menu card reads as "fra kl. 15" (until closing).
const EVENING = {start: '15:00', end: '23:59'};

const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const hash = value => createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
const ref = (db, path) => db.collection(path.split('/')[0]).doc(path.split('/')[1]);
const check = (ok, message) => { if (!ok) throw new Error(message); };
const sortAfter = (...rows) => rows.every(row => Number.isInteger(row.sortOrder)) ? {sortOrder: Math.max(...rows.map(row => row.sortOrder)) + 1} : {};

const productPath = id => `products/${id}`;
export const TARGET_PATHS = [
  productPath(IDS.cheeseBurger), productPath(IDS.entrecote200), `topping_groups/${IDS.sauceGroup}`,
  ...IDS.sauces.map(([id]) => `toppings/${id}`),
  ...[IDS.lunchPizza, IDS.lunchBurger, IDS.lunchPasta, IDS.pizzaPastaMenu, IDS.steakFries, IDS.steakMenu].map(id => `comboMenus/${id}`),
];
const SOURCE_PATHS = [
  `locations/${LOCATION_ID}`, ...Object.values(CATEGORIES).map(id => `categories/${id}`),
  ...SOURCES.map(({id}) => productPath(id)), `topping_groups/${MEAT_GROUP_ID}`,
];

async function readAll(paths, db, reader) {
  const snaps = await Promise.all(paths.map(path => reader(ref(db, path))));
  return Object.fromEntries(snaps.map((snap, i) => [paths[i], snap.exists ? snap.data() : null]));
}

function verifySources(rows) {
  for (const path of SOURCE_PATHS) check(rows[path], `Required source missing: ${path}`);
  const location = rows[`locations/${LOCATION_ID}`];
  check(location.brandId === BRAND_ID && location.isActive === true, 'Location scope/availability changed.');
  const shared = row => (!row.brandId || row.brandId === BRAND_ID) && row.locationIds?.includes(LOCATION_ID);
  for (const id of Object.values(CATEGORIES)) check(shared(rows[`categories/${id}`]) && rows[`categories/${id}`].isActive === true, `Category scope/availability changed: ${id}`);
  for (const {id, name, price, category} of SOURCES) {
    const row = rows[productPath(id)];
    const named = category === 'soda' ? [name, `${name} 0,33 l`].includes(row.productName) : row.productName === name;
    check(row.brandId === BRAND_ID && row.locationIds?.includes(LOCATION_ID) && row.isActive === true && row.isTestData !== true && row.comboOnly !== true
      && named && row.price === price && (row.priceDelivery === undefined || row.priceDelivery === price)
      && (!category || row.categoryId === CATEGORIES[category]), `Product changed: ${id}`);
  }
  const entrecote = rows[productPath(ENTRECOTE.id)], meat = rows[`topping_groups/${MEAT_GROUP_ID}`];
  check(typeof entrecote.imageUrl === 'string' && /^https:\/\//.test(entrecote.imageUrl) && entrecote.toppingGroupIds?.includes(MEAT_GROUP_ID), 'Entrecote photo or cooking choice changed.');
  check(shared(meat) && meat.minSelection === 1 && meat.maxSelection === 1 && meat.kind !== 'removal', 'Cooking choice group changed.');
}

const group = (id, groupName, products) => ({id, groupName, productIds: products.map(p => p.id), minSelection: 1, maxSelection: 1});
// Same rule as the combo admin (src/app/superadmin/combos/actions.ts): the dearest choice of every group times its minimum.
const normalPrice = (groups, prices) => groups.reduce((total, g) => total + Math.max(...g.productIds.map(id => prices[id])) * g.minSelection, 0);

/** Every document the migration creates, derived only from verified sources. */
function planned(rows) {
  verifySources(rows);
  const scope = {brandId: BRAND_ID, locationIds: [LOCATION_ID]}, audit = {setupMigration: MIGRATION};
  const productDefaults = {...scope, isActive: true, isTestData: false, allergenIds: [], isFeatured: false, isNew: false, isPopular: false, ...audit};
  const cheese = {id: IDS.cheeseBurger, ...productDefaults, categoryId: CATEGORIES.burger, productName: 'Cheese burger', description: 'Burger med cheddarost.',
    price: 99, priceDelivery: 99, comboOnly: false, toppingGroupIds: [], ...sortAfter(rows[productPath(CRISPY.id)], rows[productPath(ESMERALDA_BURGER.id)])};
  const entrecote = {id: IDS.entrecote200, ...productDefaults, categoryId: CATEGORIES.steak, productName: 'Entrecote 200 g',
    description: '200 g entrecote fra lavagrillen med pommes frites og sauce efter eget valg.', price: 149, priceDelivery: 149, comboOnly: true,
    imageUrl: rows[productPath(ENTRECOTE.id)].imageUrl, toppingGroupIds: [MEAT_GROUP_ID, IDS.sauceGroup], ...sortAfter(rows[productPath(ENTRECOTE.id)])};
  const sauceGroup = {id: IDS.sauceGroup, ...scope, groupName: 'Sauce til steak', minSelection: 1, maxSelection: 1, kind: 'addition', selectionMode: 'single', ...audit};
  const sauces = IDS.sauces.map(([id, toppingName], sortOrder) => ({id, ...scope, groupId: IDS.sauceGroup, toppingName, price: 0, isActive: true, isDefault: false, sortOrder, ...audit}));

  const prices = Object.fromEntries([...SOURCES.map(({id, price}) => [id, price]), [cheese.id, cheese.price], [entrecote.id, entrecote.price]]);
  const soda = group('drink', 'Vælg sodavand 0,33 l', SODAS), starter = group('starter', 'Vælg forret', STARTERS);
  const dessert = group('dessert', 'Dessert', [TIRAMISU]), steak = group('steak', 'Steak', [entrecote]);
  const combo = (id, comboName, pickupPrice, slot, imageUrl, dineInOnly, description, productGroups) => {
    const normal = normalPrice(productGroups, prices);
    return {path: `comboMenus/${id}`, data: {...scope, comboName, description, pickupPrice,
      calculatedNormalPricePickup: normal, calculatedNormalPriceDelivery: normal, priceDifferencePickup: normal - pickupPrice,
      imageUrl, activeDays: WEEK, activeTimeSlots: [slot], orderTypes: ['pickup'], dineInOnly, tags: [], productGroups,
      upgradeProductIds: [], storefrontVersions: ['v1', 'v2'], isActive: true, isTestData: false, ...audit}};
  };
  const image = name => `/images/esmeralda-v2/combos/${name}.webp`, steakImage = entrecote.imageUrl;
  return [
    {path: productPath(cheese.id), data: cheese}, {path: productPath(entrecote.id), data: entrecote},
    {path: `topping_groups/${sauceGroup.id}`, data: sauceGroup}, ...sauces.map(data => ({path: `toppings/${data.id}`, data})),
    combo(IDS.lunchPizza, 'Frokost: Pizza + sodavand', 70, LUNCH, image('frokost-pizza'), false,
      'Vælg en af pizzaerne nr. 1–5 og en 0,33 l sodavand. Alle dage kl. 11–15.', [group('pizza', 'Vælg pizza', PIZZAS.slice(0, 5)), soda]),
    combo(IDS.lunchBurger, 'Frokost: Burgermenu', 90, LUNCH, image('frokost-burger'), false,
      'Cheese burger eller Crispy Chicken burger med pommes frites og en 0,33 l sodavand. Alle dage kl. 11–15.',
      [group('burger', 'Vælg burger', [cheese, CRISPY]), group('fries', 'Pommes frites', [FRIES]), soda]),
    combo(IDS.lunchPasta, 'Frokost: Pasta + sodavand', 90, LUNCH, image('frokost-pasta'), false,
      'Vælg Penne al Pollo, Spaghetti Bolognese eller Carbonara og en 0,33 l sodavand. Alle dage kl. 11–15.', [group('pasta', 'Vælg pasta', PASTAS), soda]),
    combo(IDS.pizzaPastaMenu, 'Pizza & pasta-menu – 3 retter', 149, EVENING, image('pizza-pasta-3-retter'), true,
      'Forret, pizza eller pasta og hjemmelavet tiramisu. Alle dage fra kl. 15, kun i restauranten.',
      [starter, group('main', 'Vælg pizza eller pasta', [...PIZZAS, ...PASTAS]), dessert]),
    combo(IDS.steakFries, 'Steak & fries', 149, EVENING, steakImage, false,
      '200 g entrecote med pommes frites og sauce (champignon, peber eller bearnaise). Alle dage fra kl. 15.', [steak]),
    combo(IDS.steakMenu, 'Steak-menu – 3 retter', 199, EVENING, steakImage, true,
      'Forret, 200 g entrecote med pommes og sauce samt hjemmelavet tiramisu. Alle dage fra kl. 15, kun i restauranten.', [starter, steak, dessert]),
  ];
}

/** null when this migration already created everything; throws on foreign or partial targets. */
function existingState(targets) {
  const present = TARGET_PATHS.filter(path => targets[path]);
  for (const path of present) check(targets[path].setupMigration === MIGRATION && targets[path].brandId === BRAND_ID, `Target ID already belongs to another record: ${path}`);
  check(present.length === 0 || present.length === TARGET_PATHS.length, 'Only part of the campaign menus exists; review before rerunning.');
  return present.length === 0;
}

export async function plan(db) {
  // Never overwrite: a completed run plans nothing, preserving later merchant edits or deactivation.
  if (!existingState(await readAll(TARGET_PATHS, db, r => r.get()))) return [];
  const rows = await readAll(SOURCE_PATHS, db, r => r.get());
  return [{migration: MIGRATION, sourceHash: hash(rows), creates: planned(rows)}];
}

export async function applyItem(db, item) {
  check(item.migration === MIGRATION, 'Unexpected migration item.');
  await db.runTransaction(async tx => {
    const targets = await readAll(TARGET_PATHS, db, r => tx.get(r));
    check(TARGET_PATHS.every(path => !targets[path]), 'A target appeared after preview; rerun preview.');
    const rows = await readAll(SOURCE_PATHS, db, r => tx.get(r));
    check(hash(rows) === item.sourceHash && hash(planned(rows)) === hash(item.creates), 'Catalog or planned menus changed since preview; rerun preview.');
    const now = new Date();
    for (const {path, data} of item.creates) tx.create(ref(db, path), {...data, createdAt: now, updatedAt: now});
  });
}
