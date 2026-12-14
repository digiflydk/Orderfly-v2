import 'server-only';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase-admin';
import { MAX_TRANSLATION_BATCH, suggestMenuTranslations, type MenuTranslator } from '@/ai/flows/translate-menu-text';
import type { Allergen } from '@/types';
import { MENU_CARD_LIMITS, menuCardPath, type MenuCard } from './schema';
import { menuCardUntranslated, type MenuCardAutoTranslations, type MenuCardProduct } from './pages';

/**
 * Automatic English for a QR menu card (owner decision 2026-12-14: translation is not a manual step).
 * Every Danish text a guest sees without person-written English is translated by Gemini and stored per card
 * at brands/{brandId}/menuCardTranslations/{locationId} as { entries: [{ da, en }] }, keyed by the Danish
 * text so a changed Danish text is translated again. Server-only collection; browser rules deny all.
 */
export const menuCardTranslationsPath = (brandId: string, locationId: string) => `brands/${brandId}/menuCardTranslations/${locationId}`;

/** A guest visit starts at most one translation run per card in this period. */
export const AUTO_TRANSLATION_RETRY_MS = 10 * 60 * 1000;

type Stored = { entries?: Array<{ da?: unknown; en?: unknown }>; attemptedAt?: { toMillis?: () => number } };
const entries = (data: Stored | undefined): MenuCardAutoTranslations => Object.fromEntries((Array.isArray(data?.entries) ? data!.entries : [])
  .filter(e => typeof e?.da === 'string' && typeof e.en === 'string' && e.en.trim()).map(e => [e.da as string, (e.en as string).trim()]));

export async function readMenuCardTranslations(brandId: string, locationId: string): Promise<MenuCardAutoTranslations> {
  return entries((await getAdminDb().doc(menuCardTranslationsPath(brandId, locationId)).get()).data() as Stored | undefined);
}

/** The texts the card shows that have neither person-written nor automatic English. */
export function missingMenuCardTranslations(card: MenuCard, products: MenuCardProduct[], allergens: Allergen[], auto: MenuCardAutoTranslations) {
  const { names, descriptions } = menuCardUntranslated(card, products, allergens);
  return { names: names.filter(t => !Object.hasOwn(auto, t)), descriptions: descriptions.filter(t => !Object.hasOwn(auto, t)), wanted: new Set([...names, ...descriptions]) };
}

/**
 * Translates the card's missing texts and stores them with the still-used earlier ones (unused entries are
 * dropped). `retry` (guest visits) skips the run when one started within AUTO_TRANSLATION_RETRY_MS, so a busy
 * card never calls Gemini twice for the same gap. Returns how many texts were translated and how many are still missing.
 */
export async function translateMenuCard(
  card: MenuCard & { revision: number }, products: MenuCardProduct[], allergens: Allergen[],
  options: { retry?: boolean } = {}, translate?: MenuTranslator,
): Promise<{ translated: number; missing: number; entries?: MenuCardAutoTranslations }> {
  const db = getAdminDb(), ref = db.doc(menuCardTranslationsPath(card.brandId, card.locationId));
  const cardRef = db.doc(menuCardPath(card.brandId, card.locationId));
  const claimed = await db.runTransaction(async tx => {
    const data = (await tx.get(ref)).data() as Stored | undefined;
    const missing = missingMenuCardTranslations(card, products, allergens, entries(data));
    if (!missing.names.length && !missing.descriptions.length) return null;
    if (options.retry && (data?.attemptedAt?.toMillis?.() ?? 0) > Date.now() - AUTO_TRANSLATION_RETRY_MS) return null;
    tx.set(ref, { brandId: card.brandId, locationId: card.locationId, attemptedAt: FieldValue.serverTimestamp() }, { merge: true });
    return { ...missing, known: entries(data) };
  });
  if (!claimed) return { translated: 0, missing: 0 };
  // Names go in the name field and descriptions in the description field, so each gets the right style and limit.
  // A text that cannot be sent (empty or over the limit) is stored as itself, so it is shown in Danish and not retried.
  const texts = [...claimed.names, ...claimed.descriptions], kept: MenuCardAutoTranslations = {};
  const items = texts.flatMap((da, i) => {
    const item = i < claimed.names.length ? { id: String(i), productName: da, description: '' } : { id: String(i), productName: '', description: da };
    if (da.trim() && item.productName.length <= MENU_CARD_LIMITS.productName && item.description.length <= MENU_CARD_LIMITS.description) return [item];
    kept[da] = da; return [];
  });
  const batches = [];
  for (let i = 0; i < items.length; i += MAX_TRANSLATION_BATCH) batches.push(suggestMenuTranslations(items.slice(i, i + MAX_TRANSLATION_BATCH), translate));
  // A failed batch loses only its own texts; they stay missing and are retried.
  const settled = await Promise.allSettled(batches);
  settled.forEach(result => { if (result.status === 'rejected') console.error('[menu-card] Translation batch failed', result.reason); });
  const translated: MenuCardAutoTranslations = Object.fromEntries(settled.flatMap(result => result.status === 'fulfilled' ? result.value : [])
    .map(t => [texts[Number(t.id)], t.productName || t.description]).filter(([, en]) => en));
  const stored = await db.runTransaction(async tx => {
    const current = entries((await tx.get(ref)).data() as Stored | undefined), merged = { ...current, ...kept, ...translated };
    // Drop only texts this run knew were no longer on the card, and only while the stored card is the one this run
    // translated: a newer save may use them again. Entries another run added meanwhile stay.
    const prune = (Number((await tx.get(cardRef)).data()?.revision) || 0) === card.revision;
    const keep = (da: string) => !prune || claimed.wanted.has(da) || !Object.hasOwn(claimed.known, da);
    const retained: MenuCardAutoTranslations = Object.fromEntries(Object.keys(merged).filter(keep).map(da => [da, merged[da]]));
    tx.set(ref, { entries: Object.entries(retained).map(([da, en]) => ({ da, en })) }, { merge: true });
    return entries({ entries: Object.entries(retained).map(([da, en]) => ({ da, en })) });
  });
  return { translated: Object.keys(translated).length, missing: items.filter(item => !Object.hasOwn(translated, texts[Number(item.id)])).length, entries: stored };
}
