import { randomBytes } from 'node:crypto';
import sharp from 'sharp';

/** Pure Epson Server Direct Print subset: no authentication, queue selection, persistence or I/O. */
export const EPSON_SDP_MAX_REQUEST_BYTES = 16_384;
const MAX_RESPONSE_FILE_BYTES = 8192;
const MAX_FIELDS = 16;
const MAX_BLOCKS = 8;
const MAX_HEIGHT = 8192;

export class EpsonSdpProtocolError extends Error {
  constructor(readonly code: 'invalid_request' = 'invalid_request') { super(code); }
}
const fail = (): never => { throw new EpsonSdpProtocolError(); };

/** Epson limits printjobid to 30 characters; 22 random bytes are exactly 30 base64url characters. */
export const EPSON_SDP_PRINT_JOB_ID = /^[A-Za-z0-9_-]{30}$/;
export function newEpsonSdpPrintJobId(): string {
  return randomBytes(22).toString('base64url');
}

export type EpsonSdpResult = { printJobId: string; outcome: 'confirmed' | 'reported_failure'; code: string | null };
export type EpsonSdpRequest = Readonly<{ kind: 'get_request' }>
  | Readonly<{ kind: 'set_response'; results: ReadonlyArray<Readonly<EpsonSdpResult>> }>;

const KNOWN_FIELDS = ['ConnectionType', 'ID', 'Name', 'ResponseFile'] as const;
type KnownField = typeof KNOWN_FIELDS[number];

function decodeFormComponent(value: string): string {
  if (/%(?![0-9a-fA-F]{2})/.test(value)) return fail();
  // decodeURIComponent rejects invalid UTF-8 byte sequences.
  try { return decodeURIComponent(value.replace(/\+/g, ' ')); } catch { return fail(); }
}

function parseForm(body: string): Partial<Record<KnownField, string>> {
  const parts = body.split('&');
  if (parts.length > MAX_FIELDS) return fail();
  const fields: Partial<Record<KnownField, string>> = {};
  for (const part of parts) {
    const separator = part.indexOf('=');
    if (separator < 1) return fail();
    const key = decodeFormComponent(part.slice(0, separator));
    const value = decodeFormComponent(part.slice(separator + 1));
    // Unknown keys are ignored: firmware versions may add identification fields.
    if (!(KNOWN_FIELDS as readonly string[]).includes(key)) continue;
    if (Object.hasOwn(fields, key)) return fail();
    fields[key as KnownField] = value;
  }
  return fields;
}

/** Sticky-regex reader over a bounded string; every pattern is linear, so no backtracking blowup. */
function reader(text: string) {
  let index = 0;
  return {
    next(pattern: RegExp): RegExpExecArray | null {
      pattern.lastIndex = index;
      const match = pattern.exec(text);
      if (match) index = pattern.lastIndex;
      return match;
    },
    take(pattern: RegExp): RegExpExecArray { return this.next(pattern) ?? fail(); },
  };
}

function parseResponseFile(xml: string): ReadonlyArray<Readonly<EpsonSdpResult>> {
  // No DTD, entities, CDATA or comments: nothing is expanded or skipped.
  if (Buffer.byteLength(xml, 'utf8') > MAX_RESPONSE_FILE_BYTES || xml.includes('<!')) return fail();
  const r = reader(xml);
  r.take(/\s*(?:<\?xml[^<>?]*\?>\s*)?<PrintResponseInfo\s+Version\s*=\s*(["'])2\.00\1(?:\s+xmlns(?::\w+)?\s*=\s*"[^"<]*")?\s*>/y);
  const results: Readonly<EpsonSdpResult>[] = [];
  while (r.next(/\s*<ePOSPrint>\s*<Parameter>/y)) {
    if (results.length === MAX_BLOCKS) return fail();
    const parameter: { devid?: string; printjobid?: string } = {};
    // Other simple parameters a firmware may echo (e.g. timeout) are ignored.
    for (let m; (m = r.next(/\s*<([A-Za-z]{1,32})>([^<]{0,64})<\/\1>/y));) {
      if (m[1] !== 'devid' && m[1] !== 'printjobid') continue;
      const name = m[1];
      if (parameter[name] !== undefined) return fail();
      parameter[name] = m[2];
    }
    r.take(/\s*<\/Parameter>\s*<PrintResponse>\s*<response/y);
    const attributes = new Map<string, string>();
    for (let m; (m = r.next(/\s+([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/y));) {
      if (attributes.has(m[1])) return fail();
      attributes.set(m[1], m[2] ?? m[3]);
    }
    r.take(/\s*(?:\/>|>\s*<\/response>)\s*<\/PrintResponse>\s*<\/ePOSPrint>/y);
    const { devid, printjobid } = parameter;
    const success = attributes.get('success');
    const code = attributes.get('code') ?? '';
    if (!printjobid || !EPSON_SDP_PRINT_JOB_ID.test(printjobid) || (devid !== undefined && devid !== 'local_printer')
      || (success !== 'true' && success !== 'false') || !/^[A-Z0-9_]{0,64}$/.test(code)
      || results.some(result => result.printJobId === printjobid)) return fail();
    results.push(Object.freeze({ printJobId: printjobid,
      outcome: success === 'true' ? 'confirmed' as const : 'reported_failure' as const, code: code || null }));
  }
  r.take(/\s*<\/PrintResponseInfo>\s*$/y);
  if (results.length === 0) return fail();
  return Object.freeze(results);
}

/** `ID`/`Name` identify the printer only; authorization is the caller's job and they are not returned. */
export function parseEpsonSdpRequest(body: string, contentType: string): EpsonSdpRequest {
  if (contentType.length > 64 || !/^application\/x-www-form-urlencoded(?:\s*;\s*charset=utf-8)?$/i.test(contentType)
    || Buffer.byteLength(body, 'utf8') > EPSON_SDP_MAX_REQUEST_BYTES) return fail();
  const { ConnectionType, ResponseFile } = parseForm(body);
  if (ConnectionType === 'GetRequest' && ResponseFile === undefined) return Object.freeze({ kind: 'get_request' as const });
  if (ConnectionType === 'SetResponse' && ResponseFile !== undefined) {
    return Object.freeze({ kind: 'set_response' as const, results: parseResponseFile(ResponseFile) });
  }
  return fail();
}

export type EposRaster = Readonly<{ widthDots: number; heightDots: number; rasterBase64: string }>;

function validRaster({ widthDots, heightDots, rasterBase64 }: EposRaster): boolean {
  if (!Number.isSafeInteger(widthDots) || widthDots < 8 || widthDots > 576 || widthDots % 8 !== 0
    || !Number.isSafeInteger(heightDots) || heightDots < 1 || heightDots > MAX_HEIGHT
    || typeof rasterBase64 !== 'string') return false;
  const bytes = Buffer.from(rasterBase64, 'base64');
  // Canonical round trip rejects whitespace, URL-safe alphabet and bad padding.
  return bytes.toString('base64') === rasterBase64 && bytes.length === widthDots / 8 * heightDots;
}

/** Caller sends this with `Content-Type: text/xml; charset=utf-8`. */
export function buildEpsonSdpPrintRequest(input: { printJobId: string; image: EposRaster }): string {
  const { printJobId, image } = input;
  if (typeof printJobId !== 'string' || !EPSON_SDP_PRINT_JOB_ID.test(printJobId) || !validRaster(image)) return fail();
  return '<?xml version="1.0" encoding="utf-8"?>\n'
    + '<PrintRequestInfo Version="2.00"><ePOSPrint><Parameter><devid>local_printer</devid><timeout>60000</timeout>'
    + `<printjobid>${printJobId}</printjobid></Parameter><PrintData>`
    + '<epos-print xmlns="http://www.epson-pos.com/schemas/2011/03/epos-print">'
    + `<image width="${image.widthDots}" height="${image.heightDots}" color="color_1" mode="mono">${image.rasterBase64}</image>`
    + '<cut type="feed"/></epos-print></PrintData></ePOSPrint></PrintRequestInfo>';
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** ePOS mono raster: 1 bit per dot, 1 = black, MSB first, rows of widthDots/8 bytes. */
export async function pngToEposRaster(png: Buffer, widthDots: 384 | 576): Promise<EposRaster> {
  if (!Buffer.isBuffer(png) || !png.subarray(0, 8).equals(PNG_SIGNATURE) || (widthDots !== 384 && widthDots !== 576)) return fail();
  let decoded: { data: Buffer; info: sharp.OutputInfo };
  try {
    decoded = await sharp(png, { limitInputPixels: 576 * MAX_HEIGHT }).flatten({ background: '#fff' })
      .greyscale().raw().toBuffer({ resolveWithObject: true });
  } catch { return fail(); }
  const { data, info } = decoded;
  if (info.channels !== 1 || info.width !== widthDots || info.height < 1 || info.height > MAX_HEIGHT) return fail();
  const rowBytes = widthDots / 8;
  const raster = Buffer.alloc(rowBytes * info.height);
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < widthDots; x++) {
      if (data[y * widthDots + x] < 128) raster[y * rowBytes + (x >> 3)] |= 0x80 >> (x & 7);
    }
  }
  return Object.freeze({ widthDots, heightDots: info.height, rasterBase64: raster.toString('base64') });
}
