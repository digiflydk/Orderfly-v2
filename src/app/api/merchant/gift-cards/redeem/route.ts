import { merchantRoute } from '@/lib/loyalty/stamp-card/http';
import { giftRedeemSchema, redeemGiftCard } from '@/lib/loyalty/gift-cards';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function POST(request: Request) {
  return merchantRoute(request, giftRedeemSchema, redeemGiftCard);
}
