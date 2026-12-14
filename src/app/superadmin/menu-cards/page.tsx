import React from 'react';
import { redirect } from 'next/navigation';
import { AuthorityError } from '@/lib/access/authority';
import { nativeCatalog } from '@/lib/access/native-catalog';
import { MENU_CARD_PERMISSIONS } from '@/lib/menu-card/admin';
import { AccessDeniedPage } from '@/components/superadmin/access-denied-page';
import { MenuCardsClientPage } from './client-page';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'QR-menukort', robots: { index: false, follow: false } };

export default async function MenuCardsPage() {
  try {
    const catalog = await nativeCatalog(MENU_CARD_PERMISSIONS.view);
    const brands = catalog.brands.map(brand => ({ id: brand.id, name: brand.name,
      locations: catalog.locations.filter(location => location.brandId === brand.id && location.isActive).map(({ id, name }) => ({ id, name })) }))
      .filter(brand => brand.locations.length);
    return <MenuCardsClientPage brands={brands} />;
  } catch (error) {
    if (error instanceof AuthorityError && error.status === 401) redirect('/admin-login');
    if (error instanceof AuthorityError && error.status === 403) return <AccessDeniedPage />;
    return <section role="alert" className="space-y-3 rounded-lg border p-4"><h1 className="text-xl font-semibold">QR-menukort er midlertidigt utilgængeligt</h1><p>Adgang eller data kunne ikke kontrolleres. Prøv at genindlæse siden senere.</p></section>;
  }
}
