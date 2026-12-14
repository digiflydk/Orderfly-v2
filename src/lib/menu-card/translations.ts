import 'server-only';
import { getAdminDb } from '@/lib/firebase-admin';
import type { MenuCardAutoTranslations } from './pages';

/**
 * English for a QR menu card that no person wrote in the product sheet, section title or menu (owner decision
 * 2026-12-14, 1.11.1): the QR menu card never calls AI. Work translates the card's texts and stores them in releases,
 * through reviewed migrations, at brands/{brandId}/menuCardTranslations/{locationId} as { entries: [{ da, en }] },
 * keyed by the exact Danish text. A new or renamed text shows in Danish until a release or a person adds English.
 * Server-only collection; browser rules deny all.
 */
export const menuCardTranslationsPath = (brandId: string, locationId: string) => `brands/${brandId}/menuCardTranslations/${locationId}`;

type Stored = { entries?: Array<{ da?: unknown; en?: unknown }> };
const entries = (data: Stored | undefined): MenuCardAutoTranslations => Object.fromEntries((Array.isArray(data?.entries) ? data!.entries : [])
  .filter(e => typeof e?.da === 'string' && typeof e.en === 'string' && e.en.trim()).map(e => [e.da as string, (e.en as string).trim()]));

export async function readMenuCardTranslations(brandId: string, locationId: string): Promise<MenuCardAutoTranslations> {
  return entries((await getAdminDb().doc(menuCardTranslationsPath(brandId, locationId)).get()).data() as Stored | undefined);
}
