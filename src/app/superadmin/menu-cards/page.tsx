import React from 'react';
import { redirect } from 'next/navigation';
import { SquarePen } from 'lucide-react';
import { AuthorityError } from '@/lib/access/authority';
import { readMenuCardOverview, type MenuCardOverviewRow } from '@/lib/menu-card/admin';
import { AccessDeniedPage } from '@/components/superadmin/access-denied-page';
import Link from '@/components/superadmin/admin-link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'QR-menukort', robots: { index: false, follow: false } };

const STATUS: Record<MenuCardOverviewRow['status'], { label: string; hint: string; variant: 'default' | 'secondary' | 'outline' }> = {
  published: { label: 'Udgivet', hint: 'Gæsterne kan åbne kortet med QR-koden.', variant: 'default' },
  draft: { label: 'Ikke udgivet', hint: 'QR-koden viser "siden findes ikke", indtil kortet udgives.', variant: 'secondary' },
  missing: { label: 'Ikke oprettet', hint: 'Der er intet menukort for afdelingen endnu.', variant: 'outline' },
};
const savedAt = (iso: string) => new Date(iso).toLocaleString('da-DK', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Copenhagen' });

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
  return <div className="space-y-4">
    <div>
      <h1 className="text-2xl font-bold tracking-tight">QR-menukort</h1>
      <p className="text-muted-foreground">Vælg en afdeling for at bygge dens menukort. Gæsterne åbner det med en QR-kode på bordet.</p>
    </div>
    <Card>
      <CardContent className="pt-6">
        <Table aria-label="Afdelinger">
          <TableHeader>
            <TableRow>
              <TableHead>Afdeling</TableHead>
              <TableHead>Brand</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Retter</TableHead>
              <TableHead>Sidst gemt</TableHead>
              <TableHead className="text-right">Handlinger</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(row => {
              const status = STATUS[row.status];
              return <TableRow key={`${row.brandId}/${row.locationId}`}>
                <TableCell className="font-medium">{row.locationName}</TableCell>
                <TableCell>{row.brandName}</TableCell>
                <TableCell className="min-w-56">
                  <Badge variant={status.variant} className="whitespace-nowrap">{status.label}</Badge>
                  <p className="mt-1 text-xs text-muted-foreground">{status.hint}</p>
                </TableCell>
                <TableCell>{row.status === 'missing' ? '–' : row.dishes}</TableCell>
                <TableCell className="whitespace-nowrap">{row.updatedAt ? savedAt(row.updatedAt) : '–'}</TableCell>
                <TableCell className="text-right">
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/superadmin/menu-cards/${encodeURIComponent(row.brandId)}/${encodeURIComponent(row.locationId)}`} aria-label={`Åbn menukortet for ${row.locationName}`}>
                      <SquarePen className="mr-2 h-4 w-4" />Åbn
                    </Link>
                  </Button>
                </TableCell>
              </TableRow>;
            })}
            {!rows.length && <TableRow>
              <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">Du har ikke adgang til nogen aktive afdelinger.</TableCell>
            </TableRow>}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  </div>;
}
