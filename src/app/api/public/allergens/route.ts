import { getPublicAllergens } from '@/lib/server/public-allergens';
export const runtime = 'nodejs';
export async function GET() { try { return Response.json(await getPublicAllergens()); } catch { return Response.json({error: 'Unavailable'}, {status: 503}); } }
