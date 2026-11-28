import 'server-only';
import { createHash, createHmac } from 'node:crypto';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase-admin';
import { admitCloudPrntPoll } from './cloudprnt-poll-admission';
import { CloudPrntHttpAuthenticationError, verifyCloudPrntHttpDevice } from './cloudprnt-http-auth';
import { recordPrinterContact } from './connection-status';
import { EPSON_SDP_MAX_REQUEST_BYTES, EpsonSdpProtocolError, buildEpsonSdpPrintRequest, newEpsonSdpPrintJobId,
  parseEpsonSdpRequest, pngToEposRaster } from './epson-sdp';
import { OrdinaryPrintError, pollOrdinaryPrint, downloadOrdinaryPrint, recordOrdinaryPrintResult } from './ordinary-print-native';
import { OrdinaryOutputPolicyError } from './ordinary-output-policy';
import { pollManualPrint, downloadManualPrint, recordManualPrintResult } from './manual-print-native';
import { ManualPrintError } from './manual-print-schema';
import { SyntheticPilotJobError, pollSyntheticPilotJob, downloadSyntheticPilotJob,
  recordSyntheticPilotResult } from './synthetic-pilot-job';

const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const scopeSchema = z.object({ brandId: id, locationId: id, printerId: id }).strict();
const headers = { 'Cache-Control': 'no-store', Vary: 'Authorization' };
const empty = (status = 200, extra: Record<string, string> = {}) => new Response(null, { status, headers: { ...headers, ...extra } });

/** Epson's printjobid holds at most 30 characters, so the 43-character delivery
 * token is derived from it with the device's own Basic credential. Nothing secret
 * is stored, and only the authenticated printer can reproduce a token. */
const deliveryToken = (authorization: string, scope: z.infer<typeof scopeSchema>, printJobId: string) =>
  createHmac('sha256', authorization.replace(/^Basic +/i, '')).update(JSON.stringify(['orderfly-epson-sdp-v1',
    scope.brandId, scope.locationId, scope.printerId, printJobId])).digest('base64url');

async function body(request: Request) {
  const length = request.headers.get('content-length'), encoding = request.headers.get('content-encoding');
  if ((encoding !== null && encoding !== 'identity') || !request.body
    || (length !== null && (!/^(0|[1-9][0-9]{0,4})$/.test(length) || Number(length) > EPSON_SDP_MAX_REQUEST_BYTES))) {
    throw new EpsonSdpProtocolError();
  }
  // Enforce the bound while streaming: a chunked body has no Content-Length.
  const reader = request.body.getReader(), chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
      size += chunk.value.byteLength;
      if (size > EPSON_SDP_MAX_REQUEST_BYTES) { void reader.cancel().catch(() => undefined); throw new EpsonSdpProtocolError(); }
      chunks.push(chunk.value);
    }
  } finally { reader.releaseLock(); }
  if (length !== null && size !== Number(length)) throw new EpsonSdpProtocolError();
  return parseEpsonSdpRequest(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)), request.headers.get('content-type') ?? '');
}

async function offer(command: z.infer<typeof scopeSchema> & { authorization: string }, lane: 'live' | 'test') {
  const printJobId = newEpsonSdpPrintJobId(), token = deliveryToken(command.authorization, command, printJobId);
  const polled = lane === 'test'
    ? await pollSyntheticPilotJob({ ...command, ready: true, deliveryToken: token })
    : await pollManualPrint({ ...command, ready: true, deliveryToken: token })
      ?? await pollOrdinaryPrint({ ...command, ready: true, deliveryToken: token });
  if (!('jobReady' in polled) || !polled.jobReady) return null;
  if (polled.jobToken !== token) throw new OrdinaryPrintError('ordinary_print_unavailable');
  const job = lane === 'test'
    ? await downloadSyntheticPilotJob({ ...command, token, deliveryToken: token })
    : await downloadManualPrint({ ...command, token }) ?? await downloadOrdinaryPrint({ ...command, token });
  if (!('payload' in job) || !Buffer.isBuffer(job.payload) || job.contentType !== 'image/png'
    || job.sha256 !== createHash('sha256').update(job.payload).digest('hex')) throw new OrdinaryPrintError('ordinary_print_unavailable');
  // Epson support is 80 mm only: the shared layout renders 576 dots at 203 dpi.
  return buildEpsonSdpPrintRequest({ printJobId, image: await pngToEposRaster(job.payload, 576) });
}

/** Epson Server Direct Print. One form POST either asks for work (GetRequest; the
 * job travels in the response) or reports printed results (SetResponse). Path
 * identifiers select scope; only the fresh native credential authenticates it. */
export async function handleEpsonSdpHttp(request: Request, params: Promise<unknown>, lane: 'live' | 'test'): Promise<Response> {
  if (request.method !== 'POST') return empty(405, { Allow: 'POST' });
  const authorization = request.headers.get('authorization');
  const release = admitCloudPrntPoll(authorization);
  if (!release) return empty(429, { 'Retry-After': '5' });
  let kind: 'get_request' | 'set_response' | null = null;
  try {
    const scope = scopeSchema.safeParse(await params), url = new URL(request.url);
    if (!scope.success || url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) return empty(400);
    if (!authorization || authorization.length > 256 || !/^Basic +[A-Za-z0-9+/]{70}==$/i.test(authorization)) {
      return empty(401, { 'WWW-Authenticate': 'Basic realm="Orderfly Epson SDP", charset="UTF-8"' });
    }
    const parsed = await body(request), command = { ...scope.data, authorization };
    kind = parsed.kind;
    const db = getAdminDb();
    await db.runTransaction(async transaction => recordPrinterContact(transaction, db,
      await verifyCloudPrntHttpDevice({ db, transaction }, command), lane));
    const enabled = lane === 'test' ? process.env.ORDERFLY_PRINTER_PILOT_OUTPUT_ENABLED === 'true'
      : process.env.ORDERFLY_PRINTER_ORDER_TEST_OUTPUT_ENABLED === 'true';
    if (parsed.kind === 'get_request') {
      const xml = enabled ? await offer(command, lane) : null;
      return xml === null ? empty() : new Response(xml, { status: 200,
        headers: { ...headers, 'Content-Type': 'text/xml; charset=utf-8', 'X-Content-Type-Options': 'nosniff' } });
    }
    if (!enabled) return empty(409);
    for (const result of parsed.results) {
      const token = deliveryToken(authorization, scope.data, result.printJobId);
      if (lane === 'test') {
        await recordSyntheticPilotResult({ ...command, token, deliveryToken: token, outcome: result.outcome === 'confirmed' ? 'confirmed' : 'failed' });
      } else if (await recordManualPrintResult({ ...command, token, outcome: result.outcome }) === null) {
        await recordOrdinaryPrintResult({ ...command, token, outcome: result.outcome });
      }
    }
    return empty();
  } catch (error) {
    if (error instanceof EpsonSdpProtocolError) return empty(400);
    if (error instanceof CloudPrntHttpAuthenticationError) return error.code === 'device_unavailable' ? empty(503)
      : empty(401, { 'WWW-Authenticate': 'Basic realm="Orderfly Epson SDP", charset="UTF-8"' });
    // Missing output policy means no eligible work for a poll; results stay strict.
    if (error instanceof OrdinaryOutputPolicyError) return kind === 'get_request' ? empty() : empty(409);
    if (error instanceof OrdinaryPrintError || error instanceof ManualPrintError || error instanceof SyntheticPilotJobError) {
      return empty(/unavailable/.test(error.code) ? 503 : 409);
    }
    return empty(503);
  } finally { release(); }
}
