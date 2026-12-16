import { BRAND_ID, TARGET_ID } from './esmeralda-first-combo-menu-2026-10-30.mjs';
export { BRAND_ID, TARGET_ID };

export const description = 'Store on the Esmeralda V2 Pizzamenu that its optional extra-drinks topping group is not offered (the menu includes a drink), replacing the ids hard-coded in the shared combo builder (#975).';
export const MIGRATION = 'esmeralda-combo-excluded-drinks-2026-12-16';
/** Optional "Drikke til maden" topping group with larger extra drinks. */
export const EXTRA_DRINKS_GROUP_ID = 'D7lnGx57JS0BnSFqSzHn';
const TARGET_PATH = `comboMenus/${TARGET_ID}`;
const VALUE = [EXTRA_DRINKS_GROUP_ID];

const check = (ok, message) => { if (!ok) throw new Error(message); };
const ref = db => db.collection('comboMenus').doc(TARGET_ID);
const same = value => Array.isArray(value) && value.length === VALUE.length && value.every((id, i) => id === VALUE[i]);

function planned(snapshot) {
  check(snapshot.exists, 'Pizzamenu not found.');
  const menu = snapshot.data();
  check(menu.brandId === BRAND_ID && menu.setupMigration === 'esmeralda-first-combo-menu-2026-10-30', 'Unexpected menu ownership or provenance.');
  if (same(menu.excludedToppingGroupIds)) return null;
  check(menu.excludedToppingGroupIds === undefined, 'excludedToppingGroupIds already holds another value; review before changing it.');
  check(Array.isArray(menu.productGroups) && menu.productGroups.length > 0, 'Unexpected menu shape.');
  return { path: TARGET_PATH, excludedToppingGroupIds: VALUE };
}

export async function plan(db) {
  const item = planned(await ref(db).get());
  return item ? [item] : [];
}

export async function applyItem(db, item) {
  check(item.path === TARGET_PATH, 'Unexpected migration target.');
  await db.runTransaction(async tx => {
    const expected = planned(await tx.get(ref(db)));
    check(expected && same(item.excludedToppingGroupIds), 'Menu or manifest changed since preview; rerun preview.');
    tx.update(ref(db), { excludedToppingGroupIds: VALUE, updatedAt: new Date() });
  });
}
