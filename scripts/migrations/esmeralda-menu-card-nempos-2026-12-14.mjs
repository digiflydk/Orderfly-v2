import { createHash } from 'node:crypto';

export const description = 'Create the Esmeralda Amager dishes and drinks sold in nemPOS but missing from the QR menu card as restaurant-only products (dineInOnly) and place them, with five existing products, on the Amager menu card.';
export const MIGRATION = 'esmeralda-menu-card-nempos-2026-12-14';
export const BRAND_ID = 'oeypKaMyYcQjIwaa1PtV';
export const LOCATION_ID = 'eibiesSbluQTmp3mUqly';
export const CARD_PATH = `brands/${BRAND_ID}/menuCards/${LOCATION_ID}`;

export const CATEGORIES = {
  pizza: '1GI7k6LbgpPuTzRBXXxb', pasta: 'yVIPNyszPTt8qCnvZNsF', starter: 'cg9NHlXfbYMDKmCgY0jg', steak: 'vkcFwOnf6vYn91LUqzEf',
  burger: '9tAvGBLwUSkpPlwyI2P9', salad: 'VX5QLsI4nBdax439LX9R', kids: 'vANMWs7I55BLRqeXKpgT', side: '0wJG1wPIDV4zGkjueiwd',
  dessert: 'RbHTbJlcCXQiQ3dgSQyw', dip: '3wEoIQkuOWSWiWXHwsGO', italian: 'JWphgCCdogmHoNu9efSU', soda: 'hmzUpI5ZWzq2eeLYSL2p',
  drinks: 'mloY4e9VCMd98fi41E9Z',
};

/** Existing sections of the Amager card (id → Danish title) that receive products. */
export const SECTIONS = {
  pizza: ['smxn5ys25nefk', 'Pizza'], pasta: ['smxn5zrs87kok', 'Pasta'], starter: ['smxn60dnqx6ui', 'Forretter'],
  steak: ['smxn610qq0g76', 'A la Carte'], burger: ['smxn600h6zxmc', 'Burgere'], salad: ['smxn61jzset9w', 'Salat'],
  kids: ['smxn61w8zgxjm', 'Børnemenu'], dessert: ['smxn621fkew8x', 'Desserter'], side: ['smxn627vze1yt', 'Tilbehør'],
  dip: ['smxn62dv8cxx7', 'Dyppelse'], soda: ['smxn62nn2f3je', 'Sodavand'],
};
/** New sections, each inserted right after the existing section named by `after`. */
export const NEW_SECTIONS = [
  {key: 'sides', id: 'sides-20261214', title: 'Sides', after: 'side'},
  {key: 'italian', id: 'italiensk-sodavand-20261214', title: 'Italiensk sodavand', after: 'soda'},
  {key: 'mocktails', id: 'mocktails-20261214', title: 'Mocktails', after: 'italian'},
  {key: 'juice', id: 'juice-og-oel-20261214', title: 'Juice og øl', after: 'mocktails'},
  {key: 'hot', id: 'varme-drikke-20261214', title: 'Varme drikke', after: 'juice'},
];

// [card section key, category key, name, nemPOS price, description]. Names, prices and texts from nemPOS (2026-12-14).
const row = (section, category, name, price, text = '') => ({section, category, name, price, description: text});
export const NEW_PRODUCTS = [
  row('pizza', 'pizza', '6. Da Vinci', 95, 'Tomatsauce, mozzarella, oregano, stegt kyllingebryst, løg og paprika.'),
  row('pizza', 'pizza', '10. Margherita Speciale (V)', 95, 'Bøffelmozzarella, oregano, cherrytomater, frisk basilikum og pesto.'),
  row('pizza', 'pizza', '11. Formaggi Speciale (V)', 95, 'Mozzarella, oregano, mascarpone, gorgonzola, cheddarost og høvlet parmesan.'),
  row('pizza', 'pizza', '17. Diavola', 99, 'Tomatsauce, mozzarella, sucuk, rucola og høvlet parmesan.'),
  row('pizza', 'pizza', '19. Capricciosa', 95, 'Tomatsauce, mozzarella, skinke og champignon.'),
  row('pizza', 'pizza', 'Bresaola Speciale', 115, 'Tomatsauce, mozzarella, bresaola, rucola, parmesan, olivenolie og cherrytomat.'),
  row('pizza', 'pizza', 'Calabrese', 110, 'Tomatsauce, mozzarella, chorizo, gorgonzola og honning.'),
  row('pasta', 'pasta', '26. Pasta Vegetar (V)', 95, 'Penne pasta med broccoli, blomkål, peberfrugt, gulerødder, cherrytomater og tomatsauce.'),
  row('pasta', 'pasta', '29. Tortellini Gratinati Con Pollo', 105, 'Fyldt pasta med spinat, ricottaost, stegt kyllingebryst, tomatflødesauce og mozzarella.'),
  row('pasta', 'pasta', 'Gnocchi al Pollo', 115, 'Gnocchi med stegt kylling i cremet tomatsauce.'),
  row('starter', 'starter', '38. Mozzarella Fritta (6 stk.)', 49, 'Sprøde mozzarella sticks serveret med varm tomatsauce.'),
  row('starter', 'starter', '39. Bresaola Carpaccio', 59, 'Tyndskåret bresaola med rucola, parmesan og olivenolie.'),
  row('steak', 'steak', '46. Grill Mix', 459, '2 x grillede oksemørbrader, 2 x grillede lammekoteletter, 1 x fedtmarmoreret entrecôte og 2 x grillede kyllingefileter.'),
  row('steak', 'steak', '47. Costata di Manzo (240 g)', 259, 'Saftig Black Angus ribeye, grillet på lavagrill. Serveres med hjemmebagt brød, garniture, hasselbackkartofler eller pommes frites samt 2 saucer.'),
  row('steak', 'steak', '48. Filetto di Manzo al Tartufo (240 g)', 259, 'Mør pandestegt oksemørbrad med cremet trøffelsauce. Serveres med hjemmebagt brød, garniture, hasselbackkartofler eller pommes frites.'),
  row('steak', 'steak', '49. Fiskefilet', 99, 'Serveres med pommes frites og valgfri dip.'),
  row('burger', 'burger', '42. Esmeralda Kylling burger', 99, 'Grillet kyllingefilet med rucola, tomat, smeltet mozzarella og vores hjemmelavede pesto-mayo.'),
  row('salad', 'salad', '32. Pasta Salat', 99, 'Penne pasta med stegt kyllingebryst, rucola, cherrytomater, pesto og høvlet parmesan.'),
  row('kids', 'kids', '61. Penne Tomato', 69, 'Penne pasta med tomatflødesauce.'),
  row('kids', 'kids', 'Margherita (børn)', 69, 'Tomatsauce, mozzarella, oregano, basilikumblade og olivenolie.'),
  row('sides', 'side', 'Kylling Nuggets', 50),
  row('sides', 'side', 'Mozzarella Sticks 6 stk. (V)', 49),
  row('sides', 'side', 'Chili Cheese Tops 5 stk. (V)', 25),
  row('sides', 'side', 'Chili Cheese Tops 18 stk. (V)', 85),
  row('dessert', 'dessert', 'Tiramisu al Nutella', 55, 'Cremet tiramisu med Nutella og fyldig chokoladesmag.'),
  row('dessert', 'dessert', 'Tiramisu al Biscoff', 55, 'Cremet tiramisu med Biscoff og karamelliseret smag.'),
  row('dessert', 'dessert', 'Cheesecake', 45),
  row('dessert', 'dessert', 'Italiensk gelato, 1 kugle', 34),
  row('dessert', 'dessert', 'Italiensk gelato, 2 kugler', 47),
  row('dessert', 'dessert', 'Italiensk gelato, 3 kugler', 60),
  row('dip', 'dip', 'Chilibæger', 15),
  ...['Appelsin', 'Blodappelsin', 'Granatæble', 'Mandarin'].map(taste => row('italian', 'italian', `Galvanina BIO ${taste} 0,36 l`, 39)),
  ...['Limonata Zero', 'Aranciata Rossa Zero', 'Limonata Citron', 'Aranciata Appelsin', 'Aranciata Rossa', 'Limone & Menta'].map(taste => row('italian', 'italian', `San Pellegrino ${taste}`, 29)),
  ...['Lemon', 'Peach'].map(taste => row('italian', 'italian', `San Benedetto Iste ${taste}`, 29)),
  ...['Sportivo', 'Aranciata', 'Limonata'].map(name => row('italian', 'italian', name, 39)),
  ...['Frutti Rossi di Milano', 'Zenzero Limone Fresco', 'Passione Oolong', 'Timo e Limone', 'Pompelmo e Menta'].map(name => row('mocktails', 'drinks', name, 49)),
  ...['Hyldeblomst', 'Æblemost', 'Appelsinjuice'].map(taste => row('juice', 'drinks', `Adelhardt ${taste}`, 29)),
  row('juice', 'drinks', 'Heineken 0,33 l', 59),
  row('hot', 'drinks', 'Espresso', 30),
  ...['Americano', 'Cappuccino', 'Latte', 'Iskaffe', 'Varm kakao', 'Chai Latte', 'Te'].map(name => row('hot', 'drinks', name, 35)),
];
/** Deterministic id: slug of the name plus the migration date. Never an alias for an existing record. */
export const productId = name => `esmeralda-${name.toLowerCase().replace(/æ/g, 'ae').replace(/ø/g, 'oe').replace(/å/g, 'aa')
  .normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}-20261214`;

/** Products already in the catalog (active, sold alone) that are only placed on the card. */
export const EXISTING = [
  ['burger', 'esmeralda-cheese-burger-20261214', 'Cheese burger'],
  ['italian', 'a5518770-348e-459e-a949-fd1c1df71c9e', 'Galvanina BIO Gassoa 0,36 l'],
  ['italian', '4d6b81af-220b-4aa3-9fe1-d0371ab75643', 'Galvanina BIO Ingefær 0,36 l'],
  ['italian', 'f647a3c5-1826-4a1a-8ea8-25b5b768404a', 'Galvanina BIO Lemonade 0,36 l'],
  ['soda', 'da0e00aa-88d5-4320-8ca5-86235905916f', 'Faxe Kondi 1,5 l'],
  ['soda', '355a5db7-edb8-4165-a0a6-932b1cc2f43a', 'Pepsi Max 1,5 l'],
].map(([section, id, name]) => ({section, id, name}));

const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const hash = value => createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
const ref = (db, path) => { const parts = path.split('/'); let node = db.collection(parts[0]).doc(parts[1]); for (let i = 2; i < parts.length; i += 2) node = node.collection(parts[i]).doc(parts[i + 1]); return node; };
const check = (ok, message) => { if (!ok) throw new Error(message); };
const productPath = id => `products/${id}`;

export const TARGET_PATHS = NEW_PRODUCTS.map(({name}) => productPath(productId(name)));
const SOURCE_PATHS = [`locations/${LOCATION_ID}`, ...Object.values(CATEGORIES).map(id => `categories/${id}`), ...EXISTING.map(({id}) => productPath(id))];

async function readAll(paths, db, reader) {
  const snaps = await Promise.all(paths.map(path => reader(ref(db, path))));
  return Object.fromEntries(snaps.map((snap, i) => [paths[i], snap.exists ? snap.data() : null]));
}

function verifySources(rows, card) {
  for (const path of SOURCE_PATHS) check(rows[path], `Required source missing: ${path}`);
  const location = rows[`locations/${LOCATION_ID}`];
  check(location.brandId === BRAND_ID && location.isActive === true, 'Location scope/availability changed.');
  for (const id of Object.values(CATEGORIES)) {
    const category = rows[`categories/${id}`];
    check((!category.brandId || category.brandId === BRAND_ID) && category.locationIds?.includes(LOCATION_ID) && category.isActive === true, `Category scope/availability changed: ${id}`);
  }
  for (const {id, name} of EXISTING) {
    const product = rows[productPath(id)];
    check(product.brandId === BRAND_ID && product.locationIds?.includes(LOCATION_ID) && product.isActive === true && product.isTestData !== true
      && product.comboOnly !== true && product.productName === name, `Product changed: ${id}`);
  }
  check(card && card.brandId === BRAND_ID && card.locationId === LOCATION_ID && Array.isArray(card.sections), 'Amager menu card missing or changed.');
  for (const [id, title] of Object.values(SECTIONS)) check(card.sections.some(s => s.id === id && s.title?.da === title), `Menu card section changed: ${title}`);
  const onCard = new Set(card.sections.flatMap(s => s.productIds ?? []));
  for (const id of [...EXISTING.map(p => p.id), ...TARGET_PATHS.map(p => p.split('/')[1])]) check(!onCard.has(id), `Already on the menu card: ${id}`);
  for (const {id} of NEW_SECTIONS) check(!card.sections.some(s => s.id === id), `Menu card section exists: ${id}`);
}

/** The new products and the card's new sections, derived only from verified sources. */
function planned(rows, card) {
  verifySources(rows, card);
  const products = NEW_PRODUCTS.map(({category, name, price, description: text}, i) => ({
    id: productId(name), brandId: BRAND_ID, locationIds: [LOCATION_ID], categoryId: CATEGORIES[category], productName: name, description: text,
    price, priceDelivery: price, isActive: true, isTestData: false, comboOnly: false, dineInOnly: true, allergenIds: [], toppingGroupIds: [],
    isFeatured: false, isNew: false, isPopular: false, sortOrder: 900 + i, setupMigration: MIGRATION,
  }));
  const ids = key => [...EXISTING.filter(p => p.section === key).map(p => p.id), ...NEW_PRODUCTS.flatMap(p => p.section === key ? [productId(p.name)] : [])];
  const sections = [];
  for (const section of card.sections) {
    const key = Object.keys(SECTIONS).find(k => SECTIONS[k][0] === section.id);
    sections.push(key ? {...section, productIds: [...section.productIds, ...ids(key)]} : section);
    for (let added = key; added;) {
      const next = NEW_SECTIONS.find(s => s.after === added);
      if (next) sections.push({id: next.id, title: {da: next.title}, productIds: ids(next.key), comboIds: []});
      added = next?.key;
    }
  }
  return {products, sections};
}

/** null when this migration already ran; throws on foreign or partial targets. */
function alreadyApplied(targets) {
  const present = TARGET_PATHS.filter(path => targets[path]);
  for (const path of present) check(targets[path].setupMigration === MIGRATION && targets[path].brandId === BRAND_ID, `Target ID already belongs to another record: ${path}`);
  check(present.length === 0 || present.length === TARGET_PATHS.length, 'Only part of the menu card products exists; review before rerunning.');
  return present.length === TARGET_PATHS.length;
}

export async function plan(db) {
  // Never overwrite: a completed run plans nothing, keeping later edits in admin.
  if (alreadyApplied(await readAll(TARGET_PATHS, db, r => r.get()))) return [];
  const rows = await readAll(SOURCE_PATHS, db, r => r.get()), card = (await readAll([CARD_PATH], db, r => r.get()))[CARD_PATH];
  return [{migration: MIGRATION, sourceHash: hash({rows, card}), ...planned(rows, card)}];
}

export async function applyItem(db, item) {
  check(item.migration === MIGRATION, 'Unexpected migration item.');
  await db.runTransaction(async tx => {
    const targets = await readAll(TARGET_PATHS, db, r => tx.get(r));
    check(TARGET_PATHS.every(path => !targets[path]), 'A target appeared after preview; rerun preview.');
    const rows = await readAll(SOURCE_PATHS, db, r => tx.get(r)), card = (await readAll([CARD_PATH], db, r => tx.get(r)))[CARD_PATH];
    const {products, sections} = planned(rows, card);
    check(hash({rows, card}) === item.sourceHash && hash({products, sections}) === hash({products: item.products, sections: item.sections}), 'Catalog or menu card changed since preview; rerun preview.');
    const now = new Date();
    for (const {id, ...data} of item.products) tx.create(ref(db, productPath(id)), {...data, createdAt: now, updatedAt: now});
    // Same revision rule as saving in admin: an editor holding the old revision gets "changed by someone else".
    tx.update(ref(db, CARD_PATH), {sections: item.sections, revision: (Number(card.revision) || 0) + 1, updatedAt: now, updatedBy: `migration:${MIGRATION}`});
  });
}
