import { isSyntheticProduct } from '@/lib/synthetic-product';
import { orderableOnline } from '@/lib/online-product';

/**
 * Catalog read model: the one set of rules for which catalog records a location shows and accepts.
 * Pure, so the menu, cart restore, checkout and tests share them. See docs/catalog-read-model.md.
 */
export type CatalogScope = { brandId: string; locationId: string };
type Located = { locationIds?: unknown };
type ListableProduct = { isActive?: unknown; isTestData?: boolean; productName?: string; description?: string };

/** Products only: an empty or missing location list means every location of the product's brand. */
export function soldAtLocation(record: Located, locationId: string): boolean {
  return !Array.isArray(record.locationIds) || record.locationIds.length === 0 || record.locationIds.includes(locationId);
}

/** Categories, combo menus, discounts and option groups: only the locations they name (empty = none). */
export function assignedToLocation(record: Located, locationId: string): boolean {
  return Array.isArray(record.locationIds) && record.locationIds.includes(locationId);
}

/** An option group applies to a product at a location when the product has it and the group is assigned to the location. */
export function optionGroupInScope(group: Located & { id: string }, product: { toppingGroupIds?: string[] | null }, locationId: string): boolean {
  return !!product.toppingGroupIds?.includes(group.id) && assignedToLocation(group, locationId);
}

/** A location takes orders and shows its menu only while it is active. */
export function locationOpen(location: { isActive?: unknown } | null | undefined): boolean {
  return location?.isActive === true;
}

/** Active and not a QA/test fixture. */
export function isListableProduct(product: ListableProduct): boolean {
  return product.isActive === true && !isSyntheticProduct(product);
}

/** A listable product of this brand that is sold at this location. */
export function productAvailableAt(product: ListableProduct & Located & { brandId?: unknown }, scope: CatalogScope): boolean {
  return product.brandId === scope.brandId && isListableProduct(product) && soldAtLocation(product, scope.locationId);
}

/** An active category assigned to this location (a category without brandId is legacy and shared). */
export function categoryShownAt(category: Located & { isActive?: unknown; brandId?: unknown }, scope: CatalogScope): boolean {
  return category.isActive === true && assignedToLocation(category, scope.locationId) && (!category.brandId || category.brandId === scope.brandId);
}

/**
 * IDs of the categories the menu shows at this location, or null when it shows none: the menu then
 * lists every product under one virtual "Menu" category, so no category restricts ordering.
 */
export function menuCategoryIds(categories: Array<Parameters<typeof categoryShownAt>[0] & { id: string }>, scope: CatalogScope): Set<string> | null {
  const ids = new Set(categories.filter(category => categoryShownAt(category, scope)).map(category => category.id));
  return ids.size ? ids : null;
}

/** A standalone product is shown, and can be ordered, only inside a category the menu shows. */
export function inMenuCategory(product: { categoryId?: unknown }, shownCategoryIds: Set<string> | null): boolean {
  return shownCategoryIds === null || (typeof product.categoryId === 'string' && shownCategoryIds.has(product.categoryId));
}

/**
 * Whether the location's menu carries the product. Only products sold on their own online need a
 * shown category; combo components and restaurant-only dishes are carried for combos and the QR
 * menu card whatever their category, and the webshop never lists them on their own.
 */
export function carriedByMenu(product: { categoryId?: unknown; comboOnly?: boolean | null; dineInOnly?: boolean | null }, shownCategoryIds: Set<string> | null): boolean {
  return !orderableOnline(product) || inMenuCategory(product, shownCategoryIds);
}
