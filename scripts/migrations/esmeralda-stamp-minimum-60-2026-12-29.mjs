import { createRequire } from 'node:module';

export const description = 'Set the Esmeralda Club minimum purchase for a stamp to 60 kr (owner request 2026-12-29), saved as a new program version with the same text publication and change log as the admin settings page.';

export const BRAND_ID = 'oeypKaMyYcQjIwaa1PtV';
const MINIMUM_ORE = 6000;
const AUTHOR = { id: 'migration:esmeralda-stamp-minimum-60-2026-12-29', name: 'Orderfly (ejerens ønske 2026-12-29)' };

// The admin save itself (saveProgramSettings in src/lib/loyalty/stamp-card/admin.ts), loaded the
// way the unit tests load production TypeScript, so the version, the customer texts that state the
// minimum and the "settings_changed" log entry are exactly what the settings page would write.
function stampCard() {
  const { loadTs } = createRequire(import.meta.url)('../../tests/helpers/load-ts.cjs');
  const mocks = { 'server-only': {} };
  return { ...loadTs('src/lib/loyalty/stamp-card/admin.ts', mocks), readProgram: loadTs('src/lib/loyalty/stamp-card/model.ts', mocks).readProgram };
}

export async function plan(db) {
  const program = stampCard().readProgram(BRAND_ID, (await db.collection('loyaltyPrograms').doc(BRAND_ID).get()).data());
  if (program.version === 0) throw new Error('Esmeralda has no saved stamp card program; nothing is planned.');
  if (program.settings.minimumAmountOre === MINIMUM_ORE) return [];
  return [{ path: `loyaltyPrograms/${BRAND_ID}`, version: program.version, from: program.settings.minimumAmountOre, to: MINIMUM_ORE }];
}

// Only the reviewed program version is changed, and only its minimum.
export async function applyItem(db, item) {
  const { readProgram, saveProgramSettings, saveSettingsSchema } = stampCard();
  await db.runTransaction(async tx => {
    const program = readProgram(BRAND_ID, (await tx.get(db.collection('loyaltyPrograms').doc(BRAND_ID))).data());
    if (program.version !== item.version || program.settings.minimumAmountOre !== item.from)
      throw new Error(`${item.path} changed after the preview; nothing is written.`);
    const input = saveSettingsSchema.parse({ brandId: BRAND_ID, version: item.version, settings: { ...program.settings, minimumAmountOre: item.to } });
    const result = await saveProgramSettings(db, tx, AUTHOR, input, Date.now());
    if (result.changed !== 1) throw new Error(`${item.path}: expected one changed setting, got ${result.changed}; nothing is written.`);
  });
}
