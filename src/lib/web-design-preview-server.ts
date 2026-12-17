import { websiteBookingStep, websiteBookingPath } from '@/lib/website-booking-routes';
import { insertWebsiteBooking } from '@/lib/website-booking-page';
import { insertWebsiteReviews } from '@/lib/website-reviews-section';
import { insertCampaignBanner, CAMPAIGN_IMAGES } from '@/lib/website-campaign-banner';
import { LIGHT_DESIGN_PUBLIC, LIGHT_FILES, isLightRoute, lightSource, lightPage } from '@/lib/website-light-design';
import { FROST_SOURCE, FROST_PAGES, FROST_ROUTES, FROST_IMAGES, FROST_URLS, frostPage } from '@/lib/website-frost-products';
import { encodeWebsiteResponse } from '@/lib/website-response-encoding';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import manifest from '../../preview/esmeralda/manifest.json';
import { resolveLegacyMpanelRedirect, MPANEL_HEADERS } from '@/lib/mpanel-host';
import discovery from '../../preview/esmeralda/production-discovery.json';
import variants from '../../preview/esmeralda/variants.json';
import { WEBSITE_NOT_FOUND_HTML } from '@/lib/website-not-found';
import { WEBSITE_REDIRECTS } from '@/lib/website-redirects';
import { isEsmeraldaPublicHost, esmeraldaPublicEnabled, esmeraldaCanonicalRedirect, esmeraldaPublicHeaders, ESMERALDA_UNAVAILABLE_HEADERS } from '@/lib/esmeralda-public-host';
import { isWebDesignPreviewHost, WEB_PREVIEW_HEADERS } from '@/lib/web-design-preview';

type Entry = { data: string; file: string; sha256: string; size: number };
const routes: Record<string, Omit<Entry, 'data'>> = manifest.routes;
const variantRoutes: Record<string, {sha256: string; size: number}> = variants.routes;
const mime: Record<string, string> = {html:'text/html; charset=utf-8', txt:'text/plain; charset=utf-8', js:'application/javascript; charset=utf-8', css:'text/css; charset=utf-8', json:'application/json', svg:'image/svg+xml', png:'image/png', jpg:'image/jpeg', jpeg:'image/jpeg', webp:'image/webp', avif:'image/avif', gif:'image/gif', ico:'image/x-icon', woff:'font/woff', woff2:'font/woff2', ttf:'font/ttf', otf:'font/otf'};
let payload: Promise<Record<string, Entry>> | undefined;
const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
function loadPayload() {
  return payload ??= Promise.all([0,1,2].map(index => readFile(join(process.cwd(), `preview/esmeralda/payload.json.gz.part-${String(index).padStart(3, '0')}`)))).then(parts => {
    const bytes = Buffer.concat(parts);
    if (sha(bytes) !== manifest.payload_sha256) throw new Error('Preview payload integrity mismatch');
    const entries = JSON.parse(gunzipSync(bytes, {maxOutputLength: 100 * 1024 * 1024}).toString('utf8')) as Record<string, Entry>;
    if (Object.keys(entries).length !== Object.keys(routes).length) throw new Error('Preview inventory mismatch');
    return entries;
  });
}
export async function webDesignPreviewResponse(request: Request): Promise<Response> {
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  const production = isEsmeraldaPublicHost(host);
  if (!production && !isWebDesignPreviewHost(host)) return new Response('Not found', {status:404});
  if (production && !esmeraldaPublicEnabled()) return new Response(request.method === 'HEAD' ? null : 'Website unavailable', {status:503, headers:ESMERALDA_UNAVAILABLE_HEADERS});
  const url = new URL(request.url);
  const headers = new Headers(production ? esmeraldaPublicHeaders(url.pathname) : WEB_PREVIEW_HEADERS);
  if (!['GET','HEAD'].includes(request.method)) {
    headers.set('Allow','GET, HEAD');
    return new Response('Method not allowed', {status:405, headers});
  }
  const bookingStep = websiteBookingStep(url.pathname);
  const path = bookingStep ? '/bordbooking' : url.pathname;
  if (bookingStep) {
    headers.set('Cache-Control', 'no-store');
    if (bookingStep > 1) headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }
  // Use the incoming handler URL without another parse/serialization of its query.
  // Next may already have normalized encoding; HTTP tests verify ordered decoded values.
  // The light design: always on the test host, on www.esmeraldapizza.dk once LIGHT_DESIGN_PUBLIC is set.
  const light = isLightRoute(path) && (!production || LIGHT_DESIGN_PUBLIC);
  const rawSearch = request.url.includes('?') ? request.url.slice(request.url.indexOf('?')).split('#')[0] : '';
  if (production) {
    const legacyTarget = resolveLegacyMpanelRedirect(path, rawSearch);
    if (legacyTarget) return new Response(null, {status:308, headers:{...MPANEL_HEADERS, Location:legacyTarget}});
    const target = esmeraldaCanonicalRedirect(url, host, request.headers.get('x-forwarded-proto'));
    if (target) { headers.set('Location', target); return new Response(null, {status:308, headers}); }
    if (path === '/robots.txt' || path === '/sitemap.xml') {
      const pagePaths = Object.entries(routes).filter(([,entry]) => entry.file.endsWith('.html')).map(([route]) => route).sort();
      const sitemapPaths = discovery.public_urls.map(value => new URL(value).pathname).sort();
      if (discovery.source_manifest_sha256 !== manifest.source_manifest_sha256 || JSON.stringify(pagePaths) !== JSON.stringify(sitemapPaths) || pagePaths.length !== 104) {
        return new Response(null, {status:503, headers:ESMERALDA_UNAVAILABLE_HEADERS});
      }
      const body = path === '/robots.txt'
        ? 'User-agent: *\nAllow: /\n' + ['mpanel','hr','finance-admin','kunder-admin','produktion-admin','admin-v2','bordbooking-admin','bordbooking-iframe'].map(route => `Disallow: /${route}\n`).join('') + 'Sitemap: https://www.esmeraldapizza.dk/sitemap.xml\n'
        : '<?xml version="1.0" encoding="utf-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + discovery.public_urls.filter(value => !Object.hasOwn(WEBSITE_REDIRECTS, new URL(value).pathname)).concat(FROST_URLS, LIGHT_DESIGN_PUBLIC ? ['https://www.esmeraldapizza.dk/anmeldelser'] : []).map(value => `<url><loc>${value}</loc></url>`).join('') + '</urlset>\n';
      headers.set('Content-Type', path === '/robots.txt' ? 'text/plain; charset=utf-8' : 'application/xml; charset=utf-8');
      headers.set('Content-Length', String(Buffer.byteLength(body)));
      return new Response(request.method === 'HEAD' ? null : body, {headers});
    }
  }
  if (bookingStep && url.pathname !== websiteBookingPath(bookingStep)) {
    headers.set('Location', websiteBookingPath(bookingStep) + rawSearch);
    return new Response(null, {status:308,headers});
  }
  if (path === '/_booking/flow.js') {
    const script = await readFile(join(process.cwd(), 'preview/esmeralda/adapters/website-booking.js'));
    headers.set('Content-Type', 'application/javascript; charset=utf-8');
    headers.set('Cache-Control', 'no-store');
    return new Response(request.method === 'HEAD' ? null : script, {headers});
  }
  // Restore the source-owned legacy handoff instead of serving its inert mount.
  // A relative Location keeps the preview host; omitting a fragment lets browsers
  // carry the original fragment forward. Keep encoded query bytes untouched.
  if (Object.hasOwn(WEBSITE_REDIRECTS, path)) {
    headers.set('Location', WEBSITE_REDIRECTS[path] + rawSearch);
    return new Response(null, {status:308, headers});
  }
  if (path === '/book-bord') {
    headers.set('Location', '/bordbooking' + rawSearch);
    return new Response(null, {status:307, headers});
  }
  if (path === '/_reviews/customer-reviews.json') {
    try {
      const {esmeraldaWebsiteReviews}=await import('@/lib/feedback/website-reviews');
      return Response.json({reviews:await esmeraldaWebsiteReviews()},{headers:{'Cache-Control':'no-store'}});
    } catch {return Response.json({reviews:[]},{status:503,headers:{'Cache-Control':'no-store'}});}
  }
  if(path === '/_reviews/rotation.js') {
    const script=await readFile(join(process.cwd(),'preview/esmeralda/adapters/website-reviews.js'));
    return new Response(request.method==='HEAD'?null:script,{headers:{'Content-Type':'application/javascript; charset=utf-8','Cache-Control':'public, max-age=300'}});
  }
  if ((!production || LIGHT_DESIGN_PUBLIC) && Object.hasOwn(LIGHT_FILES, path)) {
    const {file, type} = LIGHT_FILES[path];
    const bytes = await readFile(join(process.cwd(), 'preview/esmeralda/light', file));
    headers.set('Content-Type', type);
    headers.set('Content-Length', String(bytes.length));
    return new Response(request.method === 'HEAD' ? null : new Uint8Array(bytes), {headers});
  }
  const image = Object.hasOwn(CAMPAIGN_IMAGES, path) ? 'campaign/' + CAMPAIGN_IMAGES[path] : Object.hasOwn(FROST_IMAGES, path) ? 'frost/' + FROST_IMAGES[path] : '';
  if (image) {
    const bytes = await readFile(join(process.cwd(), 'preview/esmeralda', image));
    headers.set('Content-Type', 'image/webp');
    headers.set('Content-Length', String(bytes.length));
    return new Response(request.method === 'HEAD' ? null : new Uint8Array(bytes), {headers});
  }
  // Smaller dish-image variants beside the pinned payload (scripts/preview-image-variants.cjs).
  // Exact keys only, each file checked against its recorded hash before it is served.
  if (Object.hasOwn(variantRoutes, path)) {
    try {
      const expected = variantRoutes[path];
      const bytes = await readFile(join(process.cwd(), 'preview/esmeralda/variants', path.slice('/_assets/'.length)));
      if (bytes.length !== expected.size || sha(bytes) !== expected.sha256) throw new Error('Variant integrity mismatch');
      headers.set('Content-Type', 'image/avif');
      headers.set('Content-Length', String(bytes.length));
      return new Response(request.method === 'HEAD' ? null : new Uint8Array(bytes), {headers});
    } catch {
      return new Response(request.method === 'HEAD' ? null : 'Website unavailable', {status:503,headers:{...Object.fromEntries(headers),...ESMERALDA_UNAVAILABLE_HEADERS}});
    }
  }
  // Exact route keys only: no decoding, path joining, extension fallback or SPA fallback.
  // Unknown paths get a branded, noindex page with ways back into the site.
  const source = Object.hasOwn(FROST_PAGES, path) ? FROST_SOURCE : light ? lightSource(path) : path;
  if (!Object.hasOwn(routes,source)) {
    headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    headers.set('Content-Type', 'text/html; charset=utf-8');
    headers.set('Cache-Control', 'no-store');
    return new Response(request.method === 'HEAD' ? null : WEBSITE_NOT_FOUND_HTML, {status:404,headers});
  }
  try {
    const entry = (await loadPayload())[source];
    const expected = routes[source];
    let bytes = Buffer.from(entry.data,'base64');
    if (bytes.length !== expected.size || sha(bytes) !== expected.sha256) throw new Error('Preview entry integrity mismatch');
    if(path==='/bordbooking') bytes=Buffer.from(insertWebsiteBooking(bytes.toString('utf8')));
    if(FROST_ROUTES.has(path)) bytes=Buffer.from(frostPage(path,bytes.toString('utf8')));
    if(light) bytes=Buffer.from(lightPage(path,bytes.toString('utf8')));
    else if(path==='/') bytes=Buffer.from(insertWebsiteReviews(insertCampaignBanner(bytes.toString('utf8'))));
    headers.set('Content-Type', mime[expected.file.split('.').pop()!] ?? 'application/octet-stream');
    headers.set('Content-Length', String(bytes.length));
    const encoded = encodeWebsiteResponse(bytes, headers, request);
    return new Response(request.method === 'HEAD' ? null : encoded, {headers});
  } catch {
    return new Response(request.method === 'HEAD' ? null : 'Website unavailable', {status:503,headers:{...Object.fromEntries(headers),...ESMERALDA_UNAVAILABLE_HEADERS}});
  }
}
