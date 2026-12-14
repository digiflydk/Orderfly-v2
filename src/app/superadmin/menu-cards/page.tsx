import React from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { AuthorityError } from '@/lib/access/authority';
import { readMenuCardOverview, type MenuCardOverviewRow } from '@/lib/menu-card/admin';
import { AccessDeniedPage } from '@/components/superadmin/access-denied-page';
import { Badge } from '@/components/ui/badge';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'QR-menukort', robots: { index: false, follow: false } };

const STATUS: Record<MenuCardOverviewRow['status'], { label: string; hint: string; variant: 'default' | 'secondary' | 'outline' }> = {
  published: { label: 'Udgivet', hint: 'Gæsterne kan åbne kortet med QR-koden.', variant: 'default' },
  draft: { label: 'Ikke udgivet', hint: 'QR-koden viser "siden findes ikke", indtil kortet udgives.', variant: 'secondary' },
  missing: { label: 'Ikke oprettet', hint: 'Der er intet menukort for afdelingen endnu.', variant: 'outline' },
};

/** Dashboard: every location the user may view, with its menu-card status; a location opens its editor. */
export default async function MenuCardsPage() {
  let rows: MenuCardOverviewRow[];
  try {
    rows = await readMenuCardOverview();
  } catch (error) {
    if (error instanceof AuthorityError && error.status === 401) redirect('/admin-login');
    if (error instanceof AuthorityError && error.status === 403) return <AccessDeniedPage />;
    console.error('[menu-cards] Overview read failed', error);
    return <section role="alert" className="space-y-3 rounded-lg border p-4"><h1 className="text-xl font-semibold">QR-menukort er midlertidigt utilgængeligt</h1><p>Adgang eller data kunne ikke kontrolleres. Prøv at genindlæse siden senere.</p></section>;
  }
  return <div className="space-y-6">
    <header className="space-y-1">
      <h1 className="text-2xl font-bold">QR-menukort</h1>
      <p className="text-sm text-muted-foreground">Vælg en afdeling for at bygge dens menukort. Gæsterne åbner det med en QR-kode på bordet.</p>
    </header>
    {!rows.length && <p>Du har ikke adgang til nogen aktive afdelinger.</p>}
    <ul aria-label="Afdelinger" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {rows.map(row => {
        const status = STATUS[row.status];
        return <li key={`${row.brandId}/${row.locationId}`}>
          <Link href={`/superadmin/menu-cards/${encodeURIComponent(row.brandId)}/${encodeURIComponent(row.locationId)}`}
            className="flex h-full flex-col gap-2 rounded-lg border bg-white p-4 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="flex items-start justify-between gap-2">
              <span><span className="block text-xs text-muted-foreground">{row.brandName}</span><span className="block text-lg font-semibold">{row.locationName}</span></span>
              <Badge variant={status.variant}>{status.label}</Badge>
            </span>
            <span className="text-sm text-muted-foreground">{status.hint}</span>
            {row.status !== 'missing' && <span className="text-sm">{row.dishes} {row.dishes === 1 ? 'ret' : 'retter'}{row.updatedAt && ` · gemt ${new Date(row.updatedAt).toLocaleString('da-DK', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Copenhagen' })}`}</span>}
          </Link>
        </li>;
      })}
    </ul>
  </div>;
}
