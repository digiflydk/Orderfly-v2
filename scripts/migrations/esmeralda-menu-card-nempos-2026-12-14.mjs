import { createHash } from 'node:crypto';

export const description = 'Create the Esmeralda Amager dishes and drinks sold in nemPOS but missing from the QR menu card as restaurant-only products (dineInOnly) and place them, with five existing products, on the Amager menu card.';
export const MIGRATION = 'esmeralda-menu-card-nempos-2026-12-14';
export const BRAND_ID = 'oeypKaMyYcQjIwaa1PtV';
export const LOCATION_ID = 'eibiesSbluQTmp3mUqly';
export const CARD_PATH = `brands/${BRAND_ID}/menuCards/${LOCATION_ID}`;
export const TRANSLATIONS_PATH = `brands/${BRAND_ID}/menuCardTranslations/${LOCATION_ID}`;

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

/** Work-written English for every new Danish text on the card (no AI, see docs/qr-menukort/admin.md), keyed by the exact Danish text. */
export const ENGLISH = new Map([
  ['Sides', 'Sides'], ['Italiensk sodavand', 'Italian soft drinks'], ['Mocktails', 'Mocktails'], ['Juice og øl', 'Juice and beer'], ['Varme drikke', 'Hot drinks'],
  ['6. Da Vinci', '6. Da Vinci'], ['Tomatsauce, mozzarella, oregano, stegt kyllingebryst, løg og paprika.', 'Tomato sauce, mozzarella, oregano, fried chicken breast, onion and bell pepper.'],
  ['10. Margherita Speciale (V)', '10. Margherita Speciale (V)'], ['Bøffelmozzarella, oregano, cherrytomater, frisk basilikum og pesto.', 'Buffalo mozzarella, oregano, cherry tomatoes, fresh basil and pesto.'],
  ['11. Formaggi Speciale (V)', '11. Formaggi Speciale (V)'], ['Mozzarella, oregano, mascarpone, gorgonzola, cheddarost og høvlet parmesan.', 'Mozzarella, oregano, mascarpone, gorgonzola, cheddar and shaved parmesan.'],
  ['17. Diavola', '17. Diavola'], ['Tomatsauce, mozzarella, sucuk, rucola og høvlet parmesan.', 'Tomato sauce, mozzarella, sucuk, rocket and shaved parmesan.'],
  ['19. Capricciosa', '19. Capricciosa'], ['Tomatsauce, mozzarella, skinke og champignon.', 'Tomato sauce, mozzarella, ham and mushrooms.'],
  ['Bresaola Speciale', 'Bresaola Speciale'], ['Tomatsauce, mozzarella, bresaola, rucola, parmesan, olivenolie og cherrytomat.', 'Tomato sauce, mozzarella, bresaola, rocket, parmesan, olive oil and cherry tomato.'],
  ['Calabrese', 'Calabrese'], ['Tomatsauce, mozzarella, chorizo, gorgonzola og honning.', 'Tomato sauce, mozzarella, chorizo, gorgonzola and honey.'],
  ['26. Pasta Vegetar (V)', '26. Pasta Vegetar (V)'], ['Penne pasta med broccoli, blomkål, peberfrugt, gulerødder, cherrytomater og tomatsauce.', 'Penne pasta with broccoli, cauliflower, bell pepper, carrots, cherry tomatoes and tomato sauce.'],
  ['29. Tortellini Gratinati Con Pollo', '29. Tortellini Gratinati Con Pollo'], ['Fyldt pasta med spinat, ricottaost, stegt kyllingebryst, tomatflødesauce og mozzarella.', 'Filled pasta with spinach, ricotta, fried chicken breast, creamy tomato sauce and mozzarella.'],
  ['Gnocchi al Pollo', 'Gnocchi al Pollo'], ['Gnocchi med stegt kylling i cremet tomatsauce.', 'Gnocchi with fried chicken in a creamy tomato sauce.'],
  ['38. Mozzarella Fritta (6 stk.)', '38. Mozzarella Fritta (6 pcs)'], ['Sprøde mozzarella sticks serveret med varm tomatsauce.', 'Crispy mozzarella sticks served with warm tomato sauce.'],
  ['39. Bresaola Carpaccio', '39. Bresaola Carpaccio'], ['Tyndskåret bresaola med rucola, parmesan og olivenolie.', 'Thinly sliced bresaola with rocket, parmesan and olive oil.'],
  ['46. Grill Mix', '46. Grill Mix'], ['2 x grillede oksemørbrader, 2 x grillede lammekoteletter, 1 x fedtmarmoreret entrecôte og 2 x grillede kyllingefileter.', '2 grilled beef tenderloins, 2 grilled lamb chops, 1 marbled entrecôte and 2 grilled chicken fillets.'],
  ['47. Costata di Manzo (240 g)', '47. Costata di Manzo (240 g)'], ['Saftig Black Angus ribeye, grillet på lavagrill. Serveres med hjemmebagt brød, garniture, hasselbackkartofler eller pommes frites samt 2 saucer.', 'Juicy Black Angus ribeye from the lava grill. Served with homemade bread, garnish, hasselback potatoes or French fries and 2 sauces.'],
  ['48. Filetto di Manzo al Tartufo (240 g)', '48. Filetto di Manzo al Tartufo (240 g)'], ['Mør pandestegt oksemørbrad med cremet trøffelsauce. Serveres med hjemmebagt brød, garniture, hasselbackkartofler eller pommes frites.', 'Tender pan-fried beef tenderloin with creamy truffle sauce. Served with homemade bread, garnish, hasselback potatoes or French fries.'],
  ['49. Fiskefilet', '49. Fish fillet'], ['Serveres med pommes frites og valgfri dip.', 'Served with French fries and a dip of your choice.'],
  ['42. Esmeralda Kylling burger', '42. Esmeralda Chicken burger'], ['Grillet kyllingefilet med rucola, tomat, smeltet mozzarella og vores hjemmelavede pesto-mayo.', 'Grilled chicken fillet with rocket, tomato, melted mozzarella and our homemade pesto mayo.'],
  ['32. Pasta Salat', '32. Pasta salad'], ['Penne pasta med stegt kyllingebryst, rucola, cherrytomater, pesto og høvlet parmesan.', 'Penne pasta with fried chicken breast, rocket, cherry tomatoes, pesto and shaved parmesan.'],
  ['61. Penne Tomato', '61. Penne Tomato'], ['Penne pasta med tomatflødesauce.', 'Penne pasta with creamy tomato sauce.'],
  ['Margherita (børn)', 'Margherita (kids)'], ['Tomatsauce, mozzarella, oregano, basilikumblade og olivenolie.', 'Tomato sauce, mozzarella, oregano, basil leaves and olive oil.'],
  ['Kylling Nuggets', 'Chicken nuggets'], ['Mozzarella Sticks 6 stk. (V)', 'Mozzarella sticks 6 pcs (V)'], ['Chili Cheese Tops 5 stk. (V)', 'Chili Cheese Tops 5 pcs (V)'], ['Chili Cheese Tops 18 stk. (V)', 'Chili Cheese Tops 18 pcs (V)'],
  ['Tiramisu al Nutella', 'Tiramisu al Nutella'], ['Cremet tiramisu med Nutella og fyldig chokoladesmag.', 'Creamy tiramisu with Nutella and a rich chocolate flavour.'],
  ['Tiramisu al Biscoff', 'Tiramisu al Biscoff'], ['Cremet tiramisu med Biscoff og karamelliseret smag.', 'Creamy tiramisu with Biscoff and a caramelised flavour.'],
  ['Cheesecake', 'Cheesecake'], ['Italiensk gelato, 1 kugle', 'Italian gelato, 1 scoop'], ['Italiensk gelato, 2 kugler', 'Italian gelato, 2 scoops'], ['Italiensk gelato, 3 kugler', 'Italian gelato, 3 scoops'],
  ['Chilibæger', 'Chilli dip'],
  ['Galvanina BIO Appelsin 0,36 l', 'Galvanina BIO Orange 0.36 l'], ['Galvanina BIO Blodappelsin 0,36 l', 'Galvanina BIO Blood orange 0.36 l'],
  ['Galvanina BIO Granatæble 0,36 l', 'Galvanina BIO Pomegranate 0.36 l'], ['Galvanina BIO Mandarin 0,36 l', 'Galvanina BIO Mandarin 0.36 l'],
  ['Galvanina BIO Gassoa 0,36 l', 'Galvanina BIO Gassosa 0.36 l'], ['Galvanina BIO Ingefær 0,36 l', 'Galvanina BIO Ginger 0.36 l'], ['Galvanina BIO Lemonade 0,36 l', 'Galvanina BIO Lemonade 0.36 l'],
  ['San Pellegrino Limonata Zero', 'San Pellegrino Limonata Zero'], ['San Pellegrino Aranciata Rossa Zero', 'San Pellegrino Aranciata Rossa Zero'],
  ['San Pellegrino Limonata Citron', 'San Pellegrino Limonata Lemon'], ['San Pellegrino Aranciata Appelsin', 'San Pellegrino Aranciata Orange'],
  ['San Pellegrino Aranciata Rossa', 'San Pellegrino Aranciata Rossa'], ['San Pellegrino Limone & Menta', 'San Pellegrino Limone & Menta'],
  ['San Benedetto Iste Lemon', 'San Benedetto Iced tea Lemon'], ['San Benedetto Iste Peach', 'San Benedetto Iced tea Peach'],
  ['Sportivo', 'Sportivo'], ['Aranciata', 'Aranciata'], ['Limonata', 'Limonata'],
  ['Frutti Rossi di Milano', 'Frutti Rossi di Milano'], ['Zenzero Limone Fresco', 'Zenzero Limone Fresco'], ['Passione Oolong', 'Passione Oolong'], ['Timo e Limone', 'Timo e Limone'], ['Pompelmo e Menta', 'Pompelmo e Menta'],
  ['Adelhardt Hyldeblomst', 'Adelhardt Elderflower'], ['Adelhardt Æblemost', 'Adelhardt Apple juice'], ['Adelhardt Appelsinjuice', 'Adelhardt Orange juice'], ['Heineken 0,33 l', 'Heineken 0.33 l'],
  ['Faxe Kondi 1,5 l', 'Faxe Kondi 1.5 l'], ['Pepsi Max 1,5 l', 'Pepsi Max 1.5 l'],
  ['Espresso', 'Espresso'], ['Americano', 'Americano'], ['Cappuccino', 'Cappuccino'], ['Latte', 'Latte'], ['Iskaffe', 'Iced coffee'], ['Varm kakao', 'Hot chocolate'], ['Chai Latte', 'Chai latte'], ['Te', 'Tea'],
]);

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

/** The stored entries plus English for every new text; an English text already stored (by Work or a person) is kept. */
function englishEntries(data) {
  check(!data || (data.brandId === BRAND_ID && data.locationId === LOCATION_ID), 'Translation document belongs to another card.');
  const entries = Array.isArray(data?.entries) ? data.entries : [], known = new Set(entries.map(e => e?.da));
  return [...entries, ...[...ENGLISH].filter(([da]) => !known.has(da)).map(([da, en]) => ({da, en}))];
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
  const rows = await readAll(SOURCE_PATHS, db, r => r.get()), {[CARD_PATH]: card, [TRANSLATIONS_PATH]: english} = await readAll([CARD_PATH, TRANSLATIONS_PATH], db, r => r.get());
  return [{migration: MIGRATION, sourceHash: hash({rows, card, english}), ...planned(rows, card), entries: englishEntries(english)}];
}

export async function applyItem(db, item) {
  check(item.migration === MIGRATION, 'Unexpected migration item.');
  await db.runTransaction(async tx => {
    const targets = await readAll(TARGET_PATHS, db, r => tx.get(r));
    check(TARGET_PATHS.every(path => !targets[path]), 'A target appeared after preview; rerun preview.');
    const rows = await readAll(SOURCE_PATHS, db, r => tx.get(r)), {[CARD_PATH]: card, [TRANSLATIONS_PATH]: english} = await readAll([CARD_PATH, TRANSLATIONS_PATH], db, r => tx.get(r));
    const {products, sections} = planned(rows, card), entries = englishEntries(english);
    check(hash({rows, card, english}) === item.sourceHash && hash({products, sections, entries}) === hash({products: item.products, sections: item.sections, entries: item.entries}), 'Catalog, menu card or translations changed since preview; rerun preview.');
    const now = new Date();
    for (const {id, ...data} of item.products) tx.create(ref(db, productPath(id)), {...data, createdAt: now, updatedAt: now});
    // Same revision rule as saving in admin: an editor holding the old revision gets "changed by someone else".
    tx.update(ref(db, CARD_PATH), {sections: item.sections, revision: (Number(card.revision) || 0) + 1, updatedAt: now, updatedBy: `migration:${MIGRATION}`});
    tx.set(ref(db, TRANSLATIONS_PATH), {brandId: BRAND_ID, locationId: LOCATION_ID, entries: item.entries}, {merge: true});
  });
}
