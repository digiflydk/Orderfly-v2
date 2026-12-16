import { redirect } from 'next/navigation';
import Link from '@/components/superadmin/admin-link';
import { AccessDeniedPage } from '@/components/superadmin/access-denied-page';
import { getAdminDb } from '@/lib/firebase-admin';
import { orderflySession } from '@/lib/access/orderfly-session';
import { adminBrands } from '@/lib/loyalty/stamp-card/admin';
import { listGiftCards } from '@/lib/loyalty/gift-cards';
import { GiftCardAdmin, type GiftCardDraft } from './client-page';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const FIELDS = ['name', 'email', 'title', 'description', 'terms', 'validUntil', 'bookingUrl'] as const;

// Superadmin only. A link may prefill the form (?title=…&description=…), so a
// recurring gift card can be issued without retyping; nothing is sent until submitted.
export default async function GiftCardsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await orderflySession().catch(() => null);
  if (!session) redirect('/admin-login');
  if (!session.superuser) return <AccessDeniedPage />;
  const db = getAdminDb(), actor = { identity: session.identity, name: session.name };
  const brands = await adminBrands(db, actor, 'orderfly.stamp_cards:settings');
  const params = await searchParams, first = (key: string) => { const v = params[key]; return (Array.isArray(v) ? v[0] : v) || ''; };
  const brand = brands.find(item => item.brandId === first('brand')) || brands[0];
  const draft = Object.fromEntries(FIELDS.map(key => [key, first(key).slice(0, 1000)])) as GiftCardDraft;
  return <div className="space-y-6">
    <div><h1 className="text-2xl font-bold tracking-tight">Gavekort</h1>
      <p className="text-muted-foreground">Udsted et gavekort til en navngiven modtager. Det sendes på e-mail med en QR-kode, som personalet scanner i Kassevisningen.</p></div>
    <nav aria-label="Vælg brand" className="flex flex-wrap gap-2">{brands.map(item =>
      <Link key={item.brandId} href={`/superadmin/loyalty/gift-cards?brand=${encodeURIComponent(item.brandId)}`}
        aria-current={brand?.brandId === item.brandId ? 'page' : undefined}
        className={`rounded-md border px-3 py-2 text-sm ${brand?.brandId === item.brandId ? 'bg-primary text-primary-foreground' : 'bg-white'}`}>{item.brandName}</Link>)}</nav>
    {brand ? <GiftCardAdmin key={brand.brandId} brandId={brand.brandId} brandName={brand.brandName} draft={draft}
      initial={await listGiftCards(db, actor, brand.brandId)} /> : <p role="status">Vælg et tilgængeligt brand.</p>}
  </div>;
}
