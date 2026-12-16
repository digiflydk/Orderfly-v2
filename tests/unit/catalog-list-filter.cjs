const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadTs } = require('../helpers/load-ts.cjs');
const { EMPTY_CATALOG_FILTERS, filterCatalogRows, isCatalogFiltered, paginateRows, categoryBrandIds } = loadTs('src/components/superadmin/catalog-list/filter.ts');

const locations = [{ id: 'l1', brandId: 'b1' }, { id: 'l2', brandId: 'b2' }, { id: 'l3', brandId: 'b1' }];
const products = [
  { id: 'p1', productName: 'Margherita', brandId: 'b1', locationIds: ['l1'], categoryId: 'pizza', isActive: true },
  { id: 'p2', productName: 'Ølpølse', brandId: 'b2', locationIds: ['l2'], categoryId: 'grill', isActive: false },
  { id: 'p3', productName: 'Brand-wide salat', brandId: 'b1', locationIds: [], categoryId: 'salat', isActive: true },
  { id: 'p4', productName: 'Ingen status', brandId: 'b1', locationIds: ['l3'], categoryId: 'pizza' },
];
const facts = p => ({ name: p.productName, brandIds: [p.brandId], locationIds: p.locationIds, categoryId: p.categoryId, isActive: p.isActive });
const ids = filters => filterCatalogRows(products, { ...EMPTY_CATALOG_FILTERS, ...filters }, facts, locations).map(p => p.id);

test('catalog list filters combine search, brand, location, category and status', () => {
  assert.deepEqual(ids({}), ['p1', 'p2', 'p3', 'p4']);
  assert.deepEqual(ids({ query: '  ØLP ' }), ['p2'], 'search is trimmed and case-insensitive for Danish letters');
  assert.deepEqual(ids({ brand: 'b1' }), ['p1', 'p3', 'p4']);
  assert.deepEqual(ids({ location: 'l1' }), ['p1', 'p3'], 'a brand-wide row (no locations) matches every location of its brand');
  assert.deepEqual(ids({ location: 'l2' }), ['p2'], 'a brand-wide row never matches another brand\'s location');
  assert.deepEqual(ids({ category: 'pizza' }), ['p1', 'p4']);
  assert.deepEqual(ids({ status: 'active' }), ['p1', 'p3']);
  assert.deepEqual(ids({ status: 'inactive' }), ['p2', 'p4'], 'a missing status counts as inactive, as the list badge shows');
  assert.deepEqual(ids({ brand: 'b1', category: 'pizza', status: 'active' }), ['p1']);
  assert.deepEqual(ids({ brand: 'b2', query: 'margh' }), []);
});

test('a category spanning several brands matches every one of them', () => {
  const category = { brandId: 'b1', locationIds: ['l1', 'l2'] };
  assert.deepEqual(categoryBrandIds(category, locations), ['b1', 'b2']);
  assert.deepEqual(categoryBrandIds({ brandId: 'b9', locationIds: ['gone'] }, locations), ['b9'], 'falls back to the stored brand');
  assert.deepEqual(categoryBrandIds({ locationIds: [] }, locations), []);
  const rows = [{ name: 'Drikkevarer', brandIds: categoryBrandIds(category, locations), locationIds: category.locationIds }];
  for (const brand of ['b1', 'b2']) assert.equal(filterCatalogRows(rows, { ...EMPTY_CATALOG_FILTERS, brand }, r => r, locations).length, 1);
});

test('rows without brands or locations are only filtered by search and status', () => {
  const allergens = [{ name: 'Gluten', isActive: true }, { name: 'Selleri', isActive: false }];
  assert.deepEqual(filterCatalogRows(allergens, { ...EMPTY_CATALOG_FILTERS, query: 'sel' }, a => a).map(a => a.name), ['Selleri']);
  assert.deepEqual(filterCatalogRows(allergens, { ...EMPTY_CATALOG_FILTERS, status: 'active' }, a => a).map(a => a.name), ['Gluten']);
});

test('isCatalogFiltered ignores whitespace-only search', () => {
  assert.equal(isCatalogFiltered(EMPTY_CATALOG_FILTERS), false);
  assert.equal(isCatalogFiltered({ ...EMPTY_CATALOG_FILTERS, query: '   ' }), false);
  assert.equal(isCatalogFiltered({ ...EMPTY_CATALOG_FILTERS, query: 'a' }), true);
  assert.equal(isCatalogFiltered({ ...EMPTY_CATALOG_FILTERS, status: 'inactive' }), true);
});

test('pagination clamps the page and slices the rows', () => {
  const rows = Array.from({ length: 60 }, (_, i) => i);
  assert.deepEqual(paginateRows(rows, 1, 25), { rows: rows.slice(0, 25), page: 1, pages: 3 });
  assert.deepEqual(paginateRows(rows, 3, 25).rows, rows.slice(50));
  assert.equal(paginateRows(rows, 9, 50).page, 2, 'a page past the end shows the last page');
  assert.deepEqual(paginateRows(rows, 0, 100), { rows, page: 1, pages: 1 });
  assert.deepEqual(paginateRows([], 4, 25), { rows: [], page: 1, pages: 1 });
});
