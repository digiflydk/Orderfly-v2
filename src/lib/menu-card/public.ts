import 'server-only';
import { notFound } from 'next/navigation';
import { unstable_cache } from 'next/cache';
import { after } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { getBrandAndLocation } from '@/lib/data/brand-location';
import { getMenuForRender } from '@/lib/server/catalog';
import { getPublicAllergens } from '@/lib/server/public-allergens';
import { requireOrderflyAccess } from '@/lib/access/orderfly-session';
import { AuthorityError } from '@/lib/access/authority';
import { storefrontV2Enabled } from '@/lib/esmeralda-v2-host';
import { MENU_CARD_LANGUAGES, menuCardPath, parseStoredMenuCard, type MenuCard, type MenuCardLanguage } from './schema';
import { storefrontRows } from '@/lib/storefront-cache';
import { buildMenuCardView, type MenuCardCombo, type MenuCardProduct, type MenuCardView } from './pages';
import { missingMenuCardTranslations, readMenuCardTranslations, translateMenuCard } from './translations';

export type PublicMenuCard = {
  brandName: string;
  locationName: string;
  /** Unpublished card shown to an employee with `orderfly.menu_cards:view` (`?preview=1`). */
  preview: boolean;
  views: Record<MenuCardLanguage, MenuCardView>;
};

/** The stored card, or null when it is missing, invalid or not this brand's and location's. */
async function readMenuCard(brandId: string, locationId: string): Promise<(MenuCard & { revision: number }) | null> {
  const data = (await getAdminDb().doc(menuCardPath(brandId, locationId)).get()).data();
  if (!data || data.brandId !== brandId || data.locationId !== locationId) return null;
  const parsed = parseStoredMenuCard(data);
  return parsed.success ? { ...parsed.data, brandId, locationId, revision: Number(data.revision) || 0 } : null;
}
const cachedMenuCard = unstable_cache(readMenuCard, ['menu-card-public-v1'], { revalidate: 60, tags: ['storefront'] });
const cachedTranslations = unstable_cache(readMenuCardTranslations, ['menu-card-translations-v1'], { revalidate: 60, tags: ['storefront'] });

/** Uncached card for an authorized preview; null when the viewer may not see unpublished cards. */
async function previewMenuCard(brandId: string, locationId: string) {
  try {
    await requireOrderflyAccess(brandId, [locationId], 'orderfly.menu_cards:view');
  } catch (error) {
    if (error instanceof AuthorityError) return null;
    throw error;
  }
  return readMenuCard(brandId, locationId);
}

/**
 * Guest view of a location's QR menu card in every card language. Unknown, inactive or foreign
 * locations, suspended brands and missing, invalid, unpublished or empty cards are not found.
 */
export async function loadPublicMenuCard(brandSlug: string, locationSlug: string, options: { preview: boolean }): Promise<PublicMenuCard> {
  const { brand, location } = await getBrandAndLocation(brandSlug, locationSlug);
  if (!brand || brand.status === 'suspended' || !location || location.brandId !== brand.id || location.isActive === false) notFound();
  const draft = options.preview ? await previewMenuCard(brand.id, location.id) : null;
  const card = draft ?? await cachedMenuCard(brand.id, location.id);
  if (!card || !(card.published || draft)) notFound();
  const [menu, allergens, auto, combos] = await Promise.all([
    getMenuForRender({ brandId: brand.id, locationId: location.id }), getPublicAllergens(), cachedTranslations(brand.id, location.id),
    // Active, non-test menus of this brand offered at this location: the storefront's cached read.
    storefrontRows('comboMenus', brand.id, location.id) as Promise<MenuCardCombo[]>,
  ]);
  const products = Object.values(menu.productsByCategory).flat() as unknown as MenuCardProduct[];
  const view = { isV2: storefrontV2Enabled(brand), auto, combos, openingHours: location.openingHours };
  const views = Object.fromEntries(MENU_CARD_LANGUAGES.map(language => [language, buildMenuCardView(card, products, allergens, language, view)])) as PublicMenuCard['views'];
  // Texts without English (a dish added or renamed in the catalogue) are translated after the response; until
  // then, and if Gemini fails, the guest sees the Danish text. Saving the card also translates (admin.ts).
  const missing = missingMenuCardTranslations(card, products, allergens, auto, combos);
  if (missing.names.length || missing.descriptions.length) {
    after(() => translateMenuCard(card, products, allergens, { retry: true, combos }).catch(error => console.error('[menu-card] Automatic translation failed', error)));
  }
  if (!views.da.sections.length) notFound();
  return { brandName: brand.name, locationName: location.name, preview: !card.published, views };
}
