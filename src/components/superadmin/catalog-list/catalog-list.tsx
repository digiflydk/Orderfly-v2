'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  EMPTY_CATALOG_FILTERS, PAGE_SIZES, filterCatalogRows, isCatalogFiltered, paginateRows,
  type CatalogFilterFacts, type CatalogFilters,
} from './filter';

type Option = { id: string; name: string };
type BrandLocation = { id: string; name: string; brandId: string };
const selectClass = 'h-10 w-full rounded-md border bg-background px-3 text-sm';
const byName = (a: Option, b: Option) => a.name.localeCompare(b.name, 'da');

/** Filter and page state for one catalog list; the page resets whenever the filters or page size change. */
export function useCatalogList<T>(rows: T[], facts: (row: T) => CatalogFilterFacts, locations: BrandLocation[] = []) {
  const [filters, setFilters] = useState<CatalogFilters>(EMPTY_CATALOG_FILTERS);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(PAGE_SIZES[0]);
  useEffect(() => setPage(1), [filters, pageSize]);
  const filtered = filterCatalogRows(rows, filters, facts, locations);
  const paged = paginateRows(filtered, page, pageSize);
  return { filters, setFilters, filtered, pageRows: paged.rows, page: paged.page, pages: paged.pages, setPage, pageSize, setPageSize };
}

/** Search plus the optional brand, location, category and status filters of a catalog list. */
export function CatalogListToolbar({ filters, onChange, count, noun, searchPlaceholder, brands, locations, categories, status = true }: {
  filters: CatalogFilters;
  onChange: (filters: CatalogFilters) => void;
  count: number;
  noun: string;
  searchPlaceholder: string;
  brands?: Option[];
  locations?: BrandLocation[];
  /** Category options; `brandIds` narrows them to the selected brand. */
  categories?: (Option & { brandIds?: string[] })[];
  status?: boolean;
}) {
  const set = (patch: Partial<CatalogFilters>) => onChange({ ...filters, ...patch });
  const inBrand = (brandIds?: string[]) => filters.brand === 'all' || !brandIds || brandIds.includes(filters.brand);
  return <div className="space-y-3">
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <label className="space-y-1 text-sm">Søg<Input value={filters.query} onChange={e => set({ query: e.target.value })} placeholder={searchPlaceholder} /></label>
      {brands && <label className="space-y-1 text-sm">Brand<select aria-label="Brand" className={selectClass} value={filters.brand} onChange={e => set({ brand: e.target.value, location: 'all', category: 'all' })}><option value="all">Alle brands</option>{[...brands].sort(byName).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}
      {locations && <label className="space-y-1 text-sm">Lokation<select aria-label="Lokation" className={selectClass} value={filters.location} onChange={e => set({ location: e.target.value })}><option value="all">Alle lokationer</option>{locations.filter(l => inBrand([l.brandId])).sort(byName).map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>}
      {categories && <label className="space-y-1 text-sm">Kategori<select aria-label="Kategori" className={selectClass} value={filters.category} onChange={e => set({ category: e.target.value })}><option value="all">Alle kategorier</option>{categories.filter(c => inBrand(c.brandIds)).sort(byName).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>}
      {status && <label className="space-y-1 text-sm">Status<select aria-label="Status" className={selectClass} value={filters.status} onChange={e => set({ status: e.target.value as CatalogFilters['status'] })}><option value="all">Alle</option><option value="active">Aktive</option><option value="inactive">Inaktive</option></select></label>}
    </div>
    <div className="flex items-center justify-between gap-3 text-sm">
      <p aria-live="polite">{count} {noun}</p>
      {isCatalogFiltered(filters) && <Button variant="ghost" onClick={() => onChange(EMPTY_CATALOG_FILTERS)}>Nulstil filtre</Button>}
    </div>
  </div>;
}

/** Rows-per-page selector and previous/next navigation. */
export function CatalogPagination({ page, pages, pageSize, onPage, onPageSize }: {
  page: number; pages: number; pageSize: number; onPage: (page: number) => void; onPageSize: (size: number) => void;
}) {
  return <nav aria-label="Sideinddeling" className="flex flex-wrap items-center justify-between gap-3 text-sm">
    <label>Rækker pr. side <select aria-label="Rækker pr. side" className="ml-2 rounded border p-2" value={pageSize} onChange={e => onPageSize(Number(e.target.value))}>{PAGE_SIZES.map(n => <option key={n} value={n}>{n}</option>)}</select></label>
    <div className="flex items-center gap-3">
      <Button variant="outline" size="sm" disabled={page === 1} onClick={() => onPage(page - 1)}>Forrige</Button>
      <span>Side {page} af {pages}</span>
      <Button variant="outline" size="sm" disabled={page === pages} onClick={() => onPage(page + 1)}>Næste</Button>
    </div>
  </nav>;
}
