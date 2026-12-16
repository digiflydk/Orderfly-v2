/** Filter state shared by the catalog lists (products, categories, allergens). */
export type CatalogFilters = { query: string; brand: string; location: string; category: string; status: 'all' | 'active' | 'inactive' };
export const EMPTY_CATALOG_FILTERS: CatalogFilters = { query: '', brand: 'all', location: 'all', category: 'all', status: 'all' };
export const PAGE_SIZES = [25, 50, 100] as const;

/** What a list row exposes to the filters. Empty `locationIds` with brands = available at every location of those brands. */
export type CatalogFilterFacts = { name: string; brandIds?: string[]; locationIds?: string[]; categoryId?: string; isActive?: boolean };

export const normalizeSearch = (value: string) => value.trim().toLocaleLowerCase('da-DK');
export const isCatalogFiltered = (filters: CatalogFilters) =>
  (Object.keys(EMPTY_CATALOG_FILTERS) as (keyof CatalogFilters)[]).some(key => filters[key].trim() !== EMPTY_CATALOG_FILTERS[key]);

export function filterCatalogRows<T>(rows: T[], filters: CatalogFilters, facts: (row: T) => CatalogFilterFacts, locations: { id: string; brandId: string }[] = []) {
  const search = normalizeSearch(filters.query);
  const locationBrand = locations.find(location => location.id === filters.location)?.brandId;
  return rows.filter(row => {
    const { name, brandIds = [], locationIds = [], categoryId, isActive } = facts(row);
    if (search && !normalizeSearch(name).includes(search)) return false;
    if (filters.brand !== 'all' && !brandIds.includes(filters.brand)) return false;
    if (filters.location !== 'all' && !locationIds.includes(filters.location)
      && !(locationIds.length === 0 && locationBrand !== undefined && brandIds.includes(locationBrand))) return false;
    if (filters.category !== 'all' && categoryId !== filters.category) return false;
    if (filters.status !== 'all' && (filters.status === 'active') !== !!isActive) return false;
    return true;
  });
}

/** Clamps `page` to the available pages and returns that page's rows. */
export function paginateRows<T>(rows: T[], page: number, pageSize: number) {
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(Math.max(1, page), pages);
  return { rows: rows.slice((current - 1) * pageSize, current * pageSize), page: current, pages };
}

/** Every brand a category is offered under: the brands of all its locations, else its stored brand. */
export function categoryBrandIds(category: { brandId?: string; locationIds?: string[] }, locations: { id: string; brandId: string }[]) {
  const ids = [...new Set((category.locationIds ?? []).flatMap(id => locations.find(location => location.id === id)?.brandId || []))];
  return ids.length ? ids : category.brandId ? [category.brandId] : [];
}
