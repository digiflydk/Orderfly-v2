const { test } = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { moduleGraph } = require('../helpers/load-ts-graph.cjs');

const scope = { brandId: 'b1', locationId: 'l1', printerId: 'p1' };
const binding = { ...scope, printerRevision: 3, credentialRevision: 1 };
const root = 'locations/l1/printers/p1', sessionId = 's'.repeat(43);
const FORM = 'application/x-www-form-urlencoded';

// Real Epson route -> native synthetic pilot lane -> device auth; only Admin I/O is a fake.
function fixture() {
  const rows = new Map(), writes = [];
  const ref = p => ({ path: p, id: p.split('/').at(-1), collection: name => ({ doc: id => ref(`${p}/${name}/${id}`) }) });
  const db = { collection: name => ({ doc: id => ref(`${name}/${id}`) }), async runTransaction(fn) {
    const staged = new Map();
    const result = await fn({ async get(r) { return { id: r.id, exists: rows.has(r.path), data: () => structuredClone(rows.get(r.path)) }; },
      set(r, row) { staged.set(r.path, structuredClone(row)); } });
    for (const [p, row] of staged) { rows.set(p, row); writes.push(p); }
    return result;
  } };
  const load = moduleGraph({ 'server-only': {}, react: require('next/dist/compiled/react'), sharp: { default: sharp }, '@/lib/firebase-admin': { getAdminDb: () => db } });
  const draft = load('src/lib/printing/device-auth.ts').createPrinterDeviceCredentialDraft(binding), now = Date.now();
  const row = load('src/lib/printing/synthetic-pilot-job.ts').createSyntheticPilotJobRecord({ ...binding, sessionId,
    model: 'tm-m30iii', paperWidthMm: 80, createdAt: now, expiresAt: now + 600000 });
  rows.set('brands/b1', { status: 'active' }); rows.set('locations/l1', { brandId: 'b1' });
  rows.set(root, { schemaVersion: 1, revision: 3, deletedAt: null, configuration: { id: 'p1', brandId: 'b1', locationId: 'l1',
    name: 'Kitchen', manufacturer: 'epson', model: 'tm-m30iii', transport: 'epson-sdp', state: 'active', paperWidthMm: 80 } });
  rows.set(`${root}/deviceCredentials/current`, draft.record);
  rows.set(`${root}/pilotJobs/${sessionId}`, row);
  rows.set(`${root}/pilotState/current`, { schemaVersion: 1, sessionId });
  rows.set(`${root}/pilotQualifications/${sessionId}`, { schemaVersion: 1, ...binding, sessionId,
    nonceDigest: 'a'.repeat(64), actorId: 'firebase:operator', state: 'consumed', trust: 'supervised_operator',
    issuedAt: now, expiresAt: now + 600000, consumedAt: now, jobId: sessionId, contentDigest: row.content.sha256,
    outputAuthorized: false, dispatchAuthorized: false, activationAuthorized: false, physicalCompatibilityVerified: false });
  const routes = { test: load('src/app/api/epson-sdp-pilot/[brandId]/[locationId]/[printerId]/route.ts'),
    live: load('src/app/api/epson-sdp/[brandId]/[locationId]/[printerId]/route.ts') };
  const authorization = 'Basic ' + Buffer.from('orderfly:' + draft.secret).toString('base64');
  const post = (body, { lane = 'test', headers = {}, base = 'https://orderfly.test' } = {}) => routes[lane].POST(
    new Request(`${base}/api/${lane === 'test' ? 'epson-sdp-pilot' : 'epson-sdp'}/b1/l1/p1`, { method: 'POST',
      headers: { authorization, 'content-type': FORM, ...headers }, body }), { params: Promise.resolve(scope) });
  return { rows, writes, draft, authorization, row, routes, post, job: () => rows.get(`${root}/pilotJobs/${sessionId}`) };
}
const getRequest = 'ConnectionType=GetRequest&ID=local_printer';
const setResponse = (id, success = 'true', code = '') => 'ConnectionType=SetResponse&ID=local_printer&ResponseFile=' + encodeURIComponent(
  `<?xml version="1.0" encoding="utf-8"?><PrintResponseInfo Version="2.00"><ePOSPrint><Parameter><devid>local_printer</devid>`
  + `<printjobid>${id}</printjobid></Parameter><PrintResponse><response success="${success}" code="${code}" status="251658262"/>`
  + '</PrintResponse></ePOSPrint></PrintResponseInfo>');
function enabled(fn) { return async () => {
  const keys = ['ORDERFLY_PRINTER_PILOT_OUTPUT_ENABLED', 'ORDERFLY_PRINTER_CONFIG_WRITES_ENABLED'];
  const before = keys.map(k => process.env[k]); keys.forEach(k => process.env[k] = 'true');
  try { await fn(); } finally { keys.forEach((k, i) => before[i] === undefined ? delete process.env[k] : process.env[k] = before[i]); }
}; }
async function printJob(response) {
  assert.equal(response.status, 200); assert.equal(response.headers.get('content-type'), 'text/xml; charset=utf-8');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const xml = await response.text(), id = /<printjobid>([A-Za-z0-9_-]{30})<\/printjobid>/.exec(xml)?.[1];
  assert.ok(id); assert.match(xml, /<image width="576" height="\d+" color="color_1" mode="mono">[A-Za-z0-9+/=]+<\/image><cut type="feed"\/>/);
  return { id, xml };
}
const emptyOk = async response => { assert.equal(response.status, 200); assert.equal(await response.text(), ''); };

test('GetRequest delivers the frozen testbon once as an ePOS image; SetResponse confirms it', enabled(async () => {
  const f = fixture(), { id, xml } = await printJob(await f.post(getRequest));
  assert.equal(f.job().state, 'download_started');
  const height = Number(/height="(\d+)"/.exec(xml)[1]), raster = Buffer.from(/mode="mono">([^<]+)</.exec(xml)[1], 'base64');
  const png = await sharp(Buffer.from(f.row.content.payloadBase64, 'base64')).greyscale().raw().toBuffer({ resolveWithObject: true });
  assert.equal(png.info.height, height); assert.equal(raster.length, 72 * height);
  // Bit for pixel (x, y): 1 is black in ePOS raster, 0 is black in the PNG.
  for (const [x, y] of [[0, 0], [100, 20], [575, height - 1]]) {
    assert.equal((raster[y * 72 + (x >> 3)] >> (7 - (x & 7))) & 1, png.data[y * 576 + x] < 128 ? 1 : 0);
  }
  await emptyOk(await f.post(getRequest));
  await emptyOk(await f.post(setResponse(id)));
  const saved = structuredClone(f.job()); assert.equal(saved.state, 'confirmed');
  await emptyOk(await f.post(setResponse(id)));
  assert.deepEqual(f.job(), saved);
  await emptyOk(await f.post(getRequest));
  for (const secret of [f.draft.secret, f.authorization]) assert.equal(JSON.stringify([...f.rows]).includes(secret), false);
}));

test('a reported failure blocks; a foreign or contradictory result is refused', enabled(async () => {
  const f = fixture(), { id } = await printJob(await f.post(getRequest));
  assert.equal((await f.post(setResponse('x'.repeat(30)))).status, 409);
  assert.equal(f.job().state, 'download_started');
  await emptyOk(await f.post(setResponse(id, 'false', 'EPTR_REC_EMPTY')));
  assert.equal(f.job().state, 'failed');
  assert.equal((await f.post(setResponse(id))).status, 409);
  assert.equal(f.job().state, 'failed');
  await emptyOk(await f.post(getRequest));
}));

test('authentication, transport and request shape are enforced before any native write', enabled(async () => {
  const f = fixture();
  assert.equal((await f.post(getRequest, { headers: { authorization: 'Basic ' + Buffer.from('orderfly:' + 'x'.repeat(43)).toString('base64') } })).status, 401);
  const missing = await f.routes.test.POST(new Request('https://orderfly.test/api/epson-sdp-pilot/b1/l1/p1', { method: 'POST',
    headers: { 'content-type': FORM }, body: getRequest }), { params: Promise.resolve(scope) });
  assert.equal(missing.status, 401); assert.match(missing.headers.get('www-authenticate'), /^Basic /);
  assert.equal((await f.post(getRequest, { base: 'http://orderfly.test' })).status, 400);
  assert.equal((await f.post(getRequest, { headers: { 'content-type': 'application/json' } })).status, 400);
  assert.equal((await f.post('ConnectionType=Other')).status, 400);
  assert.equal((await f.post('x'.repeat(16_385))).status, 400);
  // A chunked body without Content-Length is cut off at the bound, not buffered whole.
  let pulled = 0;
  const stream = new ReadableStream({ pull(controller) { pulled++; controller.enqueue(new Uint8Array(4096).fill(97)); } });
  const chunked = await f.routes.test.POST(new Request('https://orderfly.test/api/epson-sdp-pilot/b1/l1/p1', { method: 'POST', duplex: 'half',
    headers: { authorization: f.authorization, 'content-type': FORM }, body: stream }), { params: Promise.resolve(scope) });
  assert.equal(chunked.status, 400); assert.ok(pulled <= 8);
  assert.equal((await f.routes.test.GET()).status, 405);
  assert.deepEqual(f.writes, []); assert.equal(f.job().state, 'queued');
}));

test('with output disabled a poll only records contact and a result is refused', async () => {
  const f = fixture();
  await emptyOk(await f.post(getRequest));
  await emptyOk(await f.post(getRequest, { lane: 'live' }));
  assert.equal((await f.post(setResponse('x'.repeat(30)), { lane: 'live' })).status, 409);
  assert.deepEqual([...new Set(f.writes)], [`${root}/connection/current`]);
  assert.equal(f.rows.get(`${root}/connection/current`).endpoint, 'live'); assert.equal(f.job().state, 'queued');
});
