// Independent acceptance harness: actual terminal React/CSS, synthetic HTTP only.
// No authentication, production data writes, customer messages or physical printing.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), http = require('node:http');
const { execFileSync } = require('node:child_process');
const { chromium, expect } = require('@playwright/test');
const webpackModule = require('next/dist/compiled/webpack/webpack'); webpackModule.init();
const root = process.cwd();
let dir, server, browser, origin;
const now = '2026-10-25T12:00:00.000Z';
const locations = [
  { brandId: 'brand-a', brandName: 'Nord Pizza', locationId: 'loc-a', locationName: 'Amager' },
  { brandId: 'brand-b', brandName: 'Syd Pizza', locationId: 'loc-b', locationName: 'Valby' },
];
function order(id, extra = {}) {
  return { id, brandId: 'brand-a', locationId: 'loc-a', brandName: 'Nord Pizza', locationName: 'Amager',
    customerName: 'Syntetisk kunde', customerContact: 'fixture@example.test', customerPhone: '00000000',
    deliveryAddress: '', notes: 'Ingen løg', createdAt: '2026-10-25T11:45:00.000Z',
    fulfillmentAt: '2026-10-25T12:15:00.000Z', deliveryTime: '13:15', deliveryType: 'Pickup',
    status: 'Received', paymentStatus: 'Paid', paymentMethod: 'Stripe', totalAmount: 129,
    refundedAmountOre: 0, items: [{ name: 'Pizza Italiana', quantity: 2, unitPrice: 64.5, totalPrice: 129, modifiers: ['Ekstra svampe', 'Uden løg'] }], ...extra };
}
before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'order-terminal-browser-'));
  const entry = path.join(dir, 'entry.js'), loader = path.join(dir, 'loader.js'), navigation = path.join(dir, 'navigation.js'), actions = path.join(dir, 'actions.js');
  fs.writeFileSync(entry, `import React from 'react';import{createRoot}from'react-dom/client';import{TerminalClient}from ${JSON.stringify(path.join(root, 'src/app/merchant/orders/terminal-client.tsx'))};createRoot(document.getElementById('root')).render(React.createElement(TerminalClient, window.__kdsProps || {}));`);
  fs.writeFileSync(loader, `const ts=require(${JSON.stringify(require.resolve('typescript'))});module.exports=source=>ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;`);
  fs.writeFileSync(navigation, `export const useRouter=()=>({refresh(){window.dispatchEvent(new Event('focus'));},push(url){window.__navigation=url;}});export const usePathname=()=>'/merchant/orders';export const useSearchParams=()=>new URLSearchParams();`);
  fs.writeFileSync(actions, `export async function registerPickupPayment(id,method){return window.__registerPayment(id,method);}export async function cancelPickupOrder(){throw Error('Cancellation outside fixture scope');}export async function updateOrderStatus(){throw Error('Legacy status action must not be used by terminal');}`);
  await new Promise((resolve, reject) => webpackModule.webpack({ mode: 'development', devtool: false, entry, output: { path: dir, filename: 'bundle.js' },
    resolve: { alias: { 'next/navigation': navigation, [path.join(root, 'src/app/merchant/orders/actions.ts')]: actions, '@/app/merchant/orders/actions': actions, '@/app/superadmin/sales/orders/actions': actions, '@': path.join(root, 'src') }, extensions: ['.tsx', '.ts', '.js'], modules: [path.join(root, 'node_modules'), 'node_modules'] },
    module: { rules: [{ test: /\.tsx?$/, exclude: /node_modules/, use: [loader] }] },
  }).run((error, stats) => error ? reject(error) : stats.hasErrors() ? reject(Error(stats.toString({ all: false, errors: true }))) : resolve()));
  execFileSync(path.join(root, 'node_modules/.bin/tailwindcss'), ['-c', path.join(root, 'tailwind.config.ts'), '-i', path.join(root, 'src/app/globals.css'), '-o', path.join(dir, 'styles.css'), '--minify'], { cwd: root, stdio: 'pipe' });
  const styles = fs.readFileSync(path.join(dir, 'styles.css'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'src/styles/admin-ui.css'), 'utf8');
  server = http.createServer((req, res) => {
    if (req.url === '/bundle.js') { res.setHeader('content-type', 'application/javascript'); return res.end(fs.readFileSync(path.join(dir, 'bundle.js'))); }
    if (req.url === '/styles.css') { res.setHeader('content-type', 'text/css'); return res.end(styles); }
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end('<!doctype html><html lang="da"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"></head><body class="admin-shell"><main class="p-4"><div id="root"></div></main><script src="/bundle.js"></script></body></html>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); origin = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({ headless: true, executablePath: process.env.CART_CHROMIUM_PATH, args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=document-user-activation-required'] });
});
after(async () => { await browser?.close(); if (server) await new Promise(resolve => server.close(resolve)); if (dir) fs.rmSync(dir, { recursive: true, force: true }); });
async function fixture(t, width = 1024, height = 768, extra = {}) {
  const context = await browser.newContext({ viewport: { width, height } }); t.after(async () => { for (const openPage of context.pages()) await openPage.unrouteAll({behavior:'wait'}); await context.close(); });
  const page = await context.newPage(), calls = [], errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(({suspended}) => {
    window.__audioContexts = []; window.__audioGains = []; window.__audioStarts = 0; window.__audioNotes = []; window.__audioStops = [];
    window.AudioContext = class {
      constructor() { window.__audioContexts.push(this); }
      state = suspended ? 'suspended' : 'running'; currentTime = 0; destination = {};
      async resume() { if (this.stuck || window.__audioStuck) return new Promise(() => {}); this.state = 'running'; } async close() {}
      createOscillator() { return { frequency: { setValueAtTime(value, at) { window.__audioNotes.push({value, at}); } }, connect() {}, start() { window.__audioStarts++; }, stop(at) { window.__audioStops.push(at); }, disconnect() {} }; }
      createGain() { return { connect() {}, disconnect() {}, gain: { setValueAtTime() {}, exponentialRampToValueAtTime(value) { window.__audioGains.push(value); } } }; }
    };
  }, {suspended: !!extra.suspendedAudio});
  if (extra.mediaAudio) await page.addInitScript(() => {
    Object.defineProperty(navigator, 'platform', {get: () => 'MacIntel'});
    Object.defineProperty(navigator, 'maxTouchPoints', {get: () => 5});
    const NativeAudio = window.Audio;
    window.__mediaPlayers = []; window.__mediaPlays = 0;
    window.Audio = function(...args) {
      const player = new NativeAudio(...args), play = player.play.bind(player);
      window.__mediaPlayers.push(player);
      player.play = () => {
        window.__mediaPlays++;
        if (window.__blockMedia) return Promise.reject(new DOMException('Test rejection', 'NotAllowedError'));
        return play(); // Real media decoding/playback, not a successful mock.
      };
      return player;
    };
  });
  await page.addInitScript(() => {
    const original = window.fetch;
    window.__pushConnections = 0; window.__pushSend = () => {};
    window.fetch = (url, options) => {
      if (!String(url).includes('/orders/events?')) return original(url, options);
      window.__pushConnections++;
      const encoder = new TextEncoder();
      let timer;
      const stream = new ReadableStream({ start(controller) {
        window.__pushSend = event => controller.enqueue(encoder.encode(`event: ${event}\ndata: {}\n\n`));
        window.__pushSend('ready');
        timer = setInterval(() => window.__pushSend('heartbeat'), 15000);
        options.signal.addEventListener('abort', () => { clearInterval(timer); controller.close(); });
      }, cancel() { clearInterval(timer); } });
      return Promise.resolve(new Response(stream, { headers: {'content-type':'text/event-stream'} }));
    };
  });
  if (!extra.defaultManual) await page.addInitScript(value => localStorage.setItem('orderfly.kds.automatic',value), extra.manual ? 'false' : 'true');
  const state = { kitchenSettings:{preorderMinutes:30,warningMinutes:5,overdueMinutes:5,sleepWhenClosed:true}, kitchenSettingsRevision:0, orders: [order('ORD-NEW'), order('ORD-COOK', { status: 'In Progress' }), order('ORD-READY', { status: 'Ready' }), order('ORD-UNPAID', { status: 'Ready', paymentStatus: 'Pending', paymentMethod: 'PayAtPickup' }), order('ORD-HISTORY', { status: 'Completed' }), order('ORD-FUTURE', { fulfillmentAt: '2026-10-26T12:15:00.000Z' })], readStatus: 200, statusError: null, canEdit: true, emptyPage: false,
    soldOut: { products: [{id:'p1',name:'Margherita',categoryName:'Pizza'},{id:'p2',name:'Pepperoni',categoryName:'Pizza'},{id:'d1',name:'Cola',categoryName:'Drikke'}], items: {}, revision: 0 }, ...extra };
  await page.exposeFunction('__registerPayment', async (id, method) => { calls.push({ kind: 'payment', id, method }); state.orders.find(o => o.id === id).paymentStatus = 'Paid'; return { success: true, message: 'Betalingen er registreret.' }; });
  if (extra.kitchenMode) await page.addInitScript(() => { window.__kitchenMode = true; });
  if (extra.kds) await page.addInitScript(({kitchenMode}) => { window.__kdsProps = { kitchenMode, initialLocations:[{brandId:'brand-a',locationId:'loc-a',brandName:'Esmeralda',locationName:'Amager'}], apiBase:'/api/kds/orders', actionApiBase:'/api/merchant/orders' }; }, {kitchenMode: !!extra.kitchenMode});
  await page.route(/\/api\/(merchant|kds)\/orders/,  async route => {
    const req = route.request(), url = new URL(req.url());
    if (/^\/api\/(kds|merchant)\/orders\/sold-out$/.test(url.pathname)) {
      const soldOut=state.soldOut;
      if (req.method()==='GET') {calls.push({kind:'sold-out-read',path:url.pathname,query:Object.fromEntries(url.searchParams)});return route.fulfill({json:{success:true,...soldOut}});}
      const body=req.postDataJSON();calls.push({kind:'sold-out',path:url.pathname,body});
      // Another device marks Cola first: the stale revision is rejected and the page must reload.
      if (state.soldOutConflict) {state.soldOutConflict=false;soldOut.items.d1={until:Date.parse('2026-10-26T09:00:00.000Z'),markedAt:0,markedBy:'other'};soldOut.revision++;return route.fulfill({status:409,json:{success:false,error:'sold_out_conflict',message:'Listen er lige blevet ændret. Den er opdateret, prøv igen.'}});}
      assert.equal(body.expectedRevision,soldOut.revision);
      if (body.soldOut) soldOut.items[body.productId]={until:Date.parse('2026-10-26T09:00:00.000Z'),markedAt:0,markedBy:'kds'}; else delete soldOut.items[body.productId];
      soldOut.revision++;return route.fulfill({json:{success:true,items:soldOut.items,revision:soldOut.revision}});
    }
    if (url.pathname === '/api/kds/orders/settings') {const body=req.postDataJSON();calls.push({kind:'settings',body});assert.equal(body.expectedRevision,state.kitchenSettingsRevision);state.kitchenSettings=body.settings;state.kitchenSettingsRevision++;return route.fulfill({json:{success:true,revision:state.kitchenSettingsRevision}});}
    if (url.pathname === '/api/merchant/orders/ready-time') {
      const command = req.postDataJSON(); calls.push({kind:'ready-time',command});
      const row = state.orders.find(o => o.id === command.orderId);
      if (state.timeError) return route.fulfill({status:409,json:{success:false,message:'Ordren eller tiden er ændret. Opdater og prøv igen.'}});
      assert.equal(command.expectedReadyAt,row.kitchenReadyAt ?? null);row.kitchenReadyAt=command.readyAt;
      return route.fulfill({json:{success:true,readyAt:command.readyAt}});
    }
    if (url.pathname === '/api/merchant/orders/status') {
      const command = req.postDataJSON(); calls.push({ kind: 'status', command });
      if (state.statusError) return route.fulfill({ status: state.statusError.status, json: { success: false, error: state.statusError.error, message: state.statusError.message } });
      const row = state.orders.find(o => o.id === command.orderId);
      assert.ok(row, 'fixture only accepts known order');
      assert.equal(command.brandId, row.brandId); assert.equal(command.locationId, row.locationId); assert.equal(command.expectedStatus, row.status);
      row.status = command.status; return route.fulfill({ json: { success: true, changed: true, orderId: row.id, status: row.status } });
    }
    if (url.pathname === '/api/merchant/orders/reprint') {
      calls.push({kind:'print',method:req.method(),query:Object.fromEntries(url.searchParams),body:req.postDataJSON()});
      if (req.method()==='POST') {
        const command=req.postDataJSON();state.printCommand=command;
        if(state.printUnavailable)return route.fulfill({status:503,json:{error:'unavailable'}});
        return route.fulfill({json:{...command,jobId:command.requestId,state:'queued',createdAt:Date.now(),expiresAt:Date.now()+600000}});
      }
      if(url.searchParams.has('requestId'))return route.fulfill({json:{...state.printCommand,jobId:state.printCommand.requestId,state:'confirmed',createdAt:Date.now(),expiresAt:Date.now()+600000}});
      return route.fulfill({json:{items:state.printPrinters ?? [{configuration:{id:'kitchen',name:'Kitchen',brandId:'brand-a',locationId:'loc-a',state:'active',manufacturer:'star',transport:'cloudprnt-http'},revision:1,connection:{connected:true,endpoint:'live'}}],nextCursor:null}});
    }
    if (url.pathname !== '/api/merchant/orders' && url.pathname !== '/api/kds/orders') throw Error('Unexpected fixture endpoint ' + url.pathname);
    if (state.readDelay) await new Promise(resolve=>setTimeout(resolve,state.readDelay));
    calls.push({ kind: 'read', path:url.pathname, query: Object.fromEntries(url.searchParams) });
    if (state.historyReadStatus && url.searchParams.get('view') === 'history') return route.fulfill({status:state.historyReadStatus,json:{error:'terminal_unavailable'}});
    if (state.boardReadStatus && url.searchParams.get('view') === 'board') return route.fulfill({status:state.boardReadStatus,json:{error:'forbidden'}});
    if (state.failHistoryOnce && url.searchParams.get('view') === 'history') {state.failHistoryOnce=false;return route.fulfill({status:503,json:{error:'terminal_unavailable'}});}
    if (state.failOnce) {state.failOnce=false;return route.fulfill({status:503,json:{error:'terminal_unavailable'}});}
    if (state.readStatus !== 200) return route.fulfill({ status: state.readStatus, json: { error: state.readStatus === 401 ? 'unauthorized' : 'terminal_unavailable', message: 'Ordrene kunne ikke hentes.' } });
    if (state.initialRevoked && url.searchParams.get('brandId') === 'brand-a') return route.fulfill({status:403,json:{error:'forbidden'}});
    const locationId = url.searchParams.get('locationId') || (state.initialRevoked ? 'loc-b' : 'loc-a'), scope = locations.find(l => l.locationId === locationId), view = url.searchParams.get('view') || 'board';
    let rows = state.orders.filter(o => o.locationId === locationId);
    const serviceDate=url.searchParams.get('serviceDate');if(serviceDate) rows=rows.filter(o=>(o.fulfillmentAt || o.createdAt).slice(0,10)===serviceDate || url.searchParams.has('includePreorders') && o.fulfillmentAt > now);
    rows = rows.filter(o => view === 'history' ? (state.historyAllStatuses || ['Completed','Delivered','Canceled'].includes(o.status) || o.managedDeliveryTracking?.deliveryStatus === 'delivered') : view === 'preorders' ? o.fulfillmentAt > '2026-10-25T23:00:00.000Z' : !['Completed','Delivered','Canceled'].includes(o.status) && (url.searchParams.has('includePreorders') || o.fulfillmentAt < '2026-10-25T23:00:00.000Z'));
    const hasMore = state.emptyPage && !url.searchParams.has('cursor');
    const result = { kitchenSettings:state.kitchenSettings,kitchenSettingsRevision:state.kitchenSettingsRevision,openingHours:state.openingHours,orders: hasMore ? [] : rows, locations, selectedBrandId: scope.brandId, selectedLocationId: scope.locationId, canEdit: state.canEdit, serverTime: state.dynamicTime ? await page.evaluate(()=>new Date().toISOString()) : now, hasMore, nextCursor: hasMore ? 'fixture-next' : null };
    if (state.holdHistory && view === 'history') { state.heldHistory = {route,result}; return; }
    return route.fulfill({ json: result });
  });
  if (state.fakeClock) await page.clock.install({time:new Date(now)});
  await page.goto(origin); if (extra.kds && extra.kitchenMode && width < 1024) await expect(page.getByRole('button', { name: 'Åbn menu', exact: true })).toBeVisible(); else await expect(page.getByRole('button', { name: 'Opdater', exact: true })).toBeVisible();
  return { page, state, calls, errors };
}
for (const [width, height] of [[1024,768],[768,1024]]) {
  test(`terminal board is touch usable at ${width}×${height}`, async t => {
    const { page, errors } = await fixture(t, width, height);
    await expect(page.getByRole('region', { name: 'Nye ordrer', exact: true })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Tilberedes', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Åbn ordre ORD-NEW', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Åbn ordre ORD-FUTURE', exact: true })).toHaveCount(0);
    const box = await page.getByRole('button', { name: 'Åbn ordre ORD-NEW', exact: true }).boundingBox(); assert.ok(box.height >= 44, 'order target at least44px');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no page horizontal overflow');
    if (process.env.TERMINAL_SCREENSHOT_DIR) {
      fs.mkdirSync(process.env.TERMINAL_SCREENSHOT_DIR, { recursive: true });
      await page.screenshot({ path: path.join(process.env.TERMINAL_SCREENSHOT_DIR, `terminal-${width}x${height}.png`), fullPage: true });
    }
    await page.getByRole('button', { name: 'Åbn ordre ORD-NEW', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible(); await expect(page.getByRole('dialog')).toContainText('Ekstra svampe'); await expect(page.getByRole('dialog')).toContainText('Ingen løg');
    await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0); assert.deepEqual(errors, []);
  });
}
test('terminal progresses a paid pickup through authoritative status API', async t => {
  const { page, state, calls } = await fixture(t);
  await page.getByRole('button', { name: 'Åbn ordre ORD-NEW', exact: true }).click();
  for (const [label, status] of [['Start tilberedning','In Progress'],['Markér klar','Ready'],['Markér afhentet','Completed']]) {
    await page.getByRole('dialog').getByRole('button', { name: label, exact: true }).click();
    await expect.poll(() => state.orders.find(o => o.id === 'ORD-NEW').status).toBe(status);
  }
  const writes = calls.filter(c => c.kind === 'status'); assert.equal(writes.length,3); assert.equal(new Set(writes.map(w=>w.command.requestId)).size,3);
  for (const write of writes) assert.match(write.command.requestId,/^[0-9a-f-]{36}$/i);
});
test('history and preorders are separate views; context switch clears old restaurant', async t => {
  const { page, calls } = await fixture(t);
  await page.getByRole('button', { name: 'Historik', exact: true }).click(); await expect(page.getByRole('button',{name:'Vis ordre ORD-HISTORY',exact:true}).first()).toBeVisible();
  await expect(page.getByText('ORD-NEW', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Forudbestillinger', exact: true }).click(); await expect(page.getByRole('button',{name:'Vis ordre ORD-FUTURE',exact:true}).first()).toBeVisible();
  await page.getByRole('combobox', { name: 'Restaurant', exact: true }).selectOption('brand-b/loc-b');
  await expect.poll(() => calls.filter(c=>c.kind==='read').at(-1).query.locationId).toBe('loc-b');
  await expect(page.getByRole('button',{name:'Vis ordre ORD-FUTURE',exact:true})).toHaveCount(0);
});
test('failed refresh is visible and explicit refresh recovers', async t => {
  const { page, state } = await fixture(t);
  await expect(page.getByRole('button', { name: 'Åbn ordre ORD-NEW', exact: true })).toBeVisible();
  state.readStatus = 503; await page.getByRole('button', { name: 'Opdater', exact: true }).click(); await expect(page.getByRole('alert').first()).toBeVisible();
  state.readStatus = 200; await page.getByRole('button', { name: 'Opdater', exact: true }).click(); await expect(page.getByRole('alert')).toHaveCount(0);
});
test('revoked access removes stale order details and edit controls', async t => {
  const { page, state } = await fixture(t);
  await page.getByRole('button', { name: 'Åbn ordre ORD-NEW', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  state.readStatus = 403; await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByRole('alert').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Åbn ordre ORD-NEW', exact: true })).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
test('board automatically traverses empty first scan page', async t => {
  const { page, calls } = await fixture(t,1024,768,{emptyPage:true});
  await expect(page.getByRole('button', { name: 'Åbn ordre ORD-NEW', exact: true })).toBeVisible();
  assert.equal(calls.filter(c=>c.kind==='read').at(-1).query.cursor,'fixture-next');
});
test('conflict is explained and never shown as successful progression', async t => {
  const { page, state } = await fixture(t,1024,768,{statusError:{status:409,error:'terminal_status_conflict',message:'Ordren er ændret. Opdater og prøv igen.'}});
  await page.getByRole('button', { name: 'Åbn ordre ORD-NEW', exact: true }).click();
  await page.getByRole('dialog').getByRole('button',{name:'Start tilberedning',exact:true}).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Ordren er ændret');
  assert.equal(state.orders.find(o=>o.id==='ORD-NEW').status,'Received');
});
test('unpaid pickup completion requires explicit separate payment confirmation', async t => {
  const { page, state, calls } = await fixture(t);
  await page.getByRole('button', { name: 'Åbn ordre ORD-UNPAID', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button',{name:'Markér afhentet',exact:true})).toBeDisabled();
  await dialog.getByRole('button',{name:'Registrér betaling',exact:true}).click();
  assert.equal(calls.filter(c=>c.kind==='payment').length,0,'opening confirmation never settles payment');
  await dialog.getByRole('button',{name:'Bekræft betaling modtaget',exact:true}).click();
  await expect.poll(()=>state.orders.find(o=>o.id==='ORD-UNPAID').paymentStatus).toBe('Paid');
  await expect(dialog.getByRole('button',{name:'Markér afhentet',exact:true})).toBeEnabled();
  await dialog.getByRole('button',{name:'Markér afhentet',exact:true}).click();
  await expect.poll(()=>state.orders.find(o=>o.id==='ORD-UNPAID').status).toBe('Completed');
  assert.equal(calls.filter(c=>c.kind==='payment').length,1);
});
test('read-only permission renders details without mutation controls', async t => {
  const { page, calls } = await fixture(t,1024,768,{canEdit:false});
  await page.getByRole('button', { name: 'Åbn ordre ORD-NEW', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Du har læseadgang');
  await expect(page.getByRole('dialog').getByRole('button',{name:'Start tilberedning',exact:true})).toHaveCount(0);
  await expect(page.getByLabel('Genprint ordre')).toHaveCount(0);
  assert.equal(calls.filter(c=>c.kind==='status'||c.kind==='payment').length,0);
});
test('history submits search and date filters to scoped read endpoint', async t => {
  const { page, calls } = await fixture(t);
  await page.getByRole('button',{name:'Historik',exact:true}).click();
  await page.getByLabel('Søg ordre eller kunde',{exact:true}).fill('ORD-HISTORY');
  await page.getByLabel('Bestillingsdato fra',{exact:true}).fill('2026-10-24');
  await page.getByLabel('Bestillingsdato til',{exact:true}).fill('2026-10-25');
  await page.getByRole('button',{name:'Søg',exact:true}).click();
  await expect.poll(()=>calls.filter(c=>c.kind==='read').at(-1).query.search).toBe('ORD-HISTORY');
  const query=calls.filter(c=>c.kind==='read').at(-1).query;
  assert.equal(query.view,'history'); assert.equal(query.dateFrom,'2026-10-24'); assert.equal(query.dateTo,'2026-10-25');
});
test('first load is silent; new board orders alert once even while history is open', async t => {
  const { page, state } = await fixture(t);
  await expect(page.getByRole('button',{name:'Åbn ordre ORD-NEW',exact:true})).toBeVisible();
  assert.equal(await page.evaluate(()=>window.__audioStarts),0);
  await page.getByText('Lydindstillinger · Til · 80%',{exact:true}).click();
  await page.getByRole('button',{name:'Test lyd',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>window.__audioStarts)).toBe(1,'explicit sound test');
  assert.equal(await page.evaluate(()=>window.__audioNotes.length),8);
  assert.ok(await page.evaluate(()=>new Set(window.__audioNotes.map(n=>n.value)).size)>1);
  assert.equal(await page.evaluate(()=>window.__audioStops[0]),3.6);
  await page.getByRole('button',{name:'Historik',exact:true}).click();
  await expect(page.getByRole('button',{name:'Vis ordre ORD-HISTORY',exact:true}).first()).toBeVisible();
  state.orders.push(order('ORD-NEW-LATER'));
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect.poll(()=>page.evaluate(()=>window.__audioStarts)).toBe(2);
  await expect(page.getByText('Der er kommet en ny ordre',{exact:true})).toBeVisible();
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await page.getByRole('button',{name:'Ordrer',exact:true}).click();
  await expect(page.getByRole('button',{name:'Åbn ordre ORD-NEW-LATER',exact:true})).toBeVisible();
  assert.equal(await page.evaluate(()=>window.__audioStarts),2,'same order must not alert again');
});
test('background board access revocation hides historical customer data without a history refresh', async t => {
  const { page, state, calls } = await fixture(t);
  await page.getByRole('button',{name:'Historik',exact:true}).click();
  await expect(page.getByRole('button',{name:'Vis ordre ORD-HISTORY',exact:true}).first()).toBeVisible();
  const historyReads = calls.filter(c=>c.kind==='read'&&c.query.view==='history').length;
  state.boardReadStatus=403;
  await expect(page.getByRole('alert').first()).toContainText('adgang',{timeout:20000});
  await expect(page.getByRole('button',{name:'Vis ordre ORD-HISTORY',exact:true})).toHaveCount(0);
  assert.equal(calls.filter(c=>c.kind==='read'&&c.query.view==='history').length,historyReads,'only background poll detected revocation');
});
test('initial automatic restaurant is pinned when its grant is revoked and another remains', async t => {
  const { page, state, calls } = await fixture(t);
  await expect(page.getByRole('button',{name:'Åbn ordre ORD-NEW',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Historik',exact:true}).click();
  await expect(page.getByRole('button',{name:'Vis ordre ORD-HISTORY',exact:true}).first()).toBeVisible();
  const historyReads=calls.filter(c=>c.kind==='read'&&c.query.view==='history').length;
  const before=calls.length;
  state.initialRevoked=true;
  // A no-scope backend read now legitimately resolves to remaining restaurant B.
  // The terminal must instead keep its resolved A scope and receive403.
  await expect.poll(()=>calls.slice(before).some(c=>c.kind==='read'&&c.query.view==='board'),{timeout:20000}).toBe(true);
  const boardRead=calls.slice(before).find(c=>c.kind==='read'&&c.query.view==='board');
  assert.equal(boardRead.query.brandId,'brand-a','initial resolution must become explicit authority context');
  assert.equal(boardRead.query.locationId,'loc-a');
  await expect(page.getByRole('alert').first()).toContainText('adgang');
  await expect(page.getByRole('button',{name:'Vis ordre ORD-HISTORY',exact:true})).toHaveCount(0);
  assert.equal(calls.filter(c=>c.kind==='read'&&c.query.view==='history').length,historyReads,'no history refresh hides the bug');
});
test('native fullscreen includes the actual Radix order dialog and its controls', async t => {
  const { page, errors } = await fixture(t);
  await expect(page.getByRole('button',{name:'Åbn ordre ORD-NEW',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Fuld skærm',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>!!document.fullscreenElement)).toBe(true);
  await page.getByRole('button',{name:'Åbn ordre ORD-NEW',exact:true}).click();
  const dialog=page.getByRole('dialog'); await expect(dialog).toBeVisible();
  assert.equal(await dialog.evaluate(element=>document.fullscreenElement?.contains(element)),true,'body portal must be inside fullscreen top layer');
  assert.equal(await dialog.evaluate(element=>Number(getComputedStyle(element).zIndex)>Number(getComputedStyle(document.querySelector('[data-kds-fullscreen]')).zIndex)),true,'dialog must render above the opaque immersive surface');
  await dialog.getByRole('button',{name:'Start tilberedning',exact:true}).click();
  await expect(dialog.getByRole('button',{name:'Markér klar',exact:true})).toBeVisible();
  await page.evaluate(()=>document.exitFullscreen());
  await expect.poll(()=>page.evaluate(()=>document.fullscreenElement===null)).toBe(true);
  await expect(dialog).toBeVisible(); assert.deepEqual(errors,[]);
});
test('background denial remains latched across transient failures until authorization succeeds', async t => {
  const { page, state, calls } = await fixture(t,1024,768,{fakeClock:true});
  await expect(page.getByRole('button',{name:'Opdater',exact:true})).toBeEnabled();
  await page.getByRole('button',{name:'Historik',exact:true}).click();
  await expect(page.getByRole('button',{name:'Vis ordre ORD-HISTORY',exact:true}).first()).toBeVisible();
  await page.getByRole('button',{name:'Vis ordre ORD-HISTORY',exact:true}).click();
  await expect(page.getByRole('dialog')).toContainText('Syntetisk kunde');
  const historyReads=calls.filter(c=>c.kind==='read'&&c.query.view==='history').length;
  state.boardReadStatus=403;
  await page.clock.fastForward(15001);
  await expect(page.getByRole('alert').first()).toContainText('adgang');
  await expect(page.getByRole('button',{name:'Vis ordre ORD-HISTORY',exact:true})).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  state.boardReadStatus=503;
  const transient = page.waitForResponse(response => response.url().includes('/api/merchant/orders?') && response.status() === 503);
  await page.clock.fastForward(15001);
  await (await transient).finished();
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('alert').first()).toContainText('adgang');
  await expect(page.getByRole('button',{name:'Vis ordre ORD-HISTORY',exact:true})).toHaveCount(0);
  assert.equal(calls.filter(c=>c.kind==='read'&&c.query.view==='history').length,historyReads,'transient board failure must not reveal cached history');
  // Only a new successful authorization/read can recover the terminal.
  state.boardReadStatus=0;
  await page.getByRole('button',{name:'Opdater',exact:true}).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Vis ordre ORD-HISTORY',exact:true}).first()).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  assert.ok(calls.filter(c=>c.kind==='read'&&c.query.view==='history').length>historyReads,'recovery must re-read history');
});
test('a history read started before denial cannot authorize cached data after board recovery', async t => {
  const {page,state,calls}=await fixture(t,1024,768,{fakeClock:true});
  await expect(page.getByRole('button',{name:'Opdater',exact:true})).toBeEnabled();
  await page.getByRole('button',{name:'Historik',exact:true}).click();
  await expect(page.getByRole('button',{name:'Vis ordre ORD-HISTORY',exact:true}).first()).toBeVisible();
  state.holdHistory=true; state.boardReadStatus=403;
  await page.getByRole('button',{name:'Opdater',exact:true}).click();
  await expect.poll(()=>!!state.heldHistory).toBe(true);
  await expect(page.getByRole('alert').first()).toContainText('adgang');
  await expect(page.getByRole('button',{name:'Vis ordre ORD-HISTORY',exact:true})).toHaveCount(0);
  await page.evaluate(()=>{
    window.__piiReturned=false;
    new MutationObserver(()=>{if(document.body.textContent.includes('ORD-HISTORY'))window.__piiReturned=true;}).observe(document.body,{childList:true,subtree:true,characterData:true});
  });
  state.boardReadStatus=0;
  const boardSuccess=page.waitForResponse(response=>new URL(response.url()).searchParams.get('view')==='board'&&response.status()===200);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus'))); await (await boardSuccess).finished();
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  state.holdHistory=false; state.historyReadStatus=503;
  const historyFailure=page.waitForResponse(response=>new URL(response.url()).searchParams.get('view')==='history'&&response.status()===503);
  await state.heldHistory.route.fulfill({json:state.heldHistory.result});
  await (await historyFailure).finished();
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await expect(page.getByRole('button',{name:'Vis ordre ORD-HISTORY',exact:true})).toHaveCount(0);
  assert.equal(await page.evaluate(()=>window.__piiReturned),false,'old in-flight success must never restore historical PII');
  assert.ok(calls.filter(c=>c.kind==='read'&&c.query.view==='history').length>=3,'history requires a new post-denial read');
});
test('managed ready delivery shows courier state and cannot be manually completed',async t=>{
 const managed=order('ORD-MANAGED',{deliveryType:'Delivery',status:'Ready',managedDelivery:true,managedDeliveryTracking:{orderId:'ORD-MANAGED',bookingState:'accepted',deliveryStatus:'courier_to_pickup',paymentStatus:'paid',trackingUrl:null,deliveryInterval:null,pickupInterval:null,pickupReliable:false,updatedAt:null}});
 const {page,calls}=await fixture(t,768,1024,{orders:[managed]});await page.getByRole('button',{name:'Åbn ordre ORD-MANAGED',exact:true}).click();await expect(page.getByRole('heading',{name:'Leveringsstatus',exact:true})).toBeVisible();await expect(page.getByText('Kurér på vej til restauranten')).toBeVisible();await expect(page.getByRole('button',{name:'Markér leveret',exact:true})).toHaveCount(0);await expect(page.getByText('Ordren er klar i køkkenet. Afhentning og levering opdateres fra kuréren.')).toBeVisible();assert.equal(calls.filter(c=>c.kind==='status').length,0);
});


test('managed rejected booking is flagged on the board and explained in detail with support code',async t=>{
 const managed=order('ORD-REJECTED',{deliveryType:'Delivery',status:'Received',managedDelivery:true,managedDeliveryTracking:{orderId:'ORD-REJECTED',bookingState:'rejected',bookingFailureCode:'unavailable',deliveryStatus:null,paymentStatus:'refunded',trackingUrl:null,deliveryInterval:null,pickupInterval:null,pickupReliable:false,updatedAt:null},refundedAmountOre:12900});
 const {page}=await fixture(t,768,1024,{orders:[managed]});
 await expect(page.getByText('Kurérbestilling afvist – åbn ordren for årsag',{exact:true})).toBeVisible();
 // Stored paymentStatus stays Paid; the full refund marker is shown as Refunderet on the card and in detail.
 const card=page.getByRole('button',{name:'Åbn ordre ORD-REJECTED',exact:true});
 await expect(card).toContainText('Refunderet');await expect(card).not.toContainText('Betalt');
 await card.click();
 await expect(page.getByText('Refunderet',{exact:true})).toHaveCount(2);await expect(page.getByText('Refunderet',{exact:true}).last()).toBeVisible();
 const alert=page.getByRole('alert').filter({hasText:'Kurérbestillingen blev afvist'});
 await expect(alert).toContainText('Wolt kunne ikke levere til adressen eller tidspunktet');await expect(alert).toContainText('Kunden er refunderet automatisk');
 await expect(alert.getByText('Fejlkode til support: unavailable',{exact:true})).toBeVisible();
 await expect(page.getByText(/Kontakt restauranten/)).toHaveCount(0);await expect(page.getByText(/afhentningstid er endnu ikke kendt/)).toHaveCount(0);
});
test('a legacy order stored as Refunded reads Refunderet in the neutral colour on the card and in detail',async t=>{
 const {page}=await fixture(t,768,1024,{orders:[order('ORD-LEGACY',{paymentStatus:'Refunded'})]});
 const card=page.getByRole('button',{name:'Åbn ordre ORD-LEGACY',exact:true}),label=card.getByText('Refunderet',{exact:true});
 await expect(label).toHaveClass(/text-slate-700/);await expect(label).not.toHaveClass(/text-amber-900/);
 await card.click();const detail=page.getByText('Refunderet',{exact:true}).last();
 await expect(detail).toBeVisible();await expect(detail).toHaveClass(/text-slate-700/);await expect(detail).not.toHaveClass(/text-amber-900/);
});
test('managed courier pickup interval is shown as an estimate, never as confirmed',async t=>{
 const managed=order('ORD-ETA',{deliveryType:'Delivery',status:'In Progress',managedDelivery:true,managedDeliveryTracking:{orderId:'ORD-ETA',bookingState:'accepted',deliveryStatus:'courier_assigned',paymentStatus:'paid',trackingUrl:null,deliveryInterval:{earliest:'2026-10-26T11:20:00Z',latest:'2026-10-26T11:40:00Z'},pickupInterval:{earliest:'2026-10-26T11:00:00Z',latest:'2026-10-26T11:10:00Z'},pickupReliable:true,updatedAt:null}});
 const {page}=await fixture(t,768,1024,{orders:[managed]});await page.getByRole('button',{name:'Åbn ordre ORD-ETA',exact:true}).click();
 await expect(page.getByText(/^Forventet afhentning \(estimeret\): ca\. .*12\.00 – 12\.10\.$/)).toBeVisible();
 await expect(page.getByText(/Forventet levering: ca\. .*12\.40/)).toBeVisible();await expect(page.getByText(/Bekræftet/)).toHaveCount(0);
 await expect(page.getByText('Kurérbestilling afvist – åbn ordren for årsag')).toHaveCount(0);
});

test('managed delivered refresh removes ready card while history remains accessible',async t=>{
 const managed=order('ORD-DONE',{deliveryType:'Delivery',status:'Ready',managedDelivery:true,managedDeliveryTracking:{orderId:'ORD-DONE',bookingState:'accepted',deliveryStatus:'picked_up',paymentStatus:'paid',trackingUrl:null,deliveryInterval:null,pickupInterval:null,pickupReliable:false,updatedAt:null}});
 const {page,state,calls,errors}=await fixture(t,768,1024,{orders:[managed],emptyPage:true});
 await expect(page.getByRole('button',{name:'Åbn ordre ORD-DONE',exact:true})).toBeVisible();
 state.orders[0].managedDeliveryTracking.deliveryStatus='delivered';
 await page.getByRole('button',{name:'Opdater',exact:true}).click();
 await expect(page.getByRole('button',{name:'Åbn ordre ORD-DONE',exact:true})).toHaveCount(0);
 assert.ok(calls.filter(c=>c.kind==='read'&&c.query.cursor==='fixture-next').length>=2);
 assert.equal(state.orders[0].status,'Ready');
 await page.getByRole('button',{name:'Historik',exact:true}).click();
 // Automatic history reads remain bounded, including empty filtered pages.
 await expect(page.getByRole('button',{name:'Beregn samlet beløb for alle ordrer',exact:true})).toBeVisible();
 assert.equal(calls.filter(c=>c.kind==='read'&&c.query.view==='history'&&c.query.cursor==='fixture-next').length,0);
 await expect(page.getByText(/^Samlet beløb:/)).toHaveCount(0);
 await page.getByRole('button',{name:'Beregn samlet beløb for alle ordrer',exact:true}).click();
 await expect.poll(()=>calls.filter(c=>c.kind==='read'&&c.query.view==='history'&&c.query.cursor==='fixture-next').length).toBeGreaterThan(0);
 await expect(page.getByRole('button',{name:'Vis ordre ORD-DONE',exact:true}).first()).toBeVisible();
 await expect(page.getByText(/^Samlet beløb:/)).toBeVisible();
 const cursorReads=calls.filter(c=>c.kind==='read'&&c.query.view==='history'&&c.query.cursor==='fixture-next').length;
 await page.getByRole('button',{name:'Opdater',exact:true}).click();
 await expect(page.getByRole('button',{name:'Beregn samlet beløb for alle ordrer',exact:true})).toBeVisible();
 assert.equal(calls.filter(c=>c.kind==='read'&&c.query.view==='history'&&c.query.cursor==='fixture-next').length,cursorReads,'refresh must not repeat the full archive traversal');
 await expect(page.getByText(/^Samlet beløb:/)).toHaveCount(0);
 assert.equal(calls.filter(c=>c.kind==='status').length,0);assert.deepEqual(errors,[]);
});

// Option quantities are per parent item; display the canonical snapshot verbatim.
test('terminal preserves quantity and removal labels without reversing exclusions', async t => {
  const { page, calls, errors } = await fixture(t,1024,768,{orders:[order('ORD-OPTIONS',{
    items:[{name:'Pizza',quantity:2,unitPrice:64.5,totalPrice:129,modifiers:['2 × Ost','Uden løg']}],
  })]});
  await page.getByRole('button',{name:'Åbn ordre ORD-OPTIONS',exact:true}).click();
  const dialog=page.getByRole('dialog');
  await expect(dialog.getByText('2 × Ost',{exact:true})).toBeVisible();
  await expect(dialog.getByText('Uden løg',{exact:true})).toBeVisible();
  await expect(dialog.getByText('2× Pizza',{exact:true})).toBeVisible();
  assert.doesNotMatch(await dialog.innerText(), /\+ Uden løg|\+ 2 × Ost|4 × Ost/);
  assert.equal(calls.filter(c=>c.kind==='status'||c.kind==='payment').length,0);
  assert.deepEqual(errors,[]);
});
test('KDS shows Esmeralda before order response and uses scoped read with existing employee payment/status actions',async t=>{
 const {page,state,calls}=await fixture(t,1024,768,{kds:true,readDelay:1200});
 await expect(page.getByText('Amager',{exact:true})).toBeVisible();await expect(page.getByRole('combobox',{name:'Restaurant'})).toHaveCount(0);
 await expect(page.getByRole('link',{name:'Tilbage til oversigt'})).toHaveCount(0);
 await page.getByRole('button',{name:'Åbn ordre ORD-UNPAID',exact:true}).click();
 await page.getByRole('button',{name:'Registrér betaling',exact:true}).click();
 await page.getByRole('button',{name:'Bekræft betaling modtaget',exact:true}).click();
 await expect.poll(()=>state.orders.find(o=>o.id==='ORD-UNPAID').paymentStatus).toBe('Paid');
 assert.equal(calls.filter(c=>c.kind==='payment').length,1);
 for(const call of calls.filter(c=>c.kind==='read')){assert.equal(call.path,'/api/kds/orders');assert.equal(call.query.brandId,'brand-a');assert.equal(call.query.locationId,'loc-a');assert.equal(call.query.brandName,undefined);}
});
test('sound defaults on, test plays melody at saved volume, mute persists after reload',async t=>{
 const {page}=await fixture(t);
 await expect(page.getByRole('button',{name:'Slå lyd fra',exact:true})).toBeVisible();assert.equal(await page.evaluate(()=>window.__audioStarts),0);
 await page.getByText('Lydindstillinger · Til · 80%',{exact:true}).click();
 await page.getByRole('slider',{name:'Lydstyrke'}).fill('40');
 await page.getByRole('button',{name:'Test lyd',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>window.__audioStarts)).toBe(1);
 assert.equal(await page.evaluate(()=>Math.max(...window.__audioGains)),0.06);
 await page.reload();await expect(page.getByText('Lydindstillinger · Til · 40%',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Slå lyd fra',exact:true}).click();await page.reload();
 await expect(page.getByRole('button',{name:'Slå lyd til',exact:true})).toBeVisible();assert.equal(await page.evaluate(()=>window.__audioStarts),0);
});
test('suspended autoplay is visible and Test lyd unlocks the melody',async t=>{
 const {page}=await fixture(t,1024,768,{suspendedAudio:true});
 await expect(page.getByText('Tryk på “Test lyd” for at aktivere lyden på denne enhed.',{exact:true})).toBeVisible();
 await page.getByText('Lydindstillinger · Til · 80%',{exact:true}).click();await page.getByRole('button',{name:'Test lyd',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>window.__audioStarts)).toBe(1);
 await expect(page.getByText('Tryk på “Test lyd” for at aktivere lyden på denne enhed.',{exact:true})).toHaveCount(0);
});
test('new orders play automatically by default, volume zero and mute suppress alerts',async t=>{
 const {page,state}=await fixture(t);await expect(page.getByRole('button',{name:'Åbn ordre ORD-NEW',exact:true})).toBeVisible();
 state.orders.push(order('AUTO-ONE'));await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await expect.poll(()=>page.evaluate(()=>window.__audioStarts)).toBe(1);
 await page.getByText('Lydindstillinger · Til · 80%',{exact:true}).click();await page.getByRole('slider',{name:'Lydstyrke'}).fill('0');
 state.orders.push(order('AUTO-TWO'));await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(page.getByRole('button',{name:'Åbn ordre AUTO-TWO',exact:true})).toBeVisible();assert.equal(await page.evaluate(()=>window.__audioStarts),1);
 await page.getByRole('slider',{name:'Lydstyrke'}).fill('80');await page.getByRole('button',{name:'Slå lyd fra',exact:true}).click();
 state.orders.push(order('AUTO-THREE'));await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await expect(page.getByRole('button',{name:'Åbn ordre AUTO-THREE',exact:true})).toBeVisible();assert.equal(await page.evaluate(()=>window.__audioStarts),1);
});
test('kitchen cards show all details and large progress buttons without dialogs; today filter excludes old active orders',async t=>{
 const {page,state,calls}=await fixture(t,1024,768,{kds:true,kitchenMode:true,fakeClock:true,dynamicTime:true});
 const card=page.getByRole('article',{name:'Ordre ORD-NEW',exact:true});await expect(card).toBeVisible();
 await expect(card.getByText('15:00',{exact:true})).toBeVisible();await expect(page.getByRole('dialog')).toHaveCount(0);
 const button=card.getByRole('button',{name:'Start tilberedning',exact:true});assert.ok((await button.boundingBox()).height>=56);await button.click();await expect(card.getByRole('button',{name:'Markér klar',exact:true})).toBeVisible();await card.getByRole('button',{name:'Markér klar',exact:true}).click();await expect(card.getByRole('button',{name:'Markér afhentet',exact:true})).toBeVisible();
 state.orders.push(order('OLD-ACTIVE',{fulfillmentAt:'2026-10-24T12:00:00.000Z'}));await page.getByRole('button',{name:'Opdater',exact:true}).click();await expect(page.getByRole('article',{name:'Ordre OLD-ACTIVE',exact:true})).toHaveCount(0);
 await expect(page.getByLabel('Ordredato',{exact:true})).toHaveValue('2026-10-25');await page.getByLabel('Ordredato',{exact:true}).fill('2026-10-24');await expect(page.getByRole('article',{name:'Ordre OLD-ACTIVE',exact:true})).toBeVisible();await expect(card).toHaveCount(0);
 assert.equal(calls.filter(c=>c.kind==='read').at(-1).query.serviceDate,'2026-10-24');await page.getByRole('button',{name:'I dag',exact:true}).click();await expect(card).toBeVisible();
 await page.screenshot({path:'/tmp/kds-kitchen-preview.png',fullPage:true});
});
test('kitchen menu selects and persists sounds, threshold and volume',async t=>{
 const {page}=await fixture(t,1024,768,{kds:true,kitchenMode:true,fakeClock:true,dynamicTime:true});
 await expect(page.getByLabel('Vælg lyd',{exact:true})).not.toBeVisible();await page.getByRole('button',{name:'Menu',exact:true}).click();
 await page.getByRole('button',{name:'Lydindstillinger',exact:true}).click();await page.getByLabel('Vælg lyd',{exact:true}).selectOption('marimba');await page.getByRole('button',{name:'Tilbage til menu',exact:true}).click();await page.getByRole('button',{name:'Ordreindstillinger',exact:true}).click();await page.getByLabel('Rød advarsel og lyd efter klartid (minutter)',{exact:true}).fill('8');await page.getByRole('button',{name:'Gem ordreindstillinger',exact:true}).click();await expect(page.getByText('Indstillingerne er gemt.',{exact:true})).toBeVisible();await page.getByRole('button',{name:'Tilbage til menu',exact:true}).click();await page.getByRole('button',{name:'Lydindstillinger',exact:true}).click();await page.getByRole('slider',{name:'Lydstyrke'}).fill('60');
 await page.getByRole('button',{name:'Test lyd',exact:true}).click();await expect.poll(()=>page.evaluate(()=>window.__audioNotes[0]?.value)).toBe(392);
 await page.reload();await page.getByRole('button',{name:'Menu',exact:true}).click();await page.getByRole('button',{name:'Lydindstillinger',exact:true}).click();await expect(page.getByLabel('Vælg lyd',{exact:true})).toHaveValue('marimba');await expect(page.getByRole('slider',{name:'Lydstyrke'})).toHaveValue('60');await page.getByRole('button',{name:'Tilbage til menu',exact:true}).click();await page.getByRole('button',{name:'Ordreindstillinger',exact:true}).click();await expect(page.getByLabel('Rød advarsel og lyd efter klartid (minutter)',{exact:true})).toHaveValue('8');
});
test('clock edits are inline, save server time and preserve customer fulfillment time',async t=>{
 const {page,state,calls}=await fixture(t,1024,768,{kds:true,kitchenMode:true,fakeClock:true,dynamicTime:true});
 const card=page.getByRole('article',{name:'Ordre ORD-NEW',exact:true});await card.getByRole('button',{name:'Ændr klartid for ORD-NEW',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);
 await card.getByLabel('Klar om minutter for ORD-NEW',{exact:true}).fill('40');await card.getByRole('button',{name:'Gem klartid',exact:true}).click();await expect.poll(()=>calls.filter(c=>c.kind==='ready-time').length).toBe(1);
 await expect(card.getByText('40:00',{exact:true})).toBeVisible();assert.equal(state.orders.find(o=>o.id==='ORD-NEW').fulfillmentAt,'2026-10-25T12:15:00.000Z');
 state.timeError=true;await card.getByRole('button',{name:'Ændr klartid for ORD-NEW',exact:true}).click();await card.getByLabel('Klar om minutter for ORD-NEW',{exact:true}).fill('50');await card.getByRole('button',{name:'Gem klartid',exact:true}).click();await expect(card.getByRole('alert')).toContainText('tiden er ændret');
});
test('overdue clock is negative and sounds alarm, marking ready stops repeated alarms',async t=>{
 const late=order('LATE',{fulfillmentAt:'2026-10-25T11:54:00.000Z'});
 const {page}=await fixture(t,1024,768,{kds:true,kitchenMode:true,fakeClock:true,dynamicTime:true,orders:[late]});const card=page.getByRole('article',{name:'Ordre LATE',exact:true});
 await expect(card.getByText('−6:00',{exact:true})).toBeVisible();await expect.poll(()=>page.evaluate(()=>window.__audioStarts)).toBe(1);
 await card.getByRole('button',{name:'Start tilberedning',exact:true}).click();await expect(card.getByRole('button',{name:'Markér klar',exact:true})).toBeVisible();await card.getByRole('button',{name:'Markér klar',exact:true}).click();await expect(card.getByText('Klar ✓',{exact:true})).toBeVisible();
 await page.clock.runFor(61_000);await expect(card.getByText('Klar ✓',{exact:true})).toBeVisible();assert.equal(await page.evaluate(()=>window.__audioStarts),1);
});
test('immersive kitchen persists through scroll and native exit until its close button',async t=>{
 const {page}=await fixture(t,768,1024,{kds:true,kitchenMode:true,fakeClock:true,dynamicTime:true});await page.getByRole('button',{name:'Fuld skærm',exact:true}).click();
 const screen=page.locator('[data-kds-fullscreen]');await expect(screen).toHaveAttribute('data-kds-fullscreen','true');await page.mouse.wheel(0,600);await page.evaluate(async()=>{if(document.fullscreenElement)await document.exitFullscreen();});await expect(screen).toHaveAttribute('data-kds-fullscreen','true');
 assert.equal(await screen.evaluate(el=>getComputedStyle(el).overscrollBehavior),'none');await page.getByRole('button',{name:'Åbn menu',exact:true}).click();await expect(page.getByRole('dialog',{name:'Indstillinger',exact:true})).toBeVisible();await page.getByRole('dialog').getByRole('button',{name:'Indstillinger',exact:true}).click();await page.getByRole('button',{name:'Lydindstillinger',exact:true}).click();await expect(page.getByLabel('Vælg lyd',{exact:true})).toBeVisible();await page.getByRole('button',{name:'Luk menu',exact:true}).click();await expect(screen).toHaveAttribute('data-kds-fullscreen','true');await page.getByRole('button',{name:'Luk fuld skærm',exact:true}).click();await expect(screen).toHaveAttribute('data-kds-fullscreen','false');
});
test('history remains connected after 45 seconds and one transient refresh retries without a false error banner',async t=>{
 const {page,state,calls}=await fixture(t,1024,768,{fakeClock:true,dynamicTime:true});await page.getByRole('button',{name:'Historik',exact:true}).click();await expect(page.getByRole('button',{name:'Vis ordre ORD-HISTORY',exact:true}).first()).toBeVisible();await page.clock.runFor(61_000);
 await expect(page.getByText('Forbindelsen skal kontrolleres',{exact:true})).toHaveCount(0);await expect(page.getByRole('alert')).toHaveCount(0);
 const before=calls.filter(c=>c.kind==='read').length;state.failHistoryOnce=true;await page.getByRole('button',{name:'Opdater',exact:true}).click();await expect.poll(()=>calls.filter(c=>c.kind==='read').length).toBeGreaterThan(before+1);await expect(page.getByRole('alert')).toHaveCount(0);
});
test('overdue threshold is configurable and alarm repeats at most once a minute',async t=>{
 const {page}=await fixture(t,1024,768,{kds:true,kitchenMode:true,fakeClock:true,dynamicTime:true,orders:[order('LATE',{fulfillmentAt:'2026-10-25T11:56:00.000Z'})]});
 await expect(page.getByRole('article',{name:'Ordre LATE',exact:true})).toBeVisible();assert.equal(await page.evaluate(()=>window.__audioStarts),0);
 await page.getByRole('button',{name:'Menu',exact:true}).click();await page.getByRole('button',{name:'Ordreindstillinger',exact:true}).click();await page.getByLabel('Rød advarsel og lyd efter klartid (minutter)',{exact:true}).fill('3');await page.getByRole('button',{name:'Gem ordreindstillinger',exact:true}).click();await expect.poll(()=>page.evaluate(()=>window.__audioStarts)).toBe(1);
 await page.clock.runFor(59_000);assert.equal(await page.evaluate(()=>window.__audioStarts),1);await page.clock.runFor(2_000);await expect.poll(()=>page.evaluate(()=>window.__audioStarts)).toBe(2);
 await page.getByRole('button',{name:'Tilbage til menu',exact:true}).click();await page.getByRole('button',{name:'Lydindstillinger',exact:true}).click();await page.getByRole('button',{name:'Slå lyd fra',exact:true}).click();await page.clock.runFor(61_000);assert.equal(await page.evaluate(()=>window.__audioStarts),2);
});

test('KDS stays fresh on heartbeats without polling, and changes fetch scoped orders',async t=>{
 const {page,state,calls}=await fixture(t,1024,768,{kds:true,kitchenMode:true,fakeClock:true,dynamicTime:true,suspendedAudio:true});
 await expect(page.getByRole('article',{name:'Ordre ORD-NEW',exact:true})).toBeVisible();
 await expect(page.getByText('Forbundet',{exact:true})).toBeVisible();
 const before=calls.filter(c=>c.kind==='read').length;
 await page.clock.runFor(120_000);
 assert.equal(calls.filter(c=>c.kind==='read').length,before,'no timer-based order reads');
 await expect(page.getByRole('alert')).toHaveCount(0);
 // Mobile activation hint stays mounted but is hidden at desktop width.
 await expect(page.getByText('Tryk på “Test lyd” for at aktivere lyden på denne enhed.',{exact:true})).toBeHidden();
 await expect(page.getByText('Afhentnings-/leveringsdato · dansk tid',{exact:true})).toHaveCount(0);
 const date=await page.getByLabel('Ordredato',{exact:true}).boundingBox(),tabs=await page.getByRole('navigation',{name:'Ordrevisning'}).boundingBox();assert.ok(Math.abs(date.y-tabs.y)<15);assert.ok(tabs.x>date.x+date.width);
 const card=page.getByRole('article',{name:'Ordre ORD-NEW',exact:true});const button=await card.getByRole('button',{name:'Start tilberedning',exact:true}).boundingBox(),clock=await card.getByRole('button',{name:'Ændr klartid for ORD-NEW',exact:true}).boundingBox();assert.ok(button.y<clock.y);
 state.orders.push(order('PUSH-NEW'));await page.evaluate(()=>window.__pushSend('change'));
 await expect(page.getByRole('article',{name:'Ordre PUSH-NEW',exact:true})).toBeVisible();assert.ok(calls.filter(c=>c.kind==='read').length>before);
 state.readStatus=403;await page.evaluate(()=>window.__pushSend('access'));
 await expect(page.getByRole('article')).toHaveCount(0);await expect(page.getByRole('alert')).toBeVisible();
});
test('manual mode makes no timer, focus, online or stream requests; refresh remains available',async t=>{
 const {page,state,calls}=await fixture(t,1024,768,{kds:true,kitchenMode:true,fakeClock:true,dynamicTime:true,manual:true});
 await expect(page.getByRole('article',{name:'Ordre ORD-NEW',exact:true})).toBeVisible();await expect(page.getByText('Manuel opdatering',{exact:true})).toBeVisible();
 const count=calls.filter(c=>c.kind==='read').length;assert.equal(await page.evaluate(()=>window.__pushConnections),0);
 await page.clock.runFor(300_000);await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('online'));});
 assert.equal(calls.filter(c=>c.kind==='read').length,count);assert.equal(await page.evaluate(()=>window.__pushConnections),0);
 state.orders.push(order('MANUAL-NEW'));await page.getByRole('button',{name:'Opdater',exact:true}).click();await expect(page.getByRole('article',{name:'Ordre MANUAL-NEW',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Menu',exact:true}).click();await page.getByRole('button',{name:'Ordreindstillinger',exact:true}).click();await page.getByRole('checkbox',{name:'Automatisk opdatering',exact:true}).check();await expect.poll(()=>page.evaluate(()=>window.__pushConnections)).toBeGreaterThan(0);
});
test('closed kitchen sleeps without reads, wakes at opening and stays awake for unfinished orders',async t=>{
 const {page,state,calls}=await fixture(t,1024,768,{kds:true,kitchenMode:true,fakeClock:true,dynamicTime:true,orders:[],openingHours:{sunday:{isOpen:true,open:'13:02',close:'22:00'}}});
 await expect(page.getByText('Nattilstand',{exact:true})).toBeVisible();const count=calls.filter(c=>c.kind==='read').length;
 await page.clock.runFor(60_000);assert.equal(calls.filter(c=>c.kind==='read').length,count);
 await page.clock.runFor(61_000);await expect(page.getByText('Forbundet',{exact:true})).toBeVisible();assert.ok(calls.filter(c=>c.kind==='read').length>count);
 state.openingHours={sunday:{isOpen:false,open:'00:00',close:'00:00'}};state.orders=[order('UNFINISHED')];await page.getByRole('button',{name:'Opdater',exact:true}).click();await expect(page.getByRole('article',{name:'Ordre UNFINISHED',exact:true})).toBeVisible();await expect(page.getByText('Nattilstand',{exact:true})).toHaveCount(0);
});
test('new preorder triggers sound and popup, badges count Received orders and release happens locally at y',async t=>{
 const {page,state,calls}=await fixture(t,1024,768,{kds:true,kitchenMode:true,fakeClock:true,dynamicTime:true,orders:[]});await expect(page.getByText('Forbundet',{exact:true})).toBeVisible();
 state.orders.push(order('PREORDER',{fulfillmentAt:'2026-10-25T12:31:00.000Z'}));await page.evaluate(()=>window.__pushSend('change'));
 await expect(page.getByRole('alertdialog',{name:'Forudbestilling modtaget'})).toBeVisible();await expect.poll(()=>page.evaluate(()=>window.__audioStarts)).toBe(1);
 await expect(page.getByRole('navigation',{name:'Ordrevisning'}).getByRole('button',{name:'Forudbestillinger 1',exact:true})).toBeVisible();await expect(page.getByRole('article',{name:'Ordre PREORDER',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Luk',exact:true}).click();const count=calls.filter(c=>c.kind==='read').length;await page.clock.runFor(61_000);
 await expect(page.getByRole('article',{name:'Ordre PREORDER',exact:true})).toBeVisible();assert.equal(calls.filter(c=>c.kind==='read').length,count);
 const nav=page.getByRole('navigation',{name:'Ordrevisning'});await expect(nav.getByRole('button',{name:'Ordrer 1',exact:true})).toBeVisible();await expect(nav.getByRole('button',{name:'Forudbestillinger 0',exact:true})).toBeVisible();
});
test('collapsed order details expand, and both Received and cooking action buttons warn yellow then red',async t=>{
 const {page}=await fixture(t,1024,768,{kds:true,kitchenMode:true,fakeClock:true,dynamicTime:true,orders:[order('NEW',{fulfillmentAt:'2026-10-25T12:04:00Z'}),order('COOK',{status:'In Progress',fulfillmentAt:'2026-10-25T12:04:00Z'})]});
 const first=page.getByRole('article',{name:'Ordre NEW',exact:true}),second=page.getByRole('article',{name:'Ordre COOK',exact:true});
 await expect(first.getByText('Ingen løg',{exact:true})).toHaveCount(0);await first.getByRole('button',{name:'Vis ordredetaljer',exact:true}).click();await expect(first.getByText('Ingen løg',{exact:true})).toBeVisible();await first.getByRole('button',{name:'Skjul ordredetaljer',exact:true}).click();await expect(first.getByText('Ingen løg',{exact:true})).toHaveCount(0);
 await expect(first.getByRole('button',{name:'Start tilberedning',exact:true})).toHaveClass(/bg-yellow-300/);await expect(second.getByRole('button',{name:'Markér klar',exact:true})).toHaveClass(/bg-yellow-300/);
 await page.clock.runFor(9*60_000+1000);await expect(first.getByRole('button',{name:'Start tilberedning',exact:true})).toHaveClass(/bg-red-600/);await expect(second.getByRole('button',{name:'Markér klar',exact:true})).toHaveClass(/bg-red-600/);await expect.poll(()=>page.evaluate(()=>window.__audioStarts)).toBeGreaterThan(0);
});

test('manual mode does not fetch at midnight; explicit refresh advances the default date',async t=>{
 const {page,calls}=await fixture(t,1024,768,{kds:true,kitchenMode:true,fakeClock:true,dynamicTime:true,manual:true,orders:[]});
 await expect(page.getByText('Manuel opdatering',{exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Opdater',exact:true})).toBeEnabled();
 await page.clock.setSystemTime(new Date('2026-10-25T22:59:30Z'));const count=calls.filter(c=>c.kind==='read').length;
 await page.clock.runFor(61000);assert.equal(calls.filter(c=>c.kind==='read').length,count);await expect(page.getByLabel('Ordredato',{exact:true})).toHaveValue('2026-10-25');
 await page.getByRole('button',{name:'Opdater',exact:true}).click();await expect(page.getByLabel('Ordredato',{exact:true})).toHaveValue('2026-10-26');await expect.poll(()=>calls.filter(c=>c.kind==='read').length).toBeGreaterThan(count);
});

test('manual mode retains old cards without sounding overdue alarms from an outdated snapshot',async t=>{
 const {page,state,calls}=await fixture(t,1024,768,{kds:true,kitchenMode:true,fakeClock:true,dynamicTime:true,manual:true,orders:[order('OLD',{fulfillmentAt:'2026-10-25T11:54:00Z'})]});
 await expect(page.getByRole('article',{name:'Ordre OLD',exact:true})).toBeVisible();await expect.poll(()=>page.evaluate(()=>window.__audioStarts)).toBeGreaterThan(0);
 const sounds=await page.evaluate(()=>window.__audioStarts),reads=calls.filter(c=>c.kind==='read').length;
 state.orders[0].status='Ready';await page.clock.runFor(181000);
 assert.equal(await page.evaluate(()=>window.__audioStarts),sounds);assert.equal(calls.filter(c=>c.kind==='read').length,reads);
 await expect(page.getByText('Manuel opdatering',{exact:true})).toBeVisible();await expect(page.getByRole('article',{name:'Ordre OLD',exact:true})).toBeVisible();await expect(page.getByRole('alert')).toHaveCount(0);
 await page.getByRole('button',{name:'Opdater',exact:true}).click();await expect(page.getByRole('button',{name:'Markér afhentet',exact:true})).toBeVisible();assert.equal(await page.evaluate(()=>window.__audioStarts),sounds);
});

test('KDS language persists, compact toolbar follows history, location has no brand prefix, history defaults to today and totals all loaded orders',async t=>{
 const {page,calls}=await fixture(t,1024,768,{kds:true,kitchenMode:true,fakeClock:true,dynamicTime:true,orders:[order('H1',{status:'Completed',totalAmount:100}),order('H2',{status:'Completed',totalAmount:50.5})]});
 await expect(page.getByRole('heading',{name:'Dagens ordrer',exact:true})).toBeVisible();await expect(page.locator('header').getByText('Amager',{exact:true})).toBeVisible();await expect(page.locator('header').getByText('Restaurant',{exact:true})).toHaveCount(0);
 const nav=page.getByRole('navigation',{name:'Ordrevisning'});await expect(nav.getByRole('button',{name:'Opdater',exact:true})).toBeVisible();await expect(nav.getByRole('button',{name:'Fuld skærm',exact:true})).toBeVisible();
 await nav.getByRole('button',{name:'Historik',exact:true}).click();await expect(page.getByLabel('Bestillingsdato fra',{exact:true})).toHaveValue('2026-10-25');await expect(page.getByLabel('Bestillingsdato til',{exact:true})).toHaveValue('2026-10-25');await expect(page.getByText(/Samlet beløb:.*150,50/)).toBeVisible();
 assert.deepEqual(await page.getByRole('columnheader').allTextContents(),['Dato / tid','Ordre / kunde','Beløb','Status','Handlinger']);await expect(page.getByRole('button',{name:'Vis ordre H1',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Menu',exact:true}).click();await page.getByRole('button',{name:'Sprog',exact:true}).click();await page.getByRole('combobox',{name:'Sprog',exact:true}).selectOption('en');await page.getByRole('button',{name:'Back to menu',exact:true}).click();await expect(page.getByRole('button',{name:'Order settings',exact:true})).toBeVisible();await page.getByRole('button',{name:'Close menu',exact:true}).click();await expect(page.getByRole('heading',{name:"Today's orders",exact:true})).toBeVisible();await expect(page.getByText(/Total amount:.*150,50/)).toBeVisible();
 await page.reload();await expect(page.getByRole('heading',{name:"Today's orders",exact:true})).toBeVisible();assert.equal(await page.evaluate(()=>localStorage.getItem('orderfly.kds.language')),'en');
});

test('KDS drawer has separate pages, traps focus, restores trigger, and tables keep compact one-line cells',async t=>{
 const {page}=await fixture(t,1024,768,{kds:true,kitchenMode:true,fakeClock:true,dynamicTime:true,historyAllStatuses:true,orders:[order('ORD-420704',{customerName:'Omair Khan',status:'Received',fulfillmentAt:'2026-10-26T17:00:00Z'})]});
 await page.getByRole('button',{name:'Menu',exact:true}).click();
 const drawer=page.getByRole('dialog',{name:'Indstillinger',exact:true});await expect(drawer).toBeVisible();
 await expect(page.getByLabel('Vælg lyd',{exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Lydindstillinger',exact:true}).click();await expect(page.getByRole('dialog',{name:'Lydindstillinger',exact:true})).toBeVisible();await expect(page.getByLabel('Vælg lyd',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Tilbage til menu',exact:true}).click();await page.getByRole('button',{name:'Ordreindstillinger',exact:true}).click();await expect(page.getByLabel('Automatisk opdatering',{exact:true})).toBeVisible();await expect(page.getByLabel('Vælg lyd',{exact:true})).toHaveCount(0);
 for(let i=0;i<15;i++)await page.keyboard.press('Tab');assert.equal(await page.evaluate(()=>!!document.activeElement.closest('[role="dialog"]')),true);
 await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).toHaveCount(0);await expect(page.getByRole('button',{name:'Menu',exact:true})).toBeFocused();
 await page.getByRole('button',{name:'Forudbestillinger 1',exact:true}).click();await expect(page.getByRole('table')).toBeVisible();
 const row=page.getByRole('row',{name:'Forudbestilling ORD-420704',exact:true});await expect(row.getByRole('cell').nth(1)).toHaveText('420704 / Omair Khan');await expect(row.getByRole('cell').nth(4)).toHaveText('Modtaget / Betalt');await expect(page.getByRole('article')).toHaveCount(0);
 await page.screenshot({path:'/tmp/kds-preorders-table.png',fullPage:true});
 await page.getByRole('button',{name:'Historik',exact:true}).click();const cells=page.getByRole('table').getByRole('row').nth(1).getByRole('cell');await expect(cells.nth(1)).toHaveText('420704 / Omair Khan');await expect(cells.nth(3)).toHaveText('Modtaget / Betalt');assert.equal(await cells.nth(1).evaluate(el=>getComputedStyle(el).whiteSpace),'nowrap');
 await page.screenshot({path:'/tmp/kds-history-compact.png',fullPage:true});await page.getByRole('button',{name:'Menu',exact:true}).click();await expect(drawer).toBeVisible();await page.screenshot({path:'/tmp/kds-settings-drawer.png',fullPage:true});
});


test('mobile KDS shows three bottom stages, courier lane and accessible drawer without changing desktop',async t=>{
  const courier=order('ORD-COURIER',{status:'Ready',deliveryType:'Delivery',managedDelivery:true,
    managedDeliveryTracking:{orderId:'ORD-COURIER',bookingState:'accepted',deliveryStatus:'picked_up',paymentStatus:'paid',
      trackingUrl:null,deliveryInterval:null,pickupInterval:null,pickupReliable:false,updatedAt:null}});
  const {page,errors}=await fixture(t,390,844,{kds:true,kitchenMode:true,fakeClock:true,dynamicTime:true,
    orders:[order('ORD-NEW'),order('ORD-COOK',{status:'In Progress'}),order('ORD-PICKUP',{status:'Ready'}),courier],
    openingHours:{saturday:{isOpen:true,open:'10:30',close:'21:45'}}});
  await expect(page.getByRole('heading',{name:'Nye bestillinger',exact:true})).toBeVisible();
  const bottom=page.getByRole('navigation',{name:'Køkkenstatus'});
  await expect(bottom.getByRole('button',{name:/Nye bestillinger/})).toBeVisible();
  await expect(bottom.getByRole('button',{name:/I gang/})).toBeVisible();
  await expect(bottom.getByRole('button',{name:/Klar/})).toBeVisible();
  await expect(page.getByRole('article',{name:'Ordre ORD-NEW',exact:true})).toBeVisible();
  assert.equal(await page.evaluate(()=>document.querySelectorAll('article[aria-label="Ordre ORD-NEW"]').length),1,'only one responsive order card mounted');
  await expect(page.getByRole('article',{name:'Ordre ORD-COOK',exact:true})).toHaveCount(0);
  await bottom.getByRole('button',{name:/I gang/}).click();
  await expect(page.getByRole('article',{name:'Ordre ORD-COOK',exact:true})).toBeVisible();
  await bottom.getByRole('button',{name:/Klar/}).click();
  await expect(page.getByRole('tab',{name:'Klar (1)'})).toBeVisible();
  await expect(page.getByRole('tab',{name:'I levering (1)'})).toBeVisible();
  await expect(page.getByRole('article',{name:'Ordre ORD-PICKUP',exact:true})).toBeVisible();
  await page.getByRole('tab',{name:'I levering (1)'}).click();
  await expect(page.getByRole('article',{name:'Ordre ORD-COURIER',exact:true})).toBeVisible();
  await expect(page.getByRole('article',{name:'Ordre ORD-PICKUP',exact:true})).toHaveCount(0);
  // Mobile and portrait iPad must retain the pre-existing immersive controls.
  await page.getByRole('button',{name:'Fuld skærm',exact:true}).click();
  await expect(page.locator('[data-kds-fullscreen]')).toHaveAttribute('data-kds-fullscreen','true');
  // The persistent close control must remain above the sticky mobile header.
  const exit=page.getByRole('button',{name:'Luk fuld skærm',exact:true});
  const exitZ=await exit.evaluate(element=>Number(getComputedStyle(element).zIndex));
  const headerZ=await page.locator('header.sticky').first().evaluate(element=>Number(getComputedStyle(element).zIndex));
  assert.ok(exitZ>headerZ,'fullscreen exit stays above sticky mobile chrome');
  await page.mouse.wheel(0,600);
  await expect(exit).toBeVisible();
  await exit.click();
  await expect(page.locator('[data-kds-fullscreen]')).toHaveAttribute('data-kds-fullscreen','false');
  await page.getByRole('button',{name:'Åbn menu',exact:true}).click();
  const drawer=page.getByRole('dialog',{name:'Indstillinger',exact:true});
  await expect(drawer).toBeVisible();
  await drawer.getByRole('button',{name:'Butik',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Åbningstider'})).toBeVisible();
  await expect(page.getByText('10:30 – 21:45')).toBeVisible();
  await page.getByRole('dialog',{name:'Butik',exact:true}).getByRole('button',{name:'Tilbage til menu',exact:true}).click();
  await drawer.getByRole('button',{name:'Historik',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Historik',exact:true})).toBeVisible();
  await expect(bottom.getByRole('button',{name:/Klar/})).not.toHaveAttribute('aria-current','page');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true,'mobile KDS stays within viewport');
  assert.deepEqual(errors,[]);
});

test('mobile KDS uses original authorized progress, payment and editable timer actions',async t=>{
  const {page,state,calls,errors}=await fixture(t,390,844,{kds:true,kitchenMode:true,fakeClock:true,dynamicTime:true,
    orders:[order('ORD-MOBILE')]});
  const bottom=page.getByRole('navigation',{name:'Køkkenstatus'});
  const card=page.getByRole('article',{name:'Ordre ORD-MOBILE',exact:true});
  await expect(card.getByRole('button',{name:'Start tilberedning',exact:true})).toBeVisible();
  await card.getByRole('button',{name:'Start tilberedning',exact:true}).click();
  await expect.poll(()=>state.orders.find(row=>row.id==='ORD-MOBILE').status).toBe('In Progress');
  await bottom.getByRole('button',{name:/I gang/}).click();
  const preparing=page.getByRole('article',{name:'Ordre ORD-MOBILE',exact:true});
  await expect(preparing.getByRole('button',{name:'Markér klar',exact:true})).toBeVisible();
  await preparing.getByRole('button',{name:'Ændr klartid for ORD-MOBILE',exact:true}).click();
  await expect(preparing.getByLabel('Klar om minutter for ORD-MOBILE')).toBeVisible();
  await preparing.getByRole('button',{name:'Gem klartid',exact:true}).click();
  await expect.poll(()=>calls.filter(c=>c.kind==='ready-time').length).toBe(1);
  await preparing.getByRole('button',{name:'Markér klar',exact:true}).click();
  await expect.poll(()=>state.orders.find(row=>row.id==='ORD-MOBILE').status).toBe('Ready');
  await bottom.getByRole('button',{name:/Klar/}).click();
  await expect(page.getByRole('article',{name:'Ordre ORD-MOBILE',exact:true})).toBeVisible();
  assert.equal(calls.filter(c=>c.kind==='status').length,2);
  assert.deepEqual(errors,[]);
});

test('mobile KDS shows a sound activation hint, not an invented iOS silent-mode reading',async t=>{
  const {page}=await fixture(t,390,844,{kds:true,kitchenMode:true,fakeClock:true,dynamicTime:true,suspendedAudio:true,orders:[]});
  await expect(page.getByText('KDS-lyden skal aktiveres',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Test lyd',exact:true}).click();
  await expect(page.getByText('KDS-lyden skal aktiveres',{exact:true})).toHaveCount(0);
});


test('mobile KDS shows connection errors rather than claiming there are no orders',async t=>{
  const {page}=await fixture(t,390,844,{kds:true,kitchenMode:true,fakeClock:true,dynamicTime:true,
    readStatus:503,orders:[]});
  await expect(page.getByText('Ordrer er ikke tilgængelige',{exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Ingen nye bestillinger',exact:true})).toHaveCount(0);
  await expect(page.getByRole('alert')).toBeVisible();
});

test('mobile new-order banner switches back to the Received tab from In progress',async t=>{
  const {page,state,errors}=await fixture(t,390,844,{kds:true,kitchenMode:true,fakeClock:true,dynamicTime:true,
    orders:[order('ORD-INITIAL'),order('ORD-COOK',{status:'In Progress'})]});
  const nav=page.getByRole('navigation',{name:'Køkkenstatus'});
  await nav.getByRole('button',{name:/I gang/}).click();
  await expect(page.getByRole('heading',{name:'I gang',exact:true})).toBeVisible();
  state.orders.push(order('ORD-PUSHED'));
  await page.evaluate(()=>window.__pushSend('change'));
  await expect(page.getByRole('button',{name:'Vis nye ordrer',exact:true})).toBeVisible();
  await expect(page.getByRole('article',{name:'Ordre ORD-PUSHED',exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Vis nye ordrer',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Nye bestillinger',exact:true})).toBeVisible();
  await expect(page.getByRole('article',{name:'Ordre ORD-PUSHED',exact:true})).toBeVisible();
  await expect(nav.getByRole('button',{name:/Nye bestillinger/})).toHaveAttribute('aria-current','page');
  assert.deepEqual(errors,[]);
});

 test('Test sound replaces an interrupted context and subsequent orders use the recovered engine', async t => {
 const {page,state}=await fixture(t,1024,768,{suspendedAudio:true});
 await page.getByText('Lydindstillinger · Til · 80%',{exact:true}).click();
 await page.evaluate(()=>{const c=window.__audioContexts[0];c.state='interrupted';c.stuck=true;});
 await page.getByRole('button',{name:'Test lyd',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>window.__audioStarts)).toBe(1);
 assert.equal(await page.evaluate(()=>window.__audioContexts.length),2);
 state.orders.push(order('AUDIO-NEW'));await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 await expect.poll(()=>page.evaluate(()=>window.__audioStarts)).toBe(2);
 });
 test('Test sound reports a stalled resume and zero volume instead of pretending playback succeeded', async t => {
 const {page}=await fixture(t,1024,768,{suspendedAudio:true});
 await page.getByText('Lydindstillinger · Til · 80%',{exact:true}).click();
 await page.evaluate(()=>window.__audioStuck=true);await page.getByRole('button',{name:'Test lyd',exact:true}).click();
 await expect(page.getByText('Lyden kunne ikke aktiveres. Tryk på “Test lyd” for at prøve igen.',{exact:true})).toBeVisible();
 await page.getByRole('slider',{name:'Lydstyrke'}).fill('0');await page.getByRole('button',{name:'Test lyd',exact:true}).click();
 await expect(page.getByText('Lydstyrken er 0 %. Skru op og tryk på Test lyd igen.',{exact:true})).toBeVisible();assert.equal(await page.evaluate(()=>window.__audioStarts),0);
 });

test('mobile menu separates navigation and settings; history date stays on the history screen', async t => {
  const {page,calls,errors}=await fixture(t,390,844,{kds:true,kitchenMode:true,fakeClock:true,dynamicTime:true});
  await page.getByRole('button',{name:'Åbn menu',exact:true}).click();
  const drawer=page.getByRole('dialog');
  await expect(drawer.getByRole('button',{name:'Aktive ordrer',exact:true})).toHaveAttribute('aria-current','page');
  await expect(drawer.getByRole('button',{name:'Lydindstillinger',exact:true})).not.toBeVisible();
  await expect(drawer.locator('input[type="date"]')).toHaveCount(0);
  await page.screenshot({path:'/tmp/kds-mobile-menu.png',animations:'disabled'});
  await drawer.getByRole('button',{name:'Indstillinger',exact:true}).click();
  await expect(drawer.getByRole('button',{name:'Lydindstillinger',exact:true})).toBeVisible();
  await expect(drawer.getByRole('switch',{name:'Gentag alarm ved nye ordrer'})).not.toBeChecked();
  await page.screenshot({path:'/tmp/kds-mobile-settings.png',animations:'disabled'});
  await drawer.getByRole('button',{name:'Lydindstillinger',exact:true}).click();
  await expect(drawer.getByRole('button',{name:'Test lyd',exact:true})).toBeVisible();
  await drawer.getByRole('button',{name:'Tilbage til menu',exact:true}).click();
  await expect(drawer.getByRole('button',{name:'Ordreindstillinger',exact:true})).toBeVisible();
  await drawer.getByRole('button',{name:'Tilbage til menu',exact:true}).click();
  await drawer.getByRole('button',{name:'Historik',exact:true}).click();
  await expect(page.getByLabel('Historikdato',{exact:true})).toHaveValue('2026-10-25');
  await expect(page.getByRole('button',{name:'Vis ordre ORD-HISTORY',exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'I dag',exact:true})).toBeVisible();
  await expect(page.getByRole('tab',{name:'Varer',exact:true})).toHaveCount(0);
  await page.screenshot({path:'/tmp/kds-mobile-history.png',animations:'disabled'});
  await page.getByLabel('Historikdato',{exact:true}).fill('2026-10-24');
  await expect.poll(()=>calls.filter(c=>c.kind==='read'&&c.query.view==='history').at(-1)?.query.dateFrom).toBe('2026-10-24');
  assert.equal(calls.filter(c=>c.kind==='read'&&c.query.view==='history').at(-1).query.dateTo,'2026-10-24');
  await page.getByRole('button',{name:'I dag',exact:true}).click();
  await expect(page.getByLabel('Historikdato',{exact:true})).toHaveValue('2026-10-25');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
});

test('optional repeating new-order alarm persists and stops after preparation starts',async t=>{
  const {page,state}=await fixture(t,390,844,{kds:true,kitchenMode:true,fakeClock:true,dynamicTime:true,orders:[order('ORD-NEW')]});
  await expect(page.getByRole('article',{name:'Ordre ORD-NEW',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Åbn menu',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Indstillinger',exact:true}).click();
  const repeat=page.getByRole('switch',{name:'Gentag alarm ved nye ordrer'});
  await repeat.check();
  assert.equal(await page.evaluate(()=>localStorage.getItem('orderfly.kds.repeatNewOrders')),'true');
  await page.getByRole('button',{name:'Luk menu',exact:true}).click();
  const before=await page.evaluate(()=>window.__audioStarts);
  await page.clock.runFor(31000);
  await expect.poll(()=>page.evaluate(()=>window.__audioStarts)).toBeGreaterThan(before);
  await page.getByRole('button',{name:'Start tilberedning',exact:true}).click();
  await expect.poll(()=>state.orders[0].status).toBe('In Progress');
  const after=await page.evaluate(()=>window.__audioStarts);
  await page.clock.runFor(61000);
  assert.equal(await page.evaluate(()=>window.__audioStarts),after,'no repeat after acknowledgement');
});


test('mobile manual mode can refresh an empty board without reopening settings',async t=>{
 const {page,state,calls}=await fixture(t,390,844,{kds:true,kitchenMode:true,manual:true,fakeClock:true,dynamicTime:true,orders:[]});
 const refresh=page.getByRole('button',{name:'Opdater',exact:true});
 await expect(refresh).toBeVisible();await expect(refresh).toBeEnabled();
 const count=calls.filter(c=>c.kind==='read').length;
 state.orders.push(order('ORD-ARRIVED'));
 await page.clock.runFor(61000);
 assert.equal(calls.filter(c=>c.kind==='read').length,count);
 await expect(page.getByRole('article',{name:'Ordre ORD-ARRIVED',exact:true})).toHaveCount(0);
 await refresh.click();
 await expect(page.getByRole('article',{name:'Ordre ORD-ARRIVED',exact:true})).toBeVisible();
 assert.ok(calls.filter(c=>c.kind==='read').length>count);
 assert.equal(await page.evaluate(()=>window.__pushConnections),0);
});


test('KDS defaults to manual reads, retains explicit opt-in and alerts on manual refresh',async t=>{
 const {page,state,calls}=await fixture(t,390,844,{kds:true,kitchenMode:true,defaultManual:true,fakeClock:true,dynamicTime:true,orders:[]});
 await expect(page.getByRole('button',{name:'Opdater',exact:true})).toBeEnabled();
 const before=calls.filter(c=>c.kind==='read').length;
 state.orders.push(order('ORD-MANUAL-NEW'));
 await page.clock.runFor(61000);
 assert.equal(calls.filter(c=>c.kind==='read').length,before);assert.equal(await page.evaluate(()=>window.__pushConnections),0);
 await page.getByRole('button',{name:'Opdater',exact:true}).click();
 await expect(page.getByRole('article',{name:'Ordre ORD-MANUAL-NEW',exact:true})).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>window.__audioStarts)).toBe(1);
 await page.getByRole('button',{name:'Åbn menu',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Indstillinger',exact:true}).click();await page.getByRole('button',{name:'Ordreindstillinger',exact:true}).click();
 await expect(page.getByLabel('Automatisk opdatering',{exact:true})).not.toBeChecked();
 await page.getByLabel('Automatisk opdatering',{exact:true}).check();
 assert.equal(await page.evaluate(()=>localStorage.getItem('orderfly.kds.automatic')),'true');
});

test('new order resumes the tested audio context after the device suspends it',async t=>{
 const {page,state}=await fixture(t,1024,768,{kds:true,kitchenMode:true,fakeClock:true,dynamicTime:true,orders:[]});
 await page.getByRole('button',{name:'Menu',exact:true}).click();await page.getByRole('button',{name:'Lydindstillinger',exact:true}).click();await page.getByRole('button',{name:'Test lyd',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>window.__audioStarts)).toBe(1);
 await page.evaluate(()=>{window.__audioContexts.at(-1).state='suspended';});
 state.orders.push(order('ORD-AUDIO-RESUME'));
 await page.evaluate(()=>window.__pushSend('change'));
 await expect.poll(()=>page.evaluate(()=>window.__audioStarts)).toBe(2);
 assert.equal(await page.evaluate(()=>window.__audioContexts.at(-1).state),'running');
 await page.evaluate(()=>window.__pushSend('change'));await page.clock.runFor(1000);
 assert.equal(await page.evaluate(()=>window.__audioStarts),2);
 await page.evaluate(()=>{window.__audioContexts.at(-1).state='suspended';window.__audioStuck=true;});
 state.orders.push(order('ORD-AUDIO-BLOCKED'));await page.evaluate(()=>window.__pushSend('change'));
 await expect(page.getByText('Der er kommet 2 nye ordrer',{exact:true})).toBeVisible();
 await page.clock.runFor(3001);
 await expect(page.getByRole('dialog').getByText('Lyden er sat på pause. Tryk på lydknappen for at aktivere den igen.',{exact:true})).toBeVisible();
 assert.equal(await page.evaluate(()=>window.__audioStarts),2);
});

test('KDS cards start collapsed and one reprint tap queues only a kitchen copy with safe retry',async t=>{
 const {page,state,calls}=await fixture(t,390,844,{kds:true,kitchenMode:true,orders:[order('ORD-NEW')]});
 const card=page.getByRole('article',{name:'Ordre ORD-NEW',exact:true});await expect(card).toBeVisible();
 await expect(card.getByText('2× Pizza Italiana',{exact:true})).toHaveCount(0);
 await card.locator('button[aria-expanded]').click();await expect(card.getByText('2× Pizza Italiana',{exact:true})).toBeVisible();
 assert.equal(calls.filter(c=>c.kind==='print').length,0);
 let dialogs=0;page.on('dialog',async dialog=>{dialogs++;await dialog.dismiss();});
 state.printUnavailable=true;await card.getByRole('button',{name:'Genprint',exact:true}).click();
 await expect(card.getByRole('alert')).toContainText('Genprint kunne ikke bekræftes');
 const first=calls.find(c=>c.kind==='print'&&c.method==='POST').body;
 assert.equal(first.kind,'kitchen');assert.equal(first.orderId,'ORD-NEW');assert.equal(first.printerId,'kitchen');
 state.printUnavailable=false;await card.getByRole('button',{name:'Genprint',exact:true}).click();
 await expect(card.getByRole('status')).toContainText('lagt i kø');
 assert.deepEqual(calls.filter(c=>c.kind==='print'&&c.method==='POST').map(c=>c.body.requestId),[first.requestId,first.requestId]);
 assert.equal(dialogs,0);await expect(page.getByRole('combobox',{name:'Printer til genprint'})).toHaveCount(0);
});

test('history reprint is direct kitchen output and missing printers cannot send a job',async t=>{
 const {page,state,calls}=await fixture(t,1024,768,{kds:true,kitchenMode:true,orders:[order('ORD-DONE',{status:'Completed'})]});
 await page.getByRole('button',{name:'Historik',exact:true}).click();
 await page.getByRole('button',{name:'Genprint ordre ORD-DONE',exact:true}).click();
 await expect(page.getByText('Genprint er lagt i kø. Afventer printeren.',{exact:true})).toBeVisible();
 assert.equal(calls.find(c=>c.kind==='print'&&c.method==='POST').body.kind,'kitchen');
 await expect(page.getByRole('article',{name:'Ordre ORD-DONE',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Genprint ordre ORD-DONE',exact:true}).click();
 await expect(page.getByText('Printeren har meldt bonen udskrevet.',{exact:true})).toBeVisible();
 state.printPrinters=[];
 await page.getByRole('button',{name:'Genprint ordre ORD-DONE',exact:true}).click();
 await expect(page.getByText('Ingen printer er klar til genprint på denne lokation. Kontakt din administrator.',{exact:true})).toBeVisible();
 assert.equal(calls.filter(c=>c.kind==='print'&&c.method==='POST').length,1);
});

test('kitchen reprint selects an Epson Server Direct Print printer and ignores printers without server-polled output',async t=>{
 const {page,state,calls}=await fixture(t,1024,768,{kds:true,kitchenMode:true,orders:[order('ORD-DONE',{status:'Completed'})]});
 const printer=(id,manufacturer,transport)=>({configuration:{id,name:id,brandId:'brand-a',locationId:'loc-a',state:'active',manufacturer,transport},revision:1,connection:{connected:true,endpoint:'live'}});
 state.printPrinters=[printer('epson','epson','epson-sdp'),printer('mqtt','star','cloudprnt-mqtt')];
 await page.getByRole('button',{name:'Historik',exact:true}).click();
 await page.getByRole('button',{name:'Genprint ordre ORD-DONE',exact:true}).click();
 await expect(page.getByText('Genprint er lagt i kø. Afventer printeren.',{exact:true})).toBeVisible();
 assert.equal(calls.find(c=>c.kind==='print'&&c.method==='POST').body.printerId,'epson');
});

test('uncertain kitchen reprint retains its UUID across history tablet rotation',async t=>{
 const {page,state,calls}=await fixture(t,1024,768,{kds:true,kitchenMode:true,printUnavailable:true,orders:[order('ORD-ROTATE',{status:'Completed'})]});
 await page.getByRole('button',{name:'Historik',exact:true}).click();
 await page.getByRole('button',{name:'Genprint ordre ORD-ROTATE',exact:true}).click();
 await expect(page.getByRole('alert')).toContainText('Genprint kunne ikke bekræftes');
 const first=calls.find(c=>c.kind==='print'&&c.method==='POST').body;
 await page.setViewportSize({width:768,height:1024});
 state.printUnavailable=false;
 await page.getByRole('button',{name:'Genprint ordre ORD-ROTATE',exact:true}).click();
 await expect(page.getByText('Genprint er lagt i kø. Afventer printeren.',{exact:true})).toBeVisible();
 assert.deepEqual(calls.filter(c=>c.kind==='print'&&c.method==='POST').map(c=>c.body.requestId),[first.requestId,first.requestId]);
 await page.setViewportSize({width:1024,height:768});
 await page.getByRole('button',{name:'Genprint ordre ORD-ROTATE',exact:true}).click();
 await expect(page.getByText('Printeren har meldt bonen udskrevet.',{exact:true})).toBeVisible();
 assert.equal(calls.filter(c=>c.kind==='print'&&c.method==='POST').length,2);
});


test('iPad media element plays real WAV after Test and a new order without another gesture',async t=>{
 const {page,state}=await fixture(t,1024,768,{kds:true,kitchenMode:true,mediaAudio:true,orders:[]});
 await page.getByRole('button',{name:'Menu',exact:true}).click();await page.getByRole('button',{name:'Lydindstillinger',exact:true}).click();await page.getByRole('button',{name:'Test lyd',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>window.__mediaPlayers[0]?.currentTime)).toBeGreaterThan(0.1);
 assert.equal(await page.evaluate(()=>window.__mediaPlayers[0].duration),3.6);
 await expect.poll(()=>page.evaluate(()=>window.__mediaPlayers[0].ended),{timeout:6000}).toBe(true);
 state.orders.push(order('ORD-MEDIA'));await page.evaluate(()=>window.__pushSend('change'));
 await expect.poll(()=>page.evaluate(()=>window.__mediaPlays)).toBe(2);
 await expect.poll(()=>page.evaluate(()=>window.__mediaPlayers[0].currentTime)).toBeGreaterThan(0.1);
 assert.equal(await page.evaluate(()=>window.__mediaPlayers.length),1);
 assert.equal(await page.evaluate(()=>window.__audioContexts.length),0);
 await page.getByRole('button',{name:'Slå lyd fra',exact:true}).click();
 assert.equal(await page.evaluate(()=>window.__mediaPlayers[0].paused),true);
 state.orders.push(order('ORD-MEDIA-MUTED'));await page.evaluate(()=>window.__pushSend('change'));
 await expect(page.getByText('Der er kommet 2 nye ordrer',{exact:true})).toBeVisible();
 assert.equal(await page.evaluate(()=>window.__mediaPlays),2);
});

test('iPad delayed test uses real playback after ten seconds and reports blocked playback',async t=>{
 const {page}=await fixture(t,1024,768,{kds:true,kitchenMode:true,mediaAudio:true,orders:[]});
 await page.getByRole('button',{name:'Menu',exact:true}).click();await page.getByRole('button',{name:'Lydindstillinger',exact:true}).click();await page.getByRole('button',{name:'Test lyd',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>window.__mediaPlayers[0]?.ended),{timeout:6000}).toBe(true);
 await page.getByRole('button',{name:'Test ordrelyd om 10 sekunder',exact:true}).click();
 await expect(page.getByText('Lydtest om 10 sekunder. Vent uden at trykke igen.',{exact:true})).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>window.__mediaPlays),{timeout:12000}).toBe(2);
 await expect.poll(()=>page.evaluate(()=>window.__mediaPlayers[0].currentTime)).toBeGreaterThan(0.1);
 assert.equal(await page.evaluate(()=>window.__mediaPlayers.length),1);
 await page.evaluate(()=>{window.__blockMedia=true;});
 await page.getByRole('button',{name:'Test lyd',exact:true}).click();
 await expect(page.getByRole('dialog').getByText('Ordrelyden er blokeret på denne enhed. Tryk på Test lyd, og prøv den forsinkede lydtest.',{exact:true})).toBeVisible();
 assert.equal(await page.evaluate(()=>window.__mediaPlayers[0].paused),true);
});

test('iPad media volume is encoded in WAV and sound changes reuse the unlocked element',async t=>{
 const {page}=await fixture(t,1024,768,{kds:true,kitchenMode:true,mediaAudio:true,orders:[]});
 await page.getByRole('button',{name:'Menu',exact:true}).click();await page.getByRole('button',{name:'Lydindstillinger',exact:true}).click();await page.getByRole('button',{name:'Test lyd',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>window.__mediaPlayers[0]?.currentTime)).toBeGreaterThan(0.1);
 const peak=()=>page.evaluate(async()=>{const b=await(await fetch(window.__mediaPlayers[0].src)).arrayBuffer(),v=new DataView(b);let max=0;for(let i=44;i<b.byteLength;i+=2)max=Math.max(max,Math.abs(v.getInt16(i,true)));return max;});
 const loud=await peak();
 await page.getByLabel('Lydstyrke',{exact:true}).fill('40');await page.getByRole('button',{name:'Test lyd',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>window.__mediaPlayers[0].currentTime)).toBeGreaterThan(0.1);
 const quiet=await peak();assert.ok(Math.abs(loud/quiet-2)<0.01);
 await page.getByLabel('Vælg lyd',{exact:true}).selectOption('marimba');await page.getByRole('button',{name:'Test lyd',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>window.__mediaPlayers[0].currentTime)).toBeGreaterThan(0.1);
 assert.equal(await page.evaluate(()=>window.__mediaPlayers.length),1);
 await page.getByLabel('Lydstyrke',{exact:true}).fill('0');await page.getByRole('button',{name:'Test lyd',exact:true}).click();
 await expect(page.getByRole('dialog').getByText('Lydstyrken er 0 %. Skru op og tryk på Test lyd igen.',{exact:true})).toBeVisible();
 assert.equal(await page.evaluate(()=>window.__mediaPlayers[0].paused),true);
 assert.equal(await page.evaluate(()=>window.__mediaPlays),3);
});

test('KDS "Udsolgt i dag" marks and unmarks a product with the expected revision and a fresh request id', async t => {
  const {page,calls,errors}=await fixture(t,1024,768,{kds:true,kitchenMode:true});
  await page.getByRole('button',{name:'Menu',exact:true}).click();
  const drawer=page.getByRole('dialog');
  await drawer.getByRole('button',{name:'Udsolgt i dag',exact:true}).click();
  await expect(drawer.getByRole('heading',{name:'Pizza',exact:true})).toBeVisible();
  await expect(drawer.getByRole('heading',{name:'Drikke',exact:true})).toBeVisible();
  assert.deepEqual(calls.find(c=>c.kind==='sold-out-read'),{kind:'sold-out-read',path:'/api/kds/orders/sold-out',query:{brandId:'brand-a',locationId:'loc-a'}});
  await drawer.getByRole('searchbox',{name:'Søg vare',exact:true}).fill('cola');
  await expect(drawer.getByRole('button',{name:'Udsolgt: Margherita',exact:true})).toHaveCount(0);
  await expect(drawer.getByRole('button',{name:'Udsolgt: Cola',exact:true})).toBeVisible();
  await drawer.getByRole('searchbox',{name:'Søg vare',exact:true}).fill('');
  await drawer.getByRole('button',{name:'Udsolgt: Margherita',exact:true}).click();
  await expect(drawer.getByRole('status').filter({hasText:'Margherita er markeret som udsolgt.'})).toBeVisible();
  await expect(drawer.getByText(/^Udsolgt til /)).toBeVisible();
  await expect(drawer.getByText('1 vare er udsolgt',{exact:true})).toBeVisible();
  const marked=calls.find(c=>c.kind==='sold-out').body;
  assert.deepEqual({...marked,requestId:undefined},{brandId:'brand-a',locationId:'loc-a',productId:'p1',soldOut:true,expectedRevision:0,requestId:undefined});
  assert.match(marked.requestId,/^[0-9a-f-]{36}$/);
  await drawer.getByRole('button',{name:'Tilbage til menu',exact:true}).click();
  await expect(drawer.getByRole('button',{name:'Udsolgt i dag',exact:true})).toContainText('1 vare er udsolgt');
  await drawer.getByRole('button',{name:'Udsolgt i dag',exact:true}).click();
  await drawer.getByRole('button',{name:'Tilgængelig igen: Margherita',exact:true}).click();
  await expect(drawer.getByRole('status').filter({hasText:'Margherita er tilgængelig igen.'})).toBeVisible();
  await expect(drawer.getByText('Ingen varer er udsolgt',{exact:true})).toBeVisible();
  const unmarked=calls.filter(c=>c.kind==='sold-out').at(-1).body;
  assert.equal(unmarked.soldOut,false);assert.equal(unmarked.expectedRevision,1);assert.notEqual(unmarked.requestId,marked.requestId);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
});

test('KDS "Udsolgt i dag" reloads after a concurrent change and the retry succeeds on the new revision', async t => {
  const {page,state,calls}=await fixture(t,390,844,{kds:true,kitchenMode:true,soldOutConflict:true});
  await page.getByRole('button',{name:'Åbn menu',exact:true}).click();
  const drawer=page.getByRole('dialog');
  await drawer.getByRole('button',{name:'Indstillinger',exact:true}).click();
  await drawer.getByRole('button',{name:'Udsolgt i dag',exact:true}).click();
  await drawer.getByRole('button',{name:'Udsolgt: Pepperoni',exact:true}).click();
  await expect(drawer.getByRole('status').filter({hasText:'Listen er lige blevet ændret'})).toBeVisible();
  await expect(drawer.getByRole('button',{name:'Tilgængelig igen: Cola',exact:true})).toBeVisible();
  assert.equal(calls.filter(c=>c.kind==='sold-out-read').length,2,'the conflict reloads the list');
  await drawer.getByRole('button',{name:'Udsolgt: Pepperoni',exact:true}).click();
  await expect(drawer.getByRole('button',{name:'Tilgængelig igen: Pepperoni',exact:true})).toBeVisible();
  assert.equal(calls.filter(c=>c.kind==='sold-out').at(-1).body.expectedRevision,1);
  assert.deepEqual(Object.keys(state.soldOut.items).sort(),['d1','p2']);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
});

test('"Udsolgt i dag" drops a pending answer from the previous location after a location switch', async t => {
  const {page}=await fixture(t);
  const lists={'loc-a':{products:[{id:'p1',name:'Margherita',categoryName:'Pizza'}],items:{},revision:7},'loc-b':{products:[{id:'d1',name:'Cola',categoryName:'Drikke'}],items:{},revision:2}};
  const posts=[];let releaseA;const heldA=new Promise(resolve=>{releaseA=resolve;});
  // Registered after the fixture, so it answers the sold-out route: per-location lists, and location A's mark is held back.
  await page.route(/\/api\/merchant\/orders\/sold-out(\?|$)/,async route=>{
    const req=route.request();
    if (req.method()==='GET') return route.fulfill({json:{success:true,...lists[new URL(req.url()).searchParams.get('locationId')]}});
    const body=req.postDataJSON();posts.push(body);
    if (body.locationId==='loc-a') {await heldA;return route.fulfill({json:{success:true,items:{p1:{until:Date.parse('2026-10-26T09:00:00.000Z'),markedAt:0,markedBy:'kds'}},revision:8}});}
    lists['loc-b'].items[body.productId]={until:Date.parse('2026-10-26T09:00:00.000Z'),markedAt:0,markedBy:'kds'};lists['loc-b'].revision++;
    return route.fulfill({json:{success:true,items:lists['loc-b'].items,revision:lists['loc-b'].revision}});
  });
  await page.getByText('Udsolgt i dag',{exact:true}).click();
  await page.getByRole('button',{name:'Udsolgt: Margherita',exact:true}).click();
  await expect.poll(()=>posts.length).toBe(1);
  await page.getByRole('combobox',{name:'Restaurant',exact:true}).selectOption('brand-b/loc-b');
  const cola=page.getByRole('button',{name:'Udsolgt: Cola',exact:true});
  if (!await cola.isVisible()) await page.getByText('Udsolgt i dag',{exact:true}).click();
  const answerA=page.waitForResponse(response=>response.request().method()==='POST'&&response.request().postDataJSON().locationId==='loc-a');
  try {await expect(cola).toBeEnabled();} finally {releaseA();}
  await answerA;
  await expect(page.getByText('Ingen varer er udsolgt',{exact:true})).toBeVisible();
  await cola.click();
  await expect(page.getByRole('status').filter({hasText:'Cola er markeret som udsolgt.'})).toBeVisible();
  assert.deepEqual(posts.map(post=>[post.locationId,post.expectedRevision]),[['loc-a',7],['loc-b',2]]);
  await expect(page.getByText('1 vare er udsolgt',{exact:true})).toBeVisible();
  await expect(page.getByText(/Margherita/)).toHaveCount(0);
});

test('"Udsolgt i dag" is hidden from staff who cannot edit, and merchant uses its own route', async t => {
  const viewer=await fixture(t,1024,768,{kds:true,kitchenMode:true,canEdit:false});
  await viewer.page.getByRole('button',{name:'Menu',exact:true}).click();
  await expect(viewer.page.getByRole('dialog').getByRole('button',{name:'Ordreindstillinger',exact:true})).toBeVisible();
  await expect(viewer.page.getByRole('dialog').getByRole('button',{name:'Udsolgt i dag',exact:true})).toHaveCount(0);
  assert.equal(viewer.calls.some(c=>c.kind==='sold-out-read'),false);
  const merchant=await fixture(t);
  await merchant.page.getByText('Udsolgt i dag',{exact:true}).click();
  await merchant.page.getByRole('button',{name:'Udsolgt: Cola',exact:true}).click();
  await expect(merchant.page.getByText('Udsolgt i dag · 1',{exact:true})).toBeVisible();
  assert.equal(merchant.calls.find(c=>c.kind==='sold-out').path,'/api/merchant/orders/sold-out');
});
