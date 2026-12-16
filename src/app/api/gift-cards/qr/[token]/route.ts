import * as QRCode from 'qrcode';
import { GIFT_QR_PREFIX } from '@/lib/loyalty/gift-card-qr';

export const runtime = 'nodejs';

// The gift card e-mail's QR image. It only encodes the token in the URL (which
// the e-mail already holds), so it reads no data and reveals nothing else.
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9]{64}$/.test(token)) return new Response('Not found', { status: 404 });
  const png = await QRCode.toBuffer(GIFT_QR_PREFIX + token, { type: 'png', width: 480, margin: 2, errorCorrectionLevel: 'M' });
  return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=31536000, immutable', 'X-Robots-Tag': 'noindex' } });
}
