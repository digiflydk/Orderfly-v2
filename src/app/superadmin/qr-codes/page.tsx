import React from 'react';
import { redirect } from 'next/navigation';
import { AuthorityError } from '@/lib/access/authority';
import { loadQrWorkspace } from '@/lib/qr/runtime';
import { AccessDeniedPage } from '@/components/superadmin/access-denied-page';
import { QrWorkspace } from './qr-workspace';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'QR-koder', robots: { index: false, follow: false } };

const prefillId = (value: unknown) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value) ? value : null;
const prefillText = (value: unknown, max: number) => typeof value === 'string' ? value.trim().slice(0, max) : '';

export default async function QrCodesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  try {
    const initial = await loadQrWorkspace(), query = await searchParams, brandId = prefillId(query.brandId);
    // Other modules (QR-menukort) link here to prefill the create form only; saving validates as usual.
    const prefill = brandId ? { brandId, locationId: prefillId(query.locationId), destination: prefillText(query.destination, 2048), name: prefillText(query.name, 120) } : undefined;
    return <QrWorkspace initial={initial} prefill={prefill} />;
  } catch (error) {
    if (error instanceof AuthorityError && error.status === 401) redirect('/admin-login');
    if (error instanceof AuthorityError && error.status === 403) return <AccessDeniedPage />;
    // No cached catalogue or privileged data is rendered on an auth/service
    // failure. Do not expose error text, credentials or provider internals.
    return <section role="alert" className="space-y-3 rounded-lg border p-4"><h1 className="text-xl font-semibold">QR-modulet er midlertidigt utilgængeligt</h1><p>Adgang eller data kunne ikke kontrolleres. Prøv at genindlæse siden senere.</p></section>;
  }
}
