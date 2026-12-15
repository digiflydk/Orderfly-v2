import { z } from 'zod';

/** Languages a QR menu card can be shown in; Danish is the source language. */
export const MENU_CARD_LANGUAGES = ['da', 'en'] as const;
export type MenuCardLanguage = (typeof MENU_CARD_LANGUAGES)[number];

export const MENU_CARD_LIMITS = { sections: 30, productsPerSection: 60, combosPerSection: 30, title: 60, productName: 120, description: 1000, allergenName: 60 } as const;

/** Firestore document id as used on menu cards (products, brands, locations). */
export const menuCardId = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const title = z.object({
  da: z.string().trim().min(1).max(MENU_CARD_LIMITS.title),
  en: z.string().trim().max(MENU_CARD_LIMITS.title).optional(),
}).strict();

/**
 * Editable part of a menu card. Stored at brands/{brandId}/menuCards/{locationId}; one card per location.
 * A section lists dishes (`productIds`) and menus (`comboIds`, Combo Deals in comboMenus); the cover is one
 * dish or one menu. `comboIds` and `coverComboId` default to empty, so cards saved before 1.11.0 still parse.
 * `showImages` (default true, so older cards keep their photos) hides the dish photos on the guest card; the cover keeps its own.
 */
export const menuCardInputSchema = z.object({
  published: z.boolean(),
  showImages: z.boolean().default(true),
  coverProductId: menuCardId.nullable(),
  coverComboId: menuCardId.nullable().default(null),
  sections: z.array(z.object({
    id: z.string().regex(/^[a-z0-9-]{1,40}$/),
    title,
    productIds: z.array(menuCardId).max(MENU_CARD_LIMITS.productsPerSection),
    comboIds: z.array(menuCardId).max(MENU_CARD_LIMITS.combosPerSection).default([]),
  }).strict()).max(MENU_CARD_LIMITS.sections),
}).strict().superRefine((card, ctx) => {
  const sectionIds = new Set<string>(), productIds = new Set<string>(), comboIds = new Set<string>();
  if (card.coverProductId && card.coverComboId) ctx.addIssue({ code: 'custom', path: ['coverComboId'], message: 'Vælg enten en ret eller en menu til forsiden.' });
  card.sections.forEach((section, s) => {
    if (sectionIds.has(section.id)) ctx.addIssue({ code: 'custom', path: ['sections', s, 'id'], message: 'Kategorien findes allerede.' });
    sectionIds.add(section.id);
    section.productIds.forEach((productId, p) => {
      if (productIds.has(productId)) ctx.addIssue({ code: 'custom', path: ['sections', s, 'productIds', p], message: 'Retten står allerede på kortet.' });
      productIds.add(productId);
    });
    section.comboIds.forEach((comboId, c) => {
      if (comboIds.has(comboId)) ctx.addIssue({ code: 'custom', path: ['sections', s, 'comboIds', c], message: 'Menuen står allerede på kortet.' });
      comboIds.add(comboId);
    });
  });
});

export type MenuCardInput = z.infer<typeof menuCardInputSchema>;

/** The editable fields of a stored card document, validated (other stored fields are ignored). */
export function parseStoredMenuCard(data: Record<string, unknown>) {
  return menuCardInputSchema.safeParse({ published: data.published, showImages: data.showImages, coverProductId: data.coverProductId, coverComboId: data.coverComboId, sections: data.sections });
}
export type MenuCardSection = MenuCardInput['sections'][number];
export type MenuCard = MenuCardInput & { brandId: string; locationId: string; updatedAt?: string; updatedBy?: string };

/** Person-written English product text (overrides the stored menu-card translation); an empty string removes it. */
export const productTranslationSchema = z.object({
  productName: z.string().trim().max(MENU_CARD_LIMITS.productName),
  description: z.string().trim().max(MENU_CARD_LIMITS.description),
}).strict();
export type ProductTranslation = z.infer<typeof productTranslationSchema>;

/** Every product id referenced by a card, cover included. */
export function menuCardProductIds(card: Pick<MenuCardInput, 'coverProductId' | 'sections'>): string[] {
  const ids = new Set(card.sections.flatMap(section => section.productIds));
  if (card.coverProductId) ids.add(card.coverProductId);
  return [...ids];
}

/** Every combo (menu) id referenced by a card, cover included. */
export function menuCardComboIds(card: Pick<MenuCardInput, 'coverComboId' | 'sections'>): string[] {
  const ids = new Set(card.sections.flatMap(section => section.comboIds));
  if (card.coverComboId) ids.add(card.coverComboId);
  return [...ids];
}

/** Firestore path of a location's single menu card (server-only collection; browser rules deny all). */
export function menuCardPath(brandId: string, locationId: string): string {
  return `brands/${brandId}/menuCards/${locationId}`;
}

export { MENU_CARD_ROUTE } from '@/lib/brand-subdomain';

