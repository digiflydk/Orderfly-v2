import { handleEpsonSdpHttp } from '@/lib/printing/epson-sdp-http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ brandId: string; locationId: string; printerId: string }> };

/** Epson Server Direct Print (synthetic testbon pilot). Every exchange is a POST. */
export const POST = (request: Request, context: Context) => handleEpsonSdpHttp(request, context.params, 'test');
const notAllowed = () => new Response(null, { status: 405, headers: { Allow: 'POST', 'Cache-Control': 'no-store' } });
export { notAllowed as GET, notAllowed as DELETE, notAllowed as HEAD };
