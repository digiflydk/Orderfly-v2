const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const { execFileSync } = require('node:child_process');
const { chromium } = require('@playwright/test');
const webpackModule = require('next/dist/compiled/webpack/webpack'); webpackModule.init();
const root = process.cwd(); let dir, server, browser, origin;
const brands = [{ id: 'b1', name: 'Brand A' }, { id: 'b2', name: 'Brand B' }];
const locations = [{ id: 'l1', brandId: 'b1', name: 'Lokation A' }, { id: 'l2', brandId: 'b2', name: 'Lokation B' }];
// 30 categories: c00-c29; c00 spans both brands, the rest alternate brand A/B.
const categories = Array.from({ length: 30 }, (_, i) => {
  const locationIds = i === 0 ? ['l1', 'l2'] : [i % 2 ? 'l1' : 'l2'];
  return { id: `c${i}`, categoryName: `Kategori ${String(i).padStart(2, '0')}`, brandId: 'b1', locationIds, isActive: i !== 3, sortOrder: i * 10,
    brandIds: i === 0 ? ['b1', 'b2'] : [i % 2 ? 'b1' : 'b2'], brandName: '', locationNames: '' };
});
const products = [
  { id: 'p1', productName: 'Margherita', brandId: 'b1', locationIds: ['l1'], categoryId: 'c1', isActive: true, price: 89, sortOrder: 0, brandName: 'Brand A', categoryName: 'Kategori 01' },
  { id: 'p2', productName: 'Pølse', brandId: 'b2', locationIds: [], categoryId: 'c2', isActive: false, sortOrder: 1, brandName: 'Brand B', categoryName: 'Kategori 02' },
];
function file(name, source) { const target = path.join(dir, name + '.js'); fs.writeFileSync(target, source); return target; }

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'catalog-list-browser-'));
  const entry = file('entry', `import React from 'react';import{createRoot}from'react-dom/client';
 import{CategoriesClientPage}from ${JSON.stringify(path.join(root, 'src/app/superadmin/categories/client-page.tsx'))};
 import{Toaster}from ${JSON.stringify(path.join(root, 'src/components/ui/toaster.tsx'))};
 import{ProductsClientPage}from ${JSON.stringify(path.join(root, 'src/app/superadmin/products/client-page.tsx'))};
 fetch('/data').then(r=>r.json()).then(d=>createRoot(document.getElementById('root')).render(<><Toaster/>{location.pathname.includes('/products')
  ?<ProductsClientPage initialProducts={d.products} brands={d.brands} locations={d.locations} categories={d.categories.map(c=>({id:c.id,name:c.categoryName,brandIds:c.brandIds}))}/>
  :<CategoriesClientPage initialCategories={d.categories} brands={d.brands} locations={d.locations}/>}</>));`);
  const loader = file('loader', `const ts=require(${JSON.stringify(require.resolve('typescript'))});module.exports=source=>ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;`);
  const record = `const calls=window.__calls=window.__calls||[];const reply=name=>async(...args)=>{calls.push([name,...args]);return window.__replies?.[name]||{error:false,message:name+' ok'};};`;
  const categoryActions = file('category-actions', `${record}export const deleteCategory=reply('deleteCategory');export const updateCategorySortOrder=reply('updateCategorySortOrder');`);
  const productActions = file('product-actions', `${record}export const deleteProduct=reply('deleteProduct');export const updateProductSortOrder=reply('updateProductSortOrder');`);
  const aliases = {
    '@/components/superadmin/product-duplication-dialog': file('duplication', `export const ProductDuplicationDialog=()=>null;`),
    'next/navigation': file('navigation', `const router={push:()=>{},refresh:()=>{window.__refreshed=(window.__refreshed||0)+1;}};export const useRouter=()=>router;`),
    'next/link': file('link', `import React from'react';export const useLinkStatus=()=>({pending:false});export default React.forwardRef(function Link({prefetch,...props},ref){return <a ref={ref} {...props}/>;});`),
    'next/image': file('image', `import React from'react';export default function Image({src,alt,width,height,...props}){return <img src={src} alt={alt} width={width} height={height} {...props}/>;}`),
    'react$': require.resolve('next/dist/compiled/react'), 'react/jsx-runtime$': require.resolve('next/dist/compiled/react/jsx-runtime'),
    'react-dom$': require.resolve('next/dist/compiled/react-dom'), 'react-dom/client$': require.resolve('next/dist/compiled/react-dom/client'), '@': path.join(root, 'src'),
  };
  const replacements = { [path.join(root, 'src/app/superadmin/categories')]: categoryActions, [path.join(root, 'src/app/superadmin/products')]: productActions };
  await new Promise((resolve, reject) => webpackModule.webpack({ mode: 'development', devtool: false, entry, output: { path: dir, filename: 'bundle.js' },
    plugins: [new webpackModule.webpack.NormalModuleReplacementPlugin(/^\.\/actions$/, resource => { if (replacements[resource.context]) resource.request = replacements[resource.context]; })],
    resolve: { alias: aliases, extensions: ['.tsx', '.ts', '.js'], modules: [path.join(root, 'node_modules'), 'node_modules'] },
    module: { rules: [{ test: /\.tsx?$/, exclude: /node_modules/, use: [loader] }, { test: /catalog-list-browser-.*\.js$/, use: [loader] }] } })
    .run((error, stats) => error ? reject(error) : stats.hasErrors() ? reject(new Error(stats.toString('errors-only'))) : resolve()));
  execFileSync(path.join(root, 'node_modules/.bin/tailwindcss'), ['-c', path.join(root, 'tailwind.config.ts'), '-i', path.join(root, 'src/app/globals.css'), '-o', path.join(dir, 'styles.css'), '--minify'], { cwd: root, stdio: 'pipe' });
  const styles = fs.readFileSync(path.join(dir, 'styles.css'), 'utf8');
  server = http.createServer((req, res) => {
    if (req.url === '/styles.css') { res.setHeader('content-type', 'text/css'); return res.end(styles); }
    if (req.url === '/bundle.js') { res.setHeader('content-type', 'application/javascript'); return res.end(fs.readFileSync(path.join(dir, 'bundle.js'))); }
    if (req.url === '/data') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ brands, locations, categories, products })); }
    res.setHeader('content-type', 'text/html'); res.end('<!doctype html><html lang="da"><head><meta charset="utf-8"><link rel="stylesheet" href="/styles.css"></head><body><main class="p-4"><div id="root"></div></main><script src="/bundle.js"></script></body></html>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); origin = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({ headless: true, executablePath: process.env.CART_CHROMIUM_PATH, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
});
after(async () => { await browser?.close(); if (server) await new Promise(resolve => server.close(resolve)); if (dir) fs.rmSync(dir, { recursive: true, force: true }); });

async function pageFor(t, url) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } }); t.after(() => context.close());
  const page = await context.newPage(); page.setDefaultTimeout(6000);
  const errors = []; page.on('pageerror', e => errors.push(e.message)); t.after(() => assert.deepEqual(errors, []));
  await page.goto(origin + url); await page.getByRole('heading', { level: 1 }).waitFor(); return page;
}
const calls = page => page.evaluate(() => window.__calls || []);
async function drag(page, from, to) {
  const a = await page.getByRole('button', { name: from, exact: true }).boundingBox();
  const b = await page.getByRole('button', { name: to, exact: true }).boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + 5, { steps: 10 }); await page.mouse.up();
}
const rowNames = page => page.locator('tbody tr td:nth-child(3)').allTextContents();

test('category delete confirms the chosen row and shows a refusal', async t => {
  const page = await pageFor(t, '/superadmin/categories');
  await page.evaluate(() => { window.__replies = { deleteCategory: { error: true, message: 'Kategorien bruges af 2 produkter.' } }; });
  await page.getByRole('row', { name: /Kategori 02/ }).getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('alertdialog', { name: 'Slet Kategori 02?' }).waitFor();
  await page.getByRole('button', { name: 'Slet', exact: true }).click();
  await page.getByText('Kategorien bruges af 2 produkter.').first().waitFor();
  assert.deepEqual(await calls(page), [['deleteCategory', 'c2']]);
  await page.getByRole('alertdialog').waitFor({ state: 'detached' });
  // Cancel never deletes, and the page stays usable after the dialog closes.
  await page.getByRole('row', { name: /Kategori 04/ }).getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Annuller' }).click();
  assert.equal((await calls(page)).length, 1);
  await page.getByLabel('Søg', { exact: true }).fill('Kategori 04');
  assert.deepEqual(await rowNames(page), ['Kategori 04']);
});

test('category filters, multi-brand matching and pagination', async t => {
  const page = await pageFor(t, '/superadmin/categories');
  assert.equal(await page.locator('tbody tr').count(), 25);
  await page.getByText('Side 1 af 2', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Næste' }).click();
  assert.deepEqual(await rowNames(page), ['Kategori 25', 'Kategori 26', 'Kategori 27', 'Kategori 28', 'Kategori 29']);
  await page.getByLabel('Brand', { exact: true }).selectOption('b2');
  await page.getByText('Side 1 af 1', { exact: true }).waitFor();
  assert.equal((await rowNames(page))[0], 'Kategori 00', 'a category spanning both brands is found under its second brand');
  await page.getByText('15 kategorier', { exact: true }).waitFor();
  assert.deepEqual(await page.getByLabel('Lokation', { exact: true }).locator('option').allTextContents(), ['Alle lokationer', 'Lokation B']);
  await page.getByRole('button', { name: 'Nulstil filtre' }).click();
  await page.getByLabel('Status', { exact: true }).selectOption('inactive');
  assert.deepEqual(await rowNames(page), ['Kategori 03']);
  await page.getByLabel('Rækker pr. side').selectOption('50');
  await page.getByRole('button', { name: 'Nulstil filtre' }).click();
  assert.equal(await page.locator('tbody tr').count(), 30);
});

test('category drag reorders only the visible rows and saves the changed ones', async t => {
  const page = await pageFor(t, '/superadmin/categories');
  await page.getByLabel('Brand', { exact: true }).selectOption('b1');
  assert.deepEqual((await rowNames(page)).slice(0, 3), ['Kategori 00', 'Kategori 01', 'Kategori 03']);
  await drag(page, 'Flyt Kategori 00', 'Flyt Kategori 01');
  await page.waitForFunction(() => (window.__calls || []).length === 1);
  assert.deepEqual(await calls(page), [['updateCategorySortOrder', [{ id: 'c1', sortOrder: 0 }, { id: 'c0', sortOrder: 10 }]]]);
  assert.deepEqual((await rowNames(page)).slice(0, 2), ['Kategori 01', 'Kategori 00']);
  // A failed save restores the previous order.
  await page.evaluate(() => { window.__replies = { updateCategorySortOrder: { error: true, message: 'Ikke gemt' } }; });
  await drag(page, 'Flyt Kategori 01', 'Flyt Kategori 00');
  await page.getByText('Ikke gemt').first().waitFor();
  assert.deepEqual((await rowNames(page)).slice(0, 2), ['Kategori 01', 'Kategori 00']);
  // Dragging is off while a search is active.
  await page.getByLabel('Søg', { exact: true }).fill('Kategori');
  assert.equal(await page.getByRole('button', { name: 'Flyt Kategori 01', exact: true }).isDisabled(), true);
});

test('product list filters by location, category and status and deletes through one dialog', async t => {
  const page = await pageFor(t, '/superadmin/products');
  assert.equal(await page.getByLabel('Intet billede').count(), 2, 'no external placeholder image');
  assert.equal(await page.locator('img[src*="placehold"]').count(), 0);
  await page.getByText('Pris mangler', { exact: true }).waitFor();
  await page.getByLabel('Lokation', { exact: true }).selectOption('l2');
  assert.deepEqual(await page.locator('tbody tr td:nth-child(4)').allTextContents(), ['Pølse'], 'a brand-wide product matches its brand\'s locations');
  await page.getByRole('button', { name: 'Nulstil filtre' }).click();
  await page.getByLabel('Brand', { exact: true }).selectOption('b1');
  assert.deepEqual(await page.getByLabel('Kategori', { exact: true }).locator('option').count(), 17, 'all + 15 brand-A categories + the shared one');
  await page.getByLabel('Kategori', { exact: true }).selectOption('c1');
  await page.getByLabel('Status', { exact: true }).selectOption('active');
  assert.deepEqual(await page.locator('tbody tr td:nth-child(4)').allTextContents(), ['Margherita']);
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('alertdialog', { name: 'Slet Margherita?' }).waitFor();
  await page.getByRole('button', { name: 'Slet', exact: true }).click();
  await page.waitForFunction(() => window.__refreshed === 1);
  assert.deepEqual(await calls(page), [['deleteProduct', 'p1']]);
});
