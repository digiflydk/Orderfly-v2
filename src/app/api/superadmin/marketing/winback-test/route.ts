import { marketingAdminAuthorized } from '@/lib/marketing/auth';
import { sendWinbackTest } from '@/lib/marketing/winback-worker';
import { getOrigin } from '@/lib/url';
export const runtime = 'nodejs';
const errors: Record<string, string> = {
    winback_disabled: 'Win-back er ikke slået til for dette brand.',
    not_subscribed: 'Adressen skal være en tilmeldt kontakt i Omnisend.',
};
// Sends the six win-back test mails to one subscribed address (docs/marketing-winback.md).
export async function POST(request: Request) {
    if (!await marketingAdminAuthorized() || request.headers.get('origin') !== await getOrigin())
        return Response.json({ error: 'Verificeret administratorlogin er påkrævet.' }, { status: 403 });
    const data = await request.json().catch(() => null);
    if (!data || typeof data.brandId !== 'string' || !/^[a-zA-Z0-9_-]{1,160}$/.test(data.brandId) || typeof data.email !== 'string')
        return Response.json({ error: 'Ugyldig anmodning.' }, { status: 400 });
    try {
        await sendWinbackTest(data.brandId, data.email);
        return Response.json({ sent: 6 });
    }
    catch (error) {
        // MarketingError carries its code as the message.
        const code = error instanceof Error && Object.hasOwn(errors, error.message) ? error.message : '';
        return Response.json({ error: code ? errors[code] : 'Testmails kunne ikke sendes.' }, { status: code ? 400 : 502 });
    }
}
