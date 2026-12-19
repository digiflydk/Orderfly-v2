export const description = 'Set Esmeralda Amager online ordering hours to 11:00–22:00 on Saturday and Sunday, matching the restaurant\'s new weekend opening (owner request 2026-12-19). Other days are untouched.';
export const MIGRATION = 'esmeralda-weekend-hours-2026-12-19';
export const BRAND_ID = 'oeypKaMyYcQjIwaa1PtV';
export const LOCATION_ID = 'eibiesSbluQTmp3mUqly';
const PATH = `locations/${LOCATION_ID}`;
export const HOURS = { isOpen: true, open: '11:00', close: '22:00' };
const DAYS = ['saturday', 'sunday'];

const check = (ok, message) => { if (!ok) throw new Error(message); };
const ref = db => db.collection('locations').doc(LOCATION_ID);
const same = day => day && day.isOpen === HOURS.isOpen && day.open === HOURS.open && day.close === HOURS.close;

function planned(snapshot) {
  check(snapshot.exists, 'Esmeralda Amager location not found.');
  const location = snapshot.data();
  check(location.brandId === BRAND_ID && location.slug === 'amager', 'Unexpected location ownership.');
  check(location.openingHours && typeof location.openingHours === 'object', 'Location has no opening hours.');
  const days = DAYS.filter(day => !same(location.openingHours[day]));
  return days.length ? { path: PATH, days, hours: HOURS } : null;
}

export async function plan(db) {
  const item = planned(await ref(db).get());
  return item ? [item] : [];
}

export async function applyItem(db, item) {
  check(item.path === PATH, 'Unexpected migration target.');
  await db.runTransaction(async tx => {
    const expected = planned(await tx.get(ref(db)));
    check(expected && expected.days.join() === item.days.join(), 'Opening hours changed since preview; rerun preview.');
    tx.update(ref(db), Object.fromEntries([...item.days.map(day => [`openingHours.${day}`, { ...HOURS }]), ['updatedAt', new Date()]]));
  });
}
