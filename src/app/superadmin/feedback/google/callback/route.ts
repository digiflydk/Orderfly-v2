import { cookies } from 'next/headers';
import { completeGoogleConnect, GOOGLE_STATE_COOKIE } from '@/lib/feedback/google-connection';
import { importGoogleReviews } from '@/lib/feedback/google-import';
export const runtime = 'nodejs';
// Google returns here after consent. Tokens stay server-side; the browser only sees a status code.
export async function GET(request: Request) {
  const url = new URL(request.url), jar = await cookies(), nonce = jar.get(GOOGLE_STATE_COOKIE)?.value || '';
  jar.delete(GOOGLE_STATE_COOKIE);
  let status = 'failed';
  try {
    const connected = await completeGoogleConnect(url.searchParams.get('state') || '', url.searchParams.get('code') || '', nonce);
    status = connected.count === 1 ? ((await importGoogleReviews(connected.brandId, connected.locationId)).ok ? 'imported' : 'connected') : connected.count ? 'choose' : 'no-locations';
  } catch (error) {
    if (error instanceof Error && error.message === 'GOOGLE_ACCESS') status = 'access';
  }
  return new Response(null, { status: 303, headers: { Location: `/superadmin/feedback/google?google=${status}`, 'Cache-Control': 'no-store' } });
}
