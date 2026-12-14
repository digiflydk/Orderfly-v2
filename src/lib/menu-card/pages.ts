import type { Allergen, ComboMenu, Location, Product } from '@/types';
import { esmeraldaProductImage } from '@/lib/esmeralda-menu-images';
import { comboEligible, comboProductsAvailable } from '@/lib/combo-eligibility';
import type { MenuCard, MenuCardLanguage } from './schema';
import { menuCardComboSchedule } from './presentation';

/** Product fields the menu card reads. Ordering and checkout prices are never derived from this. */
export type MenuCardProduct = Pick<Product, 'id' | 'brandId' | 'categoryId' | 'productName' | 'price' | 'isActive'>
  & Partial<Pick<Product, 'description' | 'priceMenuCard' | 'imageUrl' | 'allergenIds' | 'locationIds' | 'comboOnly' | 'isTestData' | 'translations'>>;

/** Combo Deal (comboMenus) fields the menu card reads; shown as a dish. Ordering never reads this view. */
export type MenuCardCombo = Pick<ComboMenu, 'id' | 'brandId' | 'comboName' | 'isActive' | 'productGroups'>
  & Partial<Pick<ComboMenu, 'locationIds' | 'description' | 'pickupPrice' | 'deliveryPrice' | 'imageUrl' | 'isTestData' | 'activeDays' | 'activeTimeSlots'>>
  & { startDate?: unknown; endDate?: unknown };

export type MenuCardImage = { thumb: string; full: string; cutout: boolean };
/** A dish, or a menu (combo) with its `schedule` line and one `contents` line per product group. */
export type MenuCardDish = {
  id: string; name: string; description: string; price: number; image: MenuCardImage | null; vegetarian: boolean; allergens: string[];
  schedule?: string; contents?: string[];
};
/** Dish ids of menus; ids on the card never contain ':' (menuCardId), so they cannot clash with product ids. */
const MENU_CARD_COMBO_PREFIX = 'combo:';
/** One scrolling page per category; `compact` when no dish has a description (drinks). */
export type MenuCardSection = { id: string; title: string; compact: boolean; image: MenuCardImage | null; dishes: MenuCardDish[] };
export type MenuCardView = { language: MenuCardLanguage; cover: MenuCardDish | null; sections: MenuCardSection[] };

type Scope = Pick<MenuCard, 'brandId' | 'locationId'>;
/** Sold at this location under the storefront rules; combo-only products count (they are menu components). */
function offered(product: MenuCardProduct, card: Scope): boolean {
  return product.isActive === true && product.brandId === card.brandId && product.isTestData !== true
    && (!product.locationIds?.length || product.locationIds.includes(card.locationId));
}

/** Shown on this location's card: a visible menu whose every dish is sold here (combo-only components included). */
export function menuCardComboShown(combo: MenuCardCombo, card: Scope, products: MenuCardProduct[]): boolean {
  return menuCardComboVisible(combo, card) && comboProductsAvailable(combo, products.filter(p => offered(p, card)));
}

/** Visible on this location's card: same rules as the storefront plus no combo-only components. */
export function menuCardProductVisible(product: MenuCardProduct, card: Scope): boolean {
  return offered(product, card) && product.comboOnly !== true;
}

/**
 * A menu is shown when it is active, this brand's, offered at this location (explicitly, as in the storefront),
 * not test data and within its start and end dates. Weekdays and time slots do not hide it (owner decision
 * 2026-12-14: shown all day); the card describes them instead (`menuCardComboSchedule`). Restaurant-only menus
 * (dineInOnly) are shown here although they cannot be ordered online.
 */
export function menuCardComboVisible(combo: MenuCardCombo, card: Scope, now = new Date()): boolean {
  return !!combo.locationIds?.includes(card.locationId)
    && comboEligible({ ...combo, locationIds: combo.locationIds!, orderTypes: [], activeDays: [], activeTimeSlots: [], dineInOnly: false }, { brandId: card.brandId, locationId: card.locationId, now });
}

/** The menu's product groups with the components sold here; groups without any are left out. */
function comboGroups(combo: MenuCardCombo, components: Map<string, MenuCardProduct>) {
  return combo.productGroups.flatMap(group => {
    const products = group.productIds.flatMap(id => components.get(id) ?? []), name = group.groupName?.trim() ?? '';
    return name && products.length ? [{ name, products }] : [];
  });
}

export function menuCardPrice(product: Pick<MenuCardProduct, 'price' | 'priceMenuCard'>): number {
  return typeof product.priceMenuCard === 'number' ? product.priceMenuCard : product.price;
}

function image(product: MenuCardProduct, isV2: boolean): MenuCardImage | null {
  const thumb = esmeraldaProductImage(isV2, product as Product, 'thumb'), full = esmeraldaProductImage(isV2, product as Product, 'full');
  if (thumb && full) return { thumb: thumb.src, full: full.src, cutout: true };
  return product.imageUrl ? { thumb: product.imageUrl, full: product.imageUrl, cutout: false } : null;
}

/** Danish → English texts translated automatically for one card (src/lib/menu-card/translations.ts). */
export type MenuCardAutoTranslations = Record<string, string>;

/** English text: the person-written translation, else the automatic one, else the Danish text. */
const english = (manual: string | undefined, danish: string, auto: MenuCardAutoTranslations) => manual?.trim() || (Object.hasOwn(auto, danish) ? auto[danish] : danish);

function dish(product: MenuCardProduct, language: MenuCardLanguage, allergens: Map<string, Allergen>, isV2: boolean, auto: MenuCardAutoTranslations): MenuCardDish {
  const en = language === 'en' ? product.translations?.en : undefined, description = product.description?.trim() || '';
  return {
    id: product.id,
    name: language === 'en' ? english(en?.productName, product.productName, auto) : product.productName,
    description: language === 'en' ? english(en?.description, description, auto) : description,
    price: menuCardPrice(product),
    image: image(product, isV2),
    vegetarian: /\(V\)/.test(product.productName),
    allergens: (product.allergenIds ?? []).flatMap(id => {
      const allergen = allergens.get(id);
      if (!allergen?.isActive) return [];
      return [language === 'en' ? english(allergen.translations?.en?.allergenName, allergen.allergenName, auto) : allergen.allergenName];
    }),
  };
}

/** Menus have no person-written English: their texts use the automatic translation, else Danish. */
function comboDish(combo: MenuCardCombo, language: MenuCardLanguage, components: Map<string, MenuCardProduct>, auto: MenuCardAutoTranslations, openingHours?: Location['openingHours']): MenuCardDish {
  const text = (danish: string) => language === 'en' ? english(undefined, danish, auto) : danish;
  const productName = (product: MenuCardProduct) => language === 'en' ? english(product.translations?.en?.productName, product.productName, auto) : product.productName;
  return {
    id: MENU_CARD_COMBO_PREFIX + combo.id,
    name: text(combo.comboName),
    description: text(combo.description?.trim() || ''),
    // Restaurant price = pickup price (owner decision 2026-12-14).
    price: combo.pickupPrice ?? combo.deliveryPrice ?? 0,
    image: combo.imageUrl ? { thumb: combo.imageUrl, full: combo.imageUrl, cutout: false } : null,
    vegetarian: false,
    allergens: [],
    schedule: menuCardComboSchedule(combo, language, openingHours),
    contents: comboGroups(combo, components).map(group => `${text(group.name)}: ${group.products.map(productName).join(' · ')}`),
  };
}

/**
 * Builds the guest view of a published card. Products and menus the card names but that are no longer
 * visible (inactive, deleted, moved, combo-only dishes, expired menus) are skipped, not removed from the stored
 * card. A menu is also skipped when one of its components is no longer sold here, as in the storefront.
 */
export function buildMenuCardView(
  card: MenuCard,
  products: MenuCardProduct[],
  allergenList: Allergen[],
  language: MenuCardLanguage,
  options: { isV2: boolean; auto?: MenuCardAutoTranslations; combos?: MenuCardCombo[]; openingHours?: Location['openingHours'] },
): MenuCardView {
  const auto = options.auto ?? {};
  const byId = new Map(products.filter(p => menuCardProductVisible(p, card)).map(p => [p.id, p]));
  const components = new Map(products.filter(p => offered(p, card)).map(p => [p.id, p])), sold = [...components.values()];
  const combos = new Map((options.combos ?? []).filter(c => menuCardComboShown(c, card, sold)).map(c => [c.id, c]));
  const allergens = new Map(allergenList.map(a => [a.id, a]));
  const productDish = (id: string) => byId.has(id) ? [dish(byId.get(id)!, language, allergens, options.isV2, auto)] : [];
  const menuDish = (id: string) => combos.has(id) ? [comboDish(combos.get(id)!, language, components, auto, options.openingHours)] : [];
  const sections = card.sections.flatMap(section => {
    const dishes = [...section.productIds.flatMap(productDish), ...section.comboIds.flatMap(menuDish)];
    if (!dishes.length) return [];
    const withImage = dishes.find(d => d.image?.cutout) ?? dishes.find(d => d.image);
    return [{ id: section.id, title: language === 'en' ? english(section.title.en, section.title.da, auto) : section.title.da, compact: dishes.every(d => !d.description), image: withImage?.image ?? null, dishes }];
  });
  const cover = card.coverProductId ? productDish(card.coverProductId) : card.coverComboId ? menuDish(card.coverComboId) : [];
  return { language, cover: cover[0] ?? null, sections };
}

/**
 * The Danish texts a guest sees on the card that have no person-written English text: category titles,
 * dish, menu, menu group and allergen names (`names`) and dish and menu descriptions (`descriptions`), without repeats.
 */
export function menuCardUntranslated(card: MenuCard, products: MenuCardProduct[], allergenList: Allergen[], combos: MenuCardCombo[] = []) {
  const view = buildMenuCardView(card, products, allergenList, 'da', { isV2: false, combos });
  const byId = new Map(products.map(p => [p.id, p])), allergens = new Map(allergenList.map(a => [a.id, a]));
  const combosById = new Map(combos.map(c => [MENU_CARD_COMBO_PREFIX + c.id, c])), components = new Map(products.filter(p => offered(p, card)).map(p => [p.id, p]));
  const names = new Set<string>(), descriptions = new Set<string>();
  const titles = new Map(card.sections.map(section => [section.id, section.title]));
  for (const section of view.sections) if (!titles.get(section.id)?.en?.trim()) names.add(section.title);
  for (const shown of [...view.sections.flatMap(section => section.dishes), ...(view.cover ? [view.cover] : [])]) {
    const combo = combosById.get(shown.id);
    if (combo) {
      names.add(shown.name);
      if (shown.description) descriptions.add(shown.description);
      for (const group of comboGroups(combo, components)) {
        names.add(group.name);
        for (const product of group.products) if (!product.translations?.en?.productName?.trim()) names.add(product.productName);
      }
      continue;
    }
    const product = byId.get(shown.id)!, en = product.translations?.en;
    if (!en?.productName?.trim()) names.add(shown.name);
    if (shown.description && !en?.description?.trim()) descriptions.add(shown.description);
    for (const id of product.allergenIds ?? []) {
      const allergen = allergens.get(id);
      if (allergen?.isActive && !allergen.translations?.en?.allergenName?.trim()) names.add(allergen.allergenName);
    }
  }
  return { names: [...names], descriptions: [...descriptions] };
}
