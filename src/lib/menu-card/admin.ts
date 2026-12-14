import 'server-only';
import { z } from 'zod';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase-admin';
import { AuthorityError } from '@/lib/access/authority';
import { authorizeTransaction } from '@/lib/access/scoped-data';
import { orderflySession, requireOrderflyAccess, verifiedOrderflyIdentity } from '@/lib/access/orderfly-session';
import { nativeCatalog } from '@/lib/access/native-catalog';
import { brandSubdomainUrl, storefrontPath } from '@/lib/brand-subdomain';
import { isSyntheticProduct } from '@/lib/synthetic-product';
import { storefrontMedia } from '@/lib/storefront-media';
import { MAX_TRANSLATION_BATCH, suggestMenuTranslations } from '@/ai/flows/translate-menu-text';
import { MAX_TRANSLATION_PRODUCTS, MENU_CARD_LIMITS, MENU_CARD_ROUTE, menuCardId, menuCardInputSchema, menuCardPath, menuCardProductIds, productTranslationSchema, type MenuCardInput, type ProductTranslation } from './schema';
import { menuCardPrice, menuCardProductVisible } from './pages';

export const MENU_CARD_PERMISSIONS = { view: 'orderfly.menu_cards:view', edit: 'orderfly.menu_cards:edit', catalogEdit: 'orderfly.catalog:edit', qrCreate: 'orderfly.qr_codes:create' } as const;

/** A rejected menu-card request with a Danish message that is safe to show. */
export class MenuCardError extends Error {
  constructor(public code: string, message: string, public status = 400) { super(message); }
}

export type MenuCardEditorProduct = {
  id: string; name: string; description: string; price: number; menuCardPrice: number; imageUrl: string | null;
  categoryId: string; visible: boolean; en: ProductTranslation;
};
export type MenuCardEditor = {
  brandId: string; locationId: string; locationName: string;
  card: (MenuCardInput & { revision: number; updatedAt: string | null }) | null;
  products: MenuCardEditorProduct[]; categories: Array<{ id: string; name: string }>;
  publicUrl: string | null; previewPath: string | null; canEdit: boolean; canTranslate: boolean; canCreateQr: boolean;
};
export type MenuCardOverviewRow = {
  brandId: string; brandName: string; locationId: string; locationName: string;
  status: 'missing' | 'draft' | 'published'; dishes: number; updatedAt: string | null;
};
export type MenuCardSuggestion = { id: string; productName: string; description: string };

const scopeSchema = z.object({ brandId: menuCardId, locationId: menuCardId }).strict();
const saveSchema = scopeSchema.extend({ revision: z.number().int().min(0), card: menuCardInputSchema }).strict();
const suggestSchema = scopeSchema.extend({ productIds: z.array(menuCardId).min(1).max(MAX_TRANSLATION_PRODUCTS) }).strict();
const translationsSchema = z.object({ brandId: menuCardId, translations: z.array(productTranslationSchema.extend({ id: menuCardId, loaded: productTranslationSchema })).min(1).max(MAX_TRANSLATION_PRODUCTS) }).strict();

type Row = Record<string, any>;
const soldAt = (product: Row, locationId: string) => !Array.isArray(product.locationIds) || !product.locationIds.length || product.locationIds.includes(locationId);
const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const sortOrder = (row: Row) => typeof row.sortOrder === 'number' ? row.sortOrder : 999999;
function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new MenuCardError('invalid_input', parsed.error.issues.find(issue => issue.code === 'custom')?.message || 'Kontrollér menukortets felter.');
  return parsed.data;
}
async function allowed(brandId: string, locationId: string, permission: string) {
  try { await requireOrderflyAccess(brandId, [locationId], permission); return true; }
  catch (error) { if (error instanceof AuthorityError && error.status === 403) return false; throw error; }
}
async function activeLocation(read: Promise<FirebaseFirestore.DocumentSnapshot>, brandId: string) {
  const location = await read;
  if (!location.exists || location.data()?.brandId !== brandId || location.data()?.isActive === false) throw new MenuCardError('location_inactive', 'Afdelingen er ikke aktiv. Menukortet kan kun redigeres for aktive afdelinger.');
  return location.data()!;
}
/** Every product must exist in this brand and be sold at the location; inactive dishes may stay on a stored card. */
function locationProducts(snapshots: FirebaseFirestore.DocumentSnapshot[], brandId: string, locationId: string) {
  for (const product of snapshots) {
    if (!product.exists || product.data()?.brandId !== brandId || !soldAt(product.data()!, locationId))
      throw new MenuCardError('invalid_product', 'En valgt ret findes ikke længere eller sælges ikke i denne afdeling. Genindlæs menukortet.');
  }
  return snapshots.map(product => ({ ...product.data()!, id: product.id }));
}

/** The menu-card status of every active location the user may view, for the module's dashboard. */
export async function readMenuCardOverview(): Promise<MenuCardOverviewRow[]> {
  const catalog = await nativeCatalog(MENU_CARD_PERMISSIONS.view), db = getAdminDb();
  const brandNames = new Map(catalog.brands.map(brand => [brand.id, brand.name]));
  const locations = catalog.locations.filter(location => location.isActive && brandNames.has(location.brandId));
  const cards = await Promise.all(locations.map(location => db.doc(menuCardPath(location.brandId, location.id)).get()));
  return locations.map((location, index): MenuCardOverviewRow => {
    const data = cards[index].exists ? cards[index].data()! : null;
    const sections: Array<{ productIds?: unknown }> = Array.isArray(data?.sections) ? data.sections : [];
    return {
      brandId: location.brandId, brandName: brandNames.get(location.brandId)!, locationId: location.id, locationName: location.name,
      status: !data ? 'missing' : data.published === true ? 'published' : 'draft',
      dishes: sections.reduce((sum, section) => sum + (Array.isArray(section.productIds) ? section.productIds.length : 0), 0),
      updatedAt: data?.updatedAt?.toDate?.().toISOString() ?? null,
    };
  }).sort((a, b) => a.brandName.localeCompare(b.brandName, 'da') || a.locationName.localeCompare(b.locationName, 'da'));
}

/** Reads one location's card with the products and categories it can be built from. */
export async function readMenuCardEditor(input: unknown): Promise<MenuCardEditor> {
  const { brandId, locationId } = parse(scopeSchema, input);
  await requireOrderflyAccess(brandId, [locationId], MENU_CARD_PERMISSIONS.view);
  const db = getAdminDb();
  const [brand, location, saved, products, categories] = await Promise.all([
    db.collection('brands').doc(brandId).get(),
    activeLocation(db.collection('locations').doc(locationId).get(), brandId),
    db.doc(menuCardPath(brandId, locationId)).get(),
    db.collection('products').where('brandId', '==', brandId).get(),
    db.collection('categories').where('locationIds', 'array-contains', locationId).get(),
  ]);
  const [canEdit, canTranslate, canCreateQr] = await Promise.all([MENU_CARD_PERMISSIONS.edit, MENU_CARD_PERMISSIONS.catalogEdit, MENU_CARD_PERMISSIONS.qrCreate].map(permission => allowed(brandId, locationId, permission)));
  let card: MenuCardEditor['card'] = null;
  if (saved.exists) {
    const data = saved.data()!, stored = menuCardInputSchema.safeParse({ published: data.published, coverProductId: data.coverProductId, sections: data.sections });
    if (!stored.success || data.brandId !== brandId || data.locationId !== locationId) throw new MenuCardError('invalid_card', 'Det gemte menukort kan ikke læses. Kontakt en administrator.', 500);
    card = { ...stored.data, revision: Number(data.revision) || 0, updatedAt: data.updatedAt?.toDate?.().toISOString() ?? null };
  }
  const brandSlug = text(brand.data()?.slug), locationSlug = text(location.slug);
  return {
    brandId, locationId, locationName: text(location.name) || locationId, card, canEdit, canTranslate, canCreateQr,
    publicUrl: brandSlug && locationSlug ? brandSubdomainUrl(brandSlug) + storefrontPath(brandSlug, true, MENU_CARD_ROUTE, locationSlug) : null,
    // The admin session cookie belongs to the admin host, so the preview opens the long path there, not the brand subdomain.
    previewPath: brandSlug && locationSlug ? `${storefrontPath(brandSlug, false, MENU_CARD_ROUTE, locationSlug)}?preview=1` : null,
    products: products.docs.map(doc => ({ ...doc.data(), id: doc.id } as Row))
      .filter(product => !isSyntheticProduct(product) && soldAt(product, locationId)).sort((a, b) => sortOrder(a) - sortOrder(b))
      .map(product => ({
        id: product.id, name: text(product.productName), description: text(product.description), price: Number(product.price) || 0,
        menuCardPrice: menuCardPrice({ price: Number(product.price) || 0, priceMenuCard: product.priceMenuCard }),
        imageUrl: typeof product.imageUrl === 'string' && product.imageUrl ? storefrontMedia(product.imageUrl, 'products', product.id, ['imageUrl']) : null,
        categoryId: text(product.categoryId), visible: menuCardProductVisible(product as never, { brandId, locationId }),
        en: { productName: text(product.translations?.en?.productName), description: text(product.translations?.en?.description) },
      })),
    categories: categories.docs.filter(doc => doc.data().isActive === true && (!doc.data().brandId || doc.data().brandId === brandId))
      .sort((a, b) => sortOrder(a.data()) - sortOrder(b.data())).map(doc => ({ id: doc.id, name: text(doc.data().categoryName) || doc.id })),
  };
}

/** Saves the card if nobody else saved it since `revision` was read (0 = new card). */
export async function saveMenuCard(input: unknown) {
  const { brandId, locationId, revision, card } = parse(saveSchema, input);
  await requireOrderflyAccess(brandId, [locationId], MENU_CARD_PERMISSIONS.edit);
  const { actorId } = await orderflySession(), db = getAdminDb(), ref = db.doc(menuCardPath(brandId, locationId));
  return db.runTransaction(async tx => {
    const [saved, , products] = await Promise.all([
      tx.get(ref),
      activeLocation(tx.get(db.collection('locations').doc(locationId)), brandId),
      Promise.all(menuCardProductIds(card).map(id => tx.get(db.collection('products').doc(id)))),
    ]);
    const current = saved.exists ? Number(saved.data()?.revision) || 0 : 0;
    if (current !== revision) throw new MenuCardError('conflict', 'Menukortet er ændret af en anden, siden du åbnede det. Genindlæs for at se den nyeste version.', 409);
    locationProducts(products, brandId, locationId);
    tx.set(ref, { ...card, brandId, locationId, revision: current + 1, updatedAt: FieldValue.serverTimestamp(), updatedBy: actorId });
    return { ...card, revision: current + 1 };
  });
}

/** English suggestions for the requested products' missing fields. Writes nothing. */
export async function suggestMenuCardTranslations(input: unknown): Promise<MenuCardSuggestion[]> {
  const { brandId, locationId, productIds } = parse(suggestSchema, input);
  await requireOrderflyAccess(brandId, [locationId], MENU_CARD_PERMISSIONS.edit);
  await requireOrderflyAccess(brandId, [locationId], MENU_CARD_PERMISSIONS.catalogEdit);
  const db = getAdminDb();
  const products = locationProducts(await Promise.all([...new Set(productIds)].map(id => db.collection('products').doc(id).get())), brandId, locationId) as Row[];
  // Only missing fields are translated; texts over the limits are left for manual translation.
  const items = products.map(product => ({
    id: product.id,
    productName: text(product.translations?.en?.productName) ? '' : text(product.productName),
    description: text(product.translations?.en?.description) ? '' : text(product.description),
  })).filter(item => item.productName.length <= MENU_CARD_LIMITS.productName && item.description.length <= MENU_CARD_LIMITS.description);
  const suggestions: MenuCardSuggestion[] = [];
  for (let i = 0; i < items.length; i += MAX_TRANSLATION_BATCH) suggestions.push(...await suggestMenuTranslations(items.slice(i, i + MAX_TRANSLATION_BATCH)));
  return suggestions;
}

/** Writes only translations.en.productName/description on brand products; an empty text removes the field. */
export async function saveProductTranslations(input: unknown) {
  const { brandId, translations } = parse(translationsSchema, input);
  const identity = await verifiedOrderflyIdentity(), db = getAdminDb(), now = new Date();
  await db.runTransaction(async tx => {
    const refs = translations.map(row => db.collection('products').doc(row.id));
    const products = await Promise.all(refs.map(ref => tx.get(ref)));
    for (const [index, product] of products.entries()) {
      if (!product.exists || product.data()?.brandId !== brandId) throw new MenuCardError('invalid_product', 'En ret findes ikke længere i dette brand. Genindlæs menukortet.');
      await authorizeTransaction(tx, identity, product.data()!, MENU_CARD_PERMISSIONS.catalogEdit, 'locations');
      // The English text the editor loaded must still be the stored one, so a newer edit is never overwritten.
      const stored = product.data()?.translations?.en ?? {}, { loaded } = translations[index];
      if (text(stored.productName) !== loaded.productName || text(stored.description) !== loaded.description) {
        throw new MenuCardError('conflict', 'En engelsk tekst er ændret af en anden i mellemtiden. Genindlæs menukortet og prøv igen.', 409);
      }
    }
    translations.forEach(({ productName, description }, index) => tx.update(refs[index], {
      'translations.en.productName': productName || FieldValue.delete(),
      'translations.en.description': description || FieldValue.delete(),
      updatedAt: now,
    }));
  });
  return translations.map(({ id, productName, description }) => ({ id, productName, description }));
}
