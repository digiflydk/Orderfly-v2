import { cookies } from 'next/headers';
import { completeGoogleConnect, GOOGLE_STATE_COOKIE } from '@/lib/feedback/google-connection';
import { importGoogleReviews } from '@/lib/feedback/google-import';
export const runtime = 'nodejs';
// Google returns here after consent. Tokens stay server-side; the browser only sees a status code.
export async function GET(request: Request) {
  const url = new URL(request.url), jar = await cookies(), nonce = jar.get(GOOGLE_STATE_COOKIE)?.value || '';
  jar.set(GOOGLE_STATE_COOKIE, '', { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 0 });
  let status = 'failed';
  try {
    const connected = await completeGoogleConnect(url.searchParams.get('state') || '', url.searchParams.get('code') || '', nonce);
    status = connected.count === 1 ? ((await importGoogleReviews(connected.brandId, connected.locationId)).ok ? 'imported' : 'connected') : connected.count ? 'choose' : 'no-locations';
  } catch (error) {
    // Before Google approves API access, calls fail with 403 or a zero quota (429).
    if (error instanceof Error && ['GOOGLE_ACCESS', 'GOOGLE_QUOTA'].includes(error.message)) status = 'access';
  }
  return new Response(null, { status: 303, headers: { Location: `/superadmin/feedback/google?google=${status}`, 'Cache-Control': 'no-store' } });
}
