import 'server-only';
import { z } from 'zod';
import { FieldValue } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase-admin';
import { AuthorityError } from '@/lib/access/authority';
import { orderflySession, requireOrderflyAccess } from '@/lib/access/orderfly-session';
import { nativeCatalog } from '@/lib/access/native-catalog';
import { brandSubdomainUrl, storefrontPath } from '@/lib/brand-subdomain';
import { isSyntheticProduct } from '@/lib/synthetic-product';
import { storefrontMedia } from '@/lib/storefront-media';
import { getPublicAllergens } from '@/lib/server/public-allergens';
import { MENU_CARD_ROUTE, menuCardComboIds, menuCardId, menuCardInputSchema, menuCardPath, menuCardProductIds, parseStoredMenuCard, type MenuCardInput } from './schema';
import { menuCardComboShown, menuCardPrice, menuCardProductVisible, type MenuCardCombo, type MenuCardProduct } from './pages';
import { translateMenuCard } from './translations';

export const MENU_CARD_PERMISSIONS = { view: 'orderfly.menu_cards:view', edit: 'orderfly.menu_cards:edit', qrCreate: 'orderfly.qr_codes:create' } as const;

/** A rejected menu-card request with a Danish message that is safe to show. */
export class MenuCardError extends Error {
  constructor(public code: string, message: string, public status = 400) { super(message); }
}

export type MenuCardEditorProduct = {
  id: string; name: string; description: string; price: number; menuCardPrice: number; imageUrl: string | null;
  categoryId: string; visible: boolean;
};
/** A menu (Combo Deal) offered at the location; `price` is the pickup price, which the card shows. */
export type MenuCardEditorCombo = { id: string; name: string; price: number; imageUrl: string | null; visible: boolean };
export type MenuCardEditor = {
  brandId: string; locationId: string; locationName: string;
  card: (MenuCardInput & { revision: number; updatedAt: string | null }) | null;
  products: MenuCardEditorProduct[]; combos: MenuCardEditorCombo[]; categories: Array<{ id: string; name: string }>;
  publicUrl: string | null; previewPath: string | null; canEdit: boolean; canCreateQr: boolean;
};
export type MenuCardOverviewRow = {
  brandId: string; brandName: string; locationId: string; locationName: string;
  status: 'missing' | 'draft' | 'published'; dishes: number; updatedAt: string | null;
};

const scopeSchema = z.object({ brandId: menuCardId, locationId: menuCardId }).strict();
const saveSchema = scopeSchema.extend({ revision: z.number().int().min(0), card: menuCardInputSchema }).strict();

type Row = Record<string, any>;
const soldAt = (product: Row, locationId: string) => !Array.isArray(product.locationIds) || !product.locationIds.length || product.locationIds.includes(locationId);
const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const sortOrder = (row: Row) => typeof row.sortOrder === 'number' ? row.sortOrder : 999999;
function parse<S extends z.ZodTypeAny>(schema: S, input: unknown): z.output<S> {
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
/** Every menu must exist in this brand and name the location explicitly (as the storefront requires); expired or inactive menus may stay. */
function locationCombos(snapshots: FirebaseFirestore.DocumentSnapshot[], brandId: string, locationId: string) {
  for (const combo of snapshots) {
    const data = combo.data();
    if (!combo.exists || data?.brandId !== brandId || !Array.isArray(data.locationIds) || !data.locationIds.includes(locationId))
      throw new MenuCardError('invalid_combo', 'En valgt menu findes ikke længere eller sælges ikke i denne afdeling. Genindlæs menukortet.');
  }
  return snapshots.map(combo => ({ ...combo.data()!, id: combo.id }) as unknown as MenuCardCombo);
}

/** The menu-card status of every active location the user may view, for the module's dashboard. */
export async function readMenuCardOverview(): Promise<MenuCardOverviewRow[]> {
  const catalog = await nativeCatalog(MENU_CARD_PERMISSIONS.view), db = getAdminDb();
  const brandNames = new Map(catalog.brands.map(brand => [brand.id, brand.name]));
  const locations = catalog.locations.filter(location => location.isActive && brandNames.has(location.brandId));
  const cards = await Promise.all(locations.map(location => db.doc(menuCardPath(location.brandId, location.id)).get()));
  return locations.map((location, index): MenuCardOverviewRow => {
    const data = cards[index].exists ? cards[index].data()! : null;
    const sections: Array<{ productIds?: unknown; comboIds?: unknown }> = Array.isArray(data?.sections) ? data.sections : [];
    const count = (ids: unknown) => Array.isArray(ids) ? ids.length : 0;
    return {
      brandId: location.brandId, brandName: brandNames.get(location.brandId)!, locationId: location.id, locationName: location.name,
      status: !data ? 'missing' : data.published === true ? 'published' : 'draft',
      dishes: sections.reduce((sum, section) => sum + count(section.productIds) + count(section.comboIds), 0),
      updatedAt: data?.updatedAt?.toDate?.().toISOString() ?? null,
    };
  }).sort((a, b) => a.brandName.localeCompare(b.brandName, 'da') || a.locationName.localeCompare(b.locationName, 'da'));
}

/** Reads one location's card with the products and categories it can be built from. */
export async function readMenuCardEditor(input: unknown): Promise<MenuCardEditor> {
  const { brandId, locationId } = parse(scopeSchema, input);
  await requireOrderflyAccess(brandId, [locationId], MENU_CARD_PERMISSIONS.view);
  const db = getAdminDb();
  const [brand, location, saved, products, combos, categories] = await Promise.all([
    db.collection('brands').doc(brandId).get(),
    activeLocation(db.collection('locations').doc(locationId).get(), brandId),
    db.doc(menuCardPath(brandId, locationId)).get(),
    db.collection('products').where('brandId', '==', brandId).get(),
    db.collection('comboMenus').where('brandId', '==', brandId).where('locationIds', 'array-contains', locationId).get(),
    db.collection('categories').where('locationIds', 'array-contains', locationId).get(),
  ]);
  const [canEdit, canCreateQr] = await Promise.all([MENU_CARD_PERMISSIONS.edit, MENU_CARD_PERMISSIONS.qrCreate].map(permission => allowed(brandId, locationId, permission)));
  let card: MenuCardEditor['card'] = null;
  if (saved.exists) {
    const data = saved.data()!, stored = parseStoredMenuCard(data);
    if (!stored.success || data.brandId !== brandId || data.locationId !== locationId) throw new MenuCardError('invalid_card', 'Det gemte menukort kan ikke læses. Kontakt en administrator.', 500);
    card = { ...stored.data, revision: Number(data.revision) || 0, updatedAt: data.updatedAt?.toDate?.().toISOString() ?? null };
  }
  const brandSlug = text(brand.data()?.slug), locationSlug = text(location.slug);
  const brandProducts = products.docs.map(doc => ({ ...doc.data(), id: doc.id } as Row));
  return {
    brandId, locationId, locationName: text(location.name) || locationId, card, canEdit, canCreateQr,
    publicUrl: brandSlug && locationSlug ? brandSubdomainUrl(brandSlug) + storefrontPath(brandSlug, true, MENU_CARD_ROUTE, locationSlug) : null,
    // The admin session cookie belongs to the admin host, so the preview opens the long path there, not the brand subdomain.
    previewPath: brandSlug && locationSlug ? `${storefrontPath(brandSlug, false, MENU_CARD_ROUTE, locationSlug)}?preview=1` : null,
    products: brandProducts
      .filter(product => !isSyntheticProduct(product) && soldAt(product, locationId)).sort((a, b) => sortOrder(a) - sortOrder(b))
      .map(product => ({
        id: product.id, name: text(product.productName), description: text(product.description), price: Number(product.price) || 0,
        menuCardPrice: menuCardPrice({ price: Number(product.price) || 0, priceMenuCard: product.priceMenuCard }),
        imageUrl: typeof product.imageUrl === 'string' && product.imageUrl ? storefrontMedia(product.imageUrl, 'products', product.id, ['imageUrl']) : null,
        categoryId: text(product.categoryId), visible: menuCardProductVisible(product as never, { brandId, locationId }),
      })),
    combos: combos.docs.map(doc => ({ ...doc.data(), id: doc.id } as Row)).sort((a, b) => text(a.comboName).localeCompare(text(b.comboName), 'da'))
      .map(combo => ({
        id: combo.id, name: text(combo.comboName), price: Number(combo.pickupPrice ?? combo.deliveryPrice) || 0,
        imageUrl: typeof combo.imageUrl === 'string' && combo.imageUrl ? storefrontMedia(combo.imageUrl, 'comboMenus', combo.id, ['imageUrl']) : null,
        visible: menuCardComboShown(combo as MenuCardCombo, { brandId, locationId }, brandProducts as never),
      })),
    categories: categories.docs.filter(doc => doc.data().isActive === true && (!doc.data().brandId || doc.data().brandId === brandId))
      .sort((a, b) => sortOrder(a.data()) - sortOrder(b.data())).map(doc => ({ id: doc.id, name: text(doc.data().categoryName) || doc.id })),
  };
}

/**
 * Saves the card if nobody else saved it since `revision` was read (0 = new card), then translates the texts
 * it shows that have no English yet. A failed translation does not undo the save: `translated` is false when
 * any text is still without English, and the public page retries.
 */
export async function saveMenuCard(input: unknown) {
  const { brandId, locationId, revision, card } = parse(saveSchema, input);
  await requireOrderflyAccess(brandId, [locationId], MENU_CARD_PERMISSIONS.edit);
  const { actorId } = await orderflySession(), db = getAdminDb(), ref = db.doc(menuCardPath(brandId, locationId));
  const { saved, products, combos } = await db.runTransaction(async tx => {
    const [stored, , snapshots, comboSnapshots] = await Promise.all([
      tx.get(ref),
      activeLocation(tx.get(db.collection('locations').doc(locationId)), brandId),
      Promise.all(menuCardProductIds(card).map(id => tx.get(db.collection('products').doc(id)))),
      Promise.all(menuCardComboIds(card).map(id => tx.get(db.collection('comboMenus').doc(id)))),
    ]);
    const current = stored.exists ? Number(stored.data()?.revision) || 0 : 0;
    if (current !== revision) throw new MenuCardError('conflict', 'Menukortet er ændret af en anden, siden du åbnede det. Genindlæs for at se den nyeste version.', 409);
    const products = locationProducts(snapshots, brandId, locationId) as unknown as MenuCardProduct[];
    const combos = locationCombos(comboSnapshots, brandId, locationId);
    tx.set(ref, { ...card, brandId, locationId, revision: current + 1, updatedAt: FieldValue.serverTimestamp(), updatedBy: actorId });
    return { saved: { ...card, revision: current + 1 }, products, combos };
  });
  let translated = true;
  try {
    // Menu components that are not on the card are read for their names only; other brands' products are ignored.
    const loaded = new Set(products.map(product => product.id));
    const componentIds = [...new Set(combos.flatMap(combo => (combo.productGroups ?? []).flatMap(group => group.productIds ?? [])))].filter(id => !loaded.has(id));
    const components = componentIds.length ? (await db.getAll(...componentIds.map(id => db.collection('products').doc(id))))
      .filter(doc => doc.exists && doc.data()?.brandId === brandId).map(doc => ({ ...doc.data(), id: doc.id }) as unknown as MenuCardProduct) : [];
    translated = (await translateMenuCard({ ...saved, brandId, locationId }, [...products, ...components], await getPublicAllergens(), { combos })).missing === 0;
  }
  catch (error) { translated = false; console.error('[menu-cards] Automatic translation failed', error); }
  return { ...saved, translated };
}
