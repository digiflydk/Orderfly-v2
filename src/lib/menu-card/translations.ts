import 'server-only';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase-admin';
import { MAX_TRANSLATION_BATCH, suggestMenuTranslations, type MenuTranslator } from '@/ai/flows/translate-menu-text';
import type { Allergen } from '@/types';
import { MENU_CARD_LIMITS, type MenuCard } from './schema';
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
  return { names: names.filter(t => !auto[t]), descriptions: descriptions.filter(t => !auto[t]), wanted: new Set([...names, ...descriptions]) };
}

/**
 * Translates the card's missing texts and stores them with the still-used earlier ones (unused entries are
 * dropped). `retry` (guest visits) skips the run when one started within AUTO_TRANSLATION_RETRY_MS, so a busy
 * card never calls Gemini twice for the same gap. Returns the number of new translations.
 */
export async function translateMenuCard(
  card: MenuCard, products: MenuCardProduct[], allergens: Allergen[],
  options: { retry?: boolean } = {}, translate?: MenuTranslator,
): Promise<number> {
  const db = getAdminDb(), ref = db.doc(menuCardTranslationsPath(card.brandId, card.locationId));
  const claimed = await db.runTransaction(async tx => {
    const data = (await tx.get(ref)).data() as Stored | undefined;
    const missing = missingMenuCardTranslations(card, products, allergens, entries(data));
    if (!missing.names.length && !missing.descriptions.length) return null;
    if (options.retry && (data?.attemptedAt?.toMillis?.() ?? 0) > Date.now() - AUTO_TRANSLATION_RETRY_MS) return null;
    tx.set(ref, { brandId: card.brandId, locationId: card.locationId, attemptedAt: FieldValue.serverTimestamp() }, { merge: true });
    return missing;
  });
  if (!claimed) return 0;
  // Names go in the name field and descriptions in the description field, so each gets the right style and limit.
  const texts = [...claimed.names, ...claimed.descriptions];
  const items = texts.map((da, i) => i < claimed.names.length ? { id: String(i), productName: da, description: '' } : { id: String(i), productName: '', description: da })
    .filter(item => item.productName.length <= MENU_CARD_LIMITS.productName && item.description.length <= MENU_CARD_LIMITS.description);
  const batches = [];
  for (let i = 0; i < items.length; i += MAX_TRANSLATION_BATCH) batches.push(suggestMenuTranslations(items.slice(i, i + MAX_TRANSLATION_BATCH), translate));
  const translated = Object.fromEntries((await Promise.all(batches)).flat().map(t => [texts[Number(t.id)], t.productName || t.description]).filter(([, en]) => en));
  await db.runTransaction(async tx => {
    const current = entries((await tx.get(ref)).data() as Stored | undefined), merged = { ...current, ...translated };
    tx.set(ref, { entries: [...claimed.wanted].filter(da => merged[da]).map(da => ({ da, en: merged[da] })) }, { merge: true });
  });
  return Object.keys(translated).length;
}
