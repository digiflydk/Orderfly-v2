export const description = 'Esmeralda Amager QR menu card (owner request 2026-12-30): "Steak-menu – 3 retter" gets the owner\'s photo of tomato soup, steak with fries and tiramisu, and its text names the starters (tomato soup or bruschetta). English text is added to the card translations.';
export const MIGRATION = 'esmeralda-steak-menu-photo-2026-12-30';
export const BRAND_ID = 'oeypKaMyYcQjIwaa1PtV';
export const LOCATION_ID = 'eibiesSbluQTmp3mUqly';
export const COMBO_PATH = 'comboMenus/esmeralda-steak-3-retter-20261214';
export const TRANSLATIONS_PATH = `brands/${BRAND_ID}/menuCardTranslations/${LOCATION_ID}`;
export const OLD_TEXT = 'Forret, 200 g entrecote med pommes og sauce samt hjemmelavet tiramisu. Kun i restauranten.';
export const NEW = {
  imageUrl: '/images/esmeralda-v2/combos/steak-menu-3-retter.webp',
  description: 'Tomatsuppe eller bruschetta, 200 g entrecote med pommes og sauce samt hjemmelavet tiramisu. Kun i restauranten.',
};
const ENGLISH = 'Tomato soup or bruschetta, 200 g entrecôte with fries and sauce, and homemade tiramisu. Dine-in only.';

const check = (ok, message) => { if (!ok) throw new Error(message); };
const ref = (db, path) => { const [a, b, c, d] = path.split('/'); const doc = db.collection(a).doc(b); return c ? doc.collection(c).doc(d) : doc; };

/** The writes still needed, or null when applied. Throws on anything unexpected. */
function changes(combo, english) {
  check(combo, `Required document missing: ${COMBO_PATH}`);
  check(combo.brandId === BRAND_ID && combo.locationIds?.includes(LOCATION_ID) && combo.isTestData !== true && combo.comboName === 'Steak-menu – 3 retter', `${COMBO_PATH} is not the Esmeralda Amager steak menu.`);
  check(!english || (english.brandId === BRAND_ID && english.locationId === LOCATION_ID), 'Translation document belongs to another card.');
  const entries = Array.isArray(english?.entries) ? english.entries : [];
  const comboDone = combo.imageUrl === NEW.imageUrl && combo.description === NEW.description;
  const englishDone = entries.some(entry => entry?.da === NEW.description);
  if (comboDone && englishDone) return null;
  // The campaign set the Entrecote photo (an https URL); anything else means someone edited the menu in admin.
  if (!comboDone) check(combo.description === OLD_TEXT && /^https:\/\//.test(combo.imageUrl ?? ''), `${COMBO_PATH} was edited since the campaign setup; review before rerunning.`);
  // fromImage ties the write to the photo seen in preview, so a photo changed in between is never overwritten.
  return { fromImage: comboDone ? null : combo.imageUrl, entries: englishDone ? null : [...entries, { da: NEW.description, en: ENGLISH }] };
}

const read = async (get, db) => {
  const [combo, english] = await Promise.all([COMBO_PATH, TRANSLATIONS_PATH].map(path => get(ref(db, path))));
  return [combo.exists ? combo.data() : undefined, english.exists ? english.data() : undefined];
};

export async function plan(db) {
  const planned = changes(...await read(r => r.get(), db));
  return planned ? [{ migration: MIGRATION, path: COMBO_PATH, ...planned }] : [];
}

export async function applyItem(db, item) {
  check(item.migration === MIGRATION, 'Unexpected migration item.');
  await db.runTransaction(async tx => {
    const expected = changes(...await read(r => tx.get(r), db));
    check(expected && JSON.stringify(expected) === JSON.stringify({ fromImage: item.fromImage, entries: item.entries }), 'Steak menu or translations changed since preview; rerun preview.');
    const now = new Date();
    if (expected.fromImage) tx.update(ref(db, COMBO_PATH), { ...NEW, updatedAt: now });
    if (expected.entries) tx.set(ref(db, TRANSLATIONS_PATH), { brandId: BRAND_ID, locationId: LOCATION_ID, entries: expected.entries }, { merge: true });
  });
}
