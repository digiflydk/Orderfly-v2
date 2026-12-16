import "server-only";
import { unstable_cache } from 'next/cache';
import { storefrontMedia } from '@/lib/storefront-media';
import { categoryShownAt, inMenuCategory, menuCategoryIds, productAvailableAt } from '@/lib/catalog/read-model';
import { getAdminDb } from "@/lib/firebase-admin";
import type { MenuForRender } from "@/types/menu";
import type { Category, Product } from '@/types';

const VIRTUAL_MENU_CATEGORY_ID = "__virtual_menu__";

/** The location's menu: products of its shown categories only (see docs/catalog-read-model.md). */
export async function getMenuForRender({ brandId, locationId }: { brandId: string, locationId: string }): Promise<MenuForRender> {
  return cachedMenu(brandId, locationId);
}
const cachedMenu = unstable_cache(async (brandId: string, locationId: string): Promise<MenuForRender> => {
  const db = getAdminDb();
  const scope = { brandId, locationId };
  const [catsSnap, prodsSnap] = await Promise.all([
    db.collection("categories").where('locationIds', 'array-contains', locationId).where('isActive', '==', true).get(),
    db.collection("products").where('brandId', '==', brandId).where('isActive', '==', true).get(),
  ]);

  const rows = catsSnap.docs.map(d => ({ ...d.data(), id: d.id }) as Category);
  const shownIds = menuCategoryIds(rows, scope);
  const categories = rows.filter(c => categoryShownAt(c, scope)).map(c => storefrontMedia(c, 'categories', c.id));
  const products = prodsSnap.docs
    .map(d => ({ ...d.data(), id: d.id }) as Product)
    .filter(p => productAvailableAt(p, scope) && inMenuCategory(p, shownIds))
    .map(p => storefrontMedia(p, 'products', p.id));

  const sortByOrder = (a: { sortOrder?: number }, b: { sortOrder?: number }) =>
    (typeof a.sortOrder === "number" ? a.sortOrder : 999999) - (typeof b.sortOrder === "number" ? b.sortOrder : 999999);
  categories.sort(sortByOrder);
  products.sort(sortByOrder);

  // A location without shown categories lists every product under one virtual category.
  if (!shownIds) {
    const fallback = { id: VIRTUAL_MENU_CATEGORY_ID, categoryName: "Menu", isActive: true } as Category;
    return { categories: [fallback], productsByCategory: { [VIRTUAL_MENU_CATEGORY_ID]: products }, fallbackUsed: true };
  }
  const productsByCategory: Record<string, Product[]> = Object.fromEntries(categories.map(c => [c.id, []]));
  for (const p of products) productsByCategory[p.categoryId].push(p);
  return { categories, productsByCategory, fallbackUsed: false };
}, ['storefront-menu-v3'], { revalidate: 60, tags: ['storefront'] });
