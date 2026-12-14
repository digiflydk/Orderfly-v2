import React from 'react';
import { redirect } from 'next/navigation';
import { AuthorityError } from '@/lib/access/authority';
import { MenuCardError, readMenuCardEditor } from '@/lib/menu-card/admin';
import { AccessDeniedPage } from '@/components/superadmin/access-denied-page';
import { resolveParams } from '@/lib/next/resolve-props';
import { MenuCardEditorPage } from '../../client-page';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'QR-menukort', robots: { index: false, follow: false } };

/** One location's menu card, read on the server so the editor opens with its data. */
export default async function MenuCardEditorRoute({ params }: { params: Promise<{ brandId: string; locationId: string }> }) {
  const { brandId, locationId } = await resolveParams(params);
  let editor;
  try {
    editor = await readMenuCardEditor({ brandId, locationId });
  } catch (error) {
    if (error instanceof AuthorityError && error.status === 401) redirect('/admin-login');
    if (error instanceof AuthorityError) return <AccessDeniedPage />;
    const text = error instanceof MenuCardError ? error.message : 'Menukortet kunne ikke hentes. Prøv at genindlæse siden.';
    if (!(error instanceof MenuCardError)) console.error('[menu-cards] Editor read failed', error);
    return <section role="alert" className="space-y-3 rounded-lg border p-4"><h1 className="text-xl font-semibold">QR-menukort</h1><p>{text}</p><a className="underline" href="/superadmin/menu-cards">Tilbage til alle menukort</a></section>;
  }
  return <MenuCardEditorPage initial={editor} />;
}
