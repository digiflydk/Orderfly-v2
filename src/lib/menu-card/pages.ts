import type { Allergen, Product } from '@/types';
import { esmeraldaProductImage } from '@/lib/esmeralda-menu-images';
import type { MenuCard, MenuCardLanguage } from './schema';

/** Product fields the menu card reads. Ordering and checkout prices are never derived from this. */
export type MenuCardProduct = Pick<Product, 'id' | 'brandId' | 'categoryId' | 'productName' | 'price' | 'isActive'>
  & Partial<Pick<Product, 'description' | 'priceMenuCard' | 'imageUrl' | 'allergenIds' | 'locationIds' | 'comboOnly' | 'isTestData' | 'translations'>>;

export type MenuCardImage = { thumb: string; full: string; cutout: boolean };
export type MenuCardDish = { id: string; name: string; description: string; price: number; image: MenuCardImage | null; vegetarian: boolean; allergens: string[] };
export type MenuCardPage = { sectionId: string; title: string; compact: boolean; dishes: MenuCardDish[] };
export type MenuCardSectionSummary = { id: string; title: string; firstPage: number; lastPage: number; image: MenuCardImage | null };
export type MenuCardView = { language: MenuCardLanguage; cover: MenuCardDish | null; sections: MenuCardSectionSummary[]; pages: MenuCardPage[] };

export const DISHES_PER_PAGE = 5;
export const COMPACT_DISHES_PER_PAGE = 7;

/** Visible on this location's card: same rules as the storefront plus no combo-only components. */
export function menuCardProductVisible(product: MenuCardProduct, card: Pick<MenuCard, 'brandId' | 'locationId'>): boolean {
  return product.isActive === true && product.brandId === card.brandId && product.comboOnly !== true && product.isTestData !== true
    && (!product.locationIds?.length || product.locationIds.includes(card.locationId));
}

export function menuCardPrice(product: Pick<MenuCardProduct, 'price' | 'priceMenuCard'>): number {
  return typeof product.priceMenuCard === 'number' ? product.priceMenuCard : product.price;
}

function image(product: MenuCardProduct, isV2: boolean): MenuCardImage | null {
  const thumb = esmeraldaProductImage(isV2, product as Product, 'thumb'), full = esmeraldaProductImage(isV2, product as Product, 'full');
  if (thumb && full) return { thumb: thumb.src, full: full.src, cutout: true };
  return product.imageUrl ? { thumb: product.imageUrl, full: product.imageUrl, cutout: false } : null;
}

function dish(product: MenuCardProduct, language: MenuCardLanguage, allergens: Map<string, Allergen>, isV2: boolean): MenuCardDish {
  const en = language === 'en' ? product.translations?.en : undefined;
  return {
    id: product.id,
    name: en?.productName || product.productName,
    description: en?.description || product.description?.trim() || '',
    price: menuCardPrice(product),
    image: image(product, isV2),
    vegetarian: /\(V\)/.test(product.productName),
    allergens: (product.allergenIds ?? []).flatMap(id => {
      const allergen = allergens.get(id);
      if (!allergen?.isActive) return [];
      return [(language === 'en' && allergen.translations?.en?.allergenName) || allergen.allergenName];
    }),
  };
}

/**
 * Builds the guest view of a published card. Products the card names but that are no longer
 * visible (inactive, deleted, moved, combo-only) are skipped, not removed from the stored card.
 */
export function buildMenuCardView(
  card: MenuCard,
  products: MenuCardProduct[],
  allergenList: Allergen[],
  language: MenuCardLanguage,
  options: { isV2: boolean },
): MenuCardView {
  const byId = new Map(products.filter(p => menuCardProductVisible(p, card)).map(p => [p.id, p]));
  const allergens = new Map(allergenList.map(a => [a.id, a]));
  const pages: MenuCardPage[] = [], sections: MenuCardSectionSummary[] = [];
  for (const section of card.sections) {
    const dishes = section.productIds.flatMap(id => byId.has(id) ? [dish(byId.get(id)!, language, allergens, options.isV2)] : []);
    if (!dishes.length) continue;
    const title = (language === 'en' && section.title.en) || section.title.da;
    const compact = dishes.every(d => !d.description);
    const size = compact ? COMPACT_DISHES_PER_PAGE : DISHES_PER_PAGE;
    const firstPage = pages.length + 1;
    for (let i = 0; i < dishes.length; i += size) pages.push({ sectionId: section.id, title, compact, dishes: dishes.slice(i, i + size) });
    const withImage = dishes.find(d => d.image?.cutout) ?? dishes.find(d => d.image);
    sections.push({ id: section.id, title, firstPage, lastPage: pages.length, image: withImage?.image ?? null });
  }
  const coverProduct = card.coverProductId ? byId.get(card.coverProductId) : undefined;
  return { language, cover: coverProduct ? dish(coverProduct, language, allergens, options.isV2) : null, sections, pages };
}
