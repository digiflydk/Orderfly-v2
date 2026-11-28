const { test } = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { loadTs } = require('../helpers/load-ts.cjs');
const p = loadTs('src/lib/printing/epson-sdp.ts', { sharp: { default: sharp } });

const FORM = 'application/x-www-form-urlencoded';
const id = 'A'.repeat(28) + '_-';
const id2 = 'b'.repeat(30);
const form = fields => fields.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
const block = (jobId, response = '<response success="true" code="" status="251658262"/>', devid = '<devid>local_printer</devid>') =>
  `<ePOSPrint><Parameter>${devid}<printjobid>${jobId}</printjobid></Parameter><PrintResponse>${response}</PrintResponse></ePOSPrint>`;
const responseFile = (blocks, version = '2.00') => `<?xml version="1.0" encoding="utf-8"?>\n<PrintResponseInfo Version="${version}">${blocks.join('')}</PrintResponseInfo>`;
const setResponse = xml => form([['ConnectionType', 'SetResponse'], ['ID', 'kitchen'], ['ResponseFile', xml]]);
const rejects = (body, type = FORM) => assert.throws(() => p.parseEpsonSdpRequest(body, type),
  err => err instanceof p.EpsonSdpProtocolError && err.code === 'invalid_request' && err.message === 'invalid_request');

test('GetRequest parses to a frozen result without identification fields', () => {
  for (const type of [FORM, 'Application/X-WWW-Form-Urlencoded; charset=UTF-8', `${FORM};charset=utf-8`]) {
    const parsed = p.parseEpsonSdpRequest('ConnectionType=GetRequest&ID=local+printer&Name=TM-m30III', type);
    assert.deepEqual(parsed, { kind: 'get_request' });
    assert.equal(Object.isFrozen(parsed), true);
  }
});

test('unknown form fields are ignored', () => {
  assert.deepEqual(p.parseEpsonSdpRequest('ConnectionType=GetRequest&Firmware=1.0&Extra=%E2%9C%93', FORM), { kind: 'get_request' });
});

test('malformed, duplicated, oversize and mistyped forms are rejected without echoing input', () => {
  const tooMany = ['ConnectionType=GetRequest', ...Array.from({ length: 16 }, (_, i) => `x${i}=1`)].join('&');
  for (const body of ['', 'ConnectionType', '=GetRequest', 'ConnectionType=GetRequest&', 'ConnectionType=GetRequest&ConnectionType=GetRequest',
    'ConnectionType=GetRequest&ID=a&ID=b', 'ConnectionType=getrequest', 'ConnectionType=GetRequest%2', 'ConnectionType=GetRequest&ID=%FF',
    'ConnectionType=GetRequest&ID=%C3', 'ConnectionType=SetResponse', 'ConnectionType=Other', 'ID=x', tooMany,
    `ConnectionType=GetRequest&ID=${'a'.repeat(16_384)}`, 'ConnectionType=GetRequest&ResponseFile=', form([['ConnectionType', 'GetRequest'], ['ResponseFile', responseFile([block(id)])]])]) {
    rejects(body);
  }
  for (const type of ['text/plain', 'application/json', `${FORM}; charset=iso-8859-1`, `${FORM}x`, `${FORM}; charset=utf-8${' '.repeat(40)}`, '']) {
    rejects('ConnectionType=GetRequest', type);
  }
});

test('SetResponse maps success and failure codes per printjobid', () => {
  const parsed = p.parseEpsonSdpRequest(setResponse(responseFile([
    block(id),
    block(id2, "<response success='false' code='EPTR_REC_EMPTY' status='0' battery='0'></response>", ''),
  ])), FORM);
  assert.deepEqual(parsed, { kind: 'set_response', results: [
    { printJobId: id, outcome: 'confirmed', code: null },
    { printJobId: id2, outcome: 'reported_failure', code: 'EPTR_REC_EMPTY' },
  ] });
  assert.equal(Object.isFrozen(parsed) && Object.isFrozen(parsed.results) && Object.isFrozen(parsed.results[0]), true);
});

test('SetResponse tolerates whitespace, missing prolog and response namespace attributes', () => {
  const xml = `\n<PrintResponseInfo Version='2.00'>\n  <ePOSPrint>\n    <Parameter>\n      <printjobid>${id}</printjobid>\n      <devid>local_printer</devid>\n    </Parameter>\n    <PrintResponse>\n      <response xmlns="http://www.epson-pos.com/schemas/2011/03/epos-print" success="false" code="EPTR_COVER_OPEN" />\n    </PrintResponse>\n  </ePOSPrint>\n</PrintResponseInfo>\n`;
  const body = `ConnectionType=SetResponse&ResponseFile=${encodeURIComponent(xml).replace(/%20/g, '+')}`;
  assert.deepEqual(p.parseEpsonSdpRequest(body, FORM).results, [{ printJobId: id, outcome: 'reported_failure', code: 'EPTR_COVER_OPEN' }]);
});

test('invalid ResponseFile documents are rejected', () => {
  const eight = Array.from({ length: 8 }, (_, i) => block(String(i).repeat(30)));
  assert.equal(p.parseEpsonSdpRequest(setResponse(responseFile(eight)), FORM).results.length, 8);
  // Firmware may echo further simple parameters or a namespace; only ours are read.
  assert.equal(p.parseEpsonSdpRequest(setResponse(responseFile([block(id).replace('<Parameter>', '<Parameter><timeout>1</timeout>')])
    .replace('Version="2.00"', 'Version="2.00" xmlns="urn:x"')), FORM).results[0].printJobId, id);
  for (const xml of [
    '', responseFile([]), responseFile([...eight, block(id)]), responseFile([block(id), block(id)]),
    `<!DOCTYPE x [<!ENTITY e "x">]>${responseFile([block(id)])}`, responseFile([block(id), '<!-- c -->']),
    responseFile([block(id, '<response success="true" code="&e;"/>')]), responseFile([block('<![CDATA[x]]>')]),
    responseFile([block(id)], '1.00'), responseFile([block(id, undefined, '<devid>other_printer</devid>')]),
    responseFile([block(id, '<response code="EPTR_REC_EMPTY"/>')]), responseFile([block(id, '<response success="yes"/>')]),
    responseFile([block(id, '<response success="true" success="false"/>')]), responseFile([block(id, '<response success="false" code="lower"/>')]),
    responseFile([block(id, '<response success="true"/><response success="true"/>')]), responseFile([block(id, '<response success="true">x</response>')]),
    responseFile([block('short')]), responseFile([block(`${id}<devid>local_printer</devid>`, undefined, '')]),
    responseFile([block(id, undefined, '<devid>local_printer</devid><devid>local_printer</devid>')]),
    `${responseFile([block(id)])}<extra/>`, responseFile([block(id)]).replace('Version="2.00"', 'Version="2.00" Other="1"'),
    responseFile([block(id), 'text']), responseFile([block(id)]).replace('</PrintResponseInfo>', ''),
    responseFile([block(id), ' '.repeat(8192)]),
  ]) rejects(setResponse(xml));
});

const raster = (w, h, fill = 0) => Buffer.alloc(w / 8 * h, fill).toString('base64');

test('build emits the exact ePOS-Print request and validates input', () => {
  const image = { widthDots: 16, heightDots: 1, rasterBase64: Buffer.from([0x80, 0x01]).toString('base64') };
  assert.equal(p.buildEpsonSdpPrintRequest({ printJobId: id, image }),
    '<?xml version="1.0" encoding="utf-8"?>\n<PrintRequestInfo Version="2.00"><ePOSPrint><Parameter><devid>local_printer</devid><timeout>60000</timeout>'
    + `<printjobid>${id}</printjobid></Parameter><PrintData><epos-print xmlns="http://www.epson-pos.com/schemas/2011/03/epos-print">`
    + '<image width="16" height="1" color="color_1" mode="mono">gAE=</image><cut type="feed"/></epos-print></PrintData></ePOSPrint></PrintRequestInfo>');
  for (const input of [
    { printJobId: 'short', image }, { printJobId: `${id.slice(1)}<`, image }, { printJobId: null, image },
    { printJobId: id, image: { ...image, widthDots: 12, rasterBase64: raster(8, 1) } }, { printJobId: id, image: { ...image, widthDots: 584 } },
    { printJobId: id, image: { ...image, widthDots: 0 } }, { printJobId: id, image: { ...image, heightDots: 0 } },
    { printJobId: id, image: { widthDots: 8, heightDots: 8193, rasterBase64: raster(8, 8193) } },
    { printJobId: id, image: { ...image, rasterBase64: 'gAE' } }, { printJobId: id, image: { ...image, rasterBase64: 'gA E=' } },
    { printJobId: id, image: { ...image, rasterBase64: '' } }, { printJobId: id, image: { ...image, heightDots: 2 } },
    { printJobId: id, image: { ...image, rasterBase64: '_-8=' } }, { printJobId: id, image: { ...image, heightDots: 1.5 } },
  ]) assert.throws(() => p.buildEpsonSdpPrintRequest(input), p.EpsonSdpProtocolError);
});

test('new print job ids are 30-character base64url and unique', () => {
  const ids = new Set(Array.from({ length: 50 }, () => p.newEpsonSdpPrintJobId()));
  assert.equal(ids.size, 50);
  for (const value of ids) assert.match(value, p.EPSON_SDP_PRINT_JOB_ID);
});

async function pattern(width, rows) {
  const pixels = Buffer.alloc(width * rows.length, 255);
  rows.forEach((blacks, y) => { for (const x of blacks) pixels[y * width + x] = 0; });
  return sharp(pixels, { raw: { width, height: rows.length, channels: 1 } }).png().toBuffer();
}

test('PNG converts to MSB-first ePOS raster with 1 = black', async () => {
  const png = await pattern(576, [[0], [7, 8, 575], []]);
  const image = await p.pngToEposRaster(png, 576);
  assert.equal(Object.isFrozen(image), true);
  assert.deepEqual({ widthDots: image.widthDots, heightDots: image.heightDots }, { widthDots: 576, heightDots: 3 });
  const bytes = Buffer.from(image.rasterBase64, 'base64');
  const expected = Buffer.alloc(72 * 3);
  expected[0] = 0x80; expected[72] = 0x01; expected[73] = 0x80; expected[72 + 71] = 0x01;
  assert.deepEqual(bytes, expected);
  // Mid-grey threshold and transparent pixels flatten to white.
  const grey = await sharp({ create: { width: 384, height: 1, channels: 4, background: { r: 127, g: 127, b: 127, alpha: 1 } } }).png().toBuffer();
  assert.equal(Buffer.from((await p.pngToEposRaster(grey, 384)).rasterBase64, 'base64').every(b => b === 0xff), true);
  const clear = await sharp({ create: { width: 384, height: 1, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
  assert.equal(Buffer.from((await p.pngToEposRaster(clear, 384)).rasterBase64, 'base64').every(b => b === 0), true);
  assert.match(p.buildEpsonSdpPrintRequest({ printJobId: id, image }), new RegExp(`<image width="576" height="3" color="color_1" mode="mono">${image.rasterBase64.replace(/[+/]/g, '\\$&')}</image>`));
});

test('PNG conversion rejects wrong width, non-PNG, corrupt and oversize input', async () => {
  const png = await pattern(384, [[0]]);
  const jpeg = await sharp({ create: { width: 576, height: 1, channels: 3, background: '#fff' } }).jpeg().toBuffer();
  const tall = await sharp({ create: { width: 576, height: 8193, channels: 3, background: '#fff' } }).png().toBuffer();
  for (const [input, width] of [[png, 576], [png, 512], [jpeg, 576], [Buffer.from('not a png'), 576], [png.subarray(0, 20), 384], [tall, 576], ['png', 384]]) {
    await assert.rejects(p.pngToEposRaster(input, width), p.EpsonSdpProtocolError);
  }
});
