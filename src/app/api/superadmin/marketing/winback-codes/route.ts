import { getAdminDb } from '@/lib/firebase-admin';
import { marketingAdminAuthorized } from '@/lib/marketing/auth';
import { codeStock, importCodes, parseCodes } from '@/lib/marketing/winback-codes';
import { winbackEnabled } from '@/lib/marketing/winback-rules';
import { getOrigin } from '@/lib/url';
const id = /^[a-zA-Z0-9_-]{1,160}$/;
const MAX_FILE = 200_000;
export const runtime = 'nodejs';
const denied = () => Response.json({ error: 'Verificeret administratorlogin er påkrævet.' }, { status: 403 });
const invalid = () => Response.json({ error: 'Ugyldig anmodning.' }, { status: 400 });
export async function GET(request: Request) {
    if (!await marketingAdminAuthorized())
        return denied();
    const brandId = new URL(request.url).searchParams.get('brandId') || '';
    if (!id.test(brandId))
        return invalid();
    return Response.json({ enabled: winbackEnabled(brandId), free: await codeStock(getAdminDb(), brandId) }, { headers: { 'Cache-Control': 'no-store' } });
}
export async function POST(request: Request) {
    if (!await marketingAdminAuthorized() || request.headers.get('origin') !== await getOrigin())
        return denied();
    const body = await request.text();
    if (body.length > MAX_FILE)
        return invalid();
    let data, rows;
    try {
        data = JSON.parse(body);
        if (!data || typeof data !== 'object' || typeof data.brandId !== 'string' || !id.test(data.brandId) || typeof data.csv !== 'string')
            return invalid();
        rows = parseCodes(data.csv);
    }
    catch {
        return Response.json({ error: 'Filen er ikke en gyldig kodeliste fra Mealo (code,tier).' }, { status: 400 });
    }
    const db = getAdminDb();
    const added = await importCodes(db, data.brandId, rows);
    return Response.json({ added, free: await codeStock(db, data.brandId) });
}
