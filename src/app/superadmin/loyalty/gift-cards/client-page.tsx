'use client';

import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { listGiftCards } from '@/lib/loyalty/gift-cards';
import { issueGiftCardAction, resendGiftCardAction } from './actions';

export type GiftCardDraft = { name: string; email: string; title: string; description: string; terms: string; validUntil: string; bookingUrl: string };
type Row = Awaited<ReturnType<typeof listGiftCards>>[number];
const errors: Record<string, string> = {
  invalid_input: 'Kontrollér felterne. Sidste gyldighedsdag kan ikke ligge i fortiden.',
  forbidden: 'Kun platformens superadmin kan udstede gavekort.', unauthorized: 'Log ind igen for at fortsætte.',
  mail_configuration_required: 'Mailafsendelse er ikke sat op for dette brand.',
};
const mailLabels: Record<string, string> = { accepted: 'Sendt', pending: 'Afventer', failed: 'Fejlede', uncertain: 'Ukendt resultat' };
const day = (value: string) => new Intl.DateTimeFormat('da-DK', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value + 'T12:00:00Z'));
const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('');
const time = (value: number) => new Intl.DateTimeFormat('da-DK', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Copenhagen' }).format(new Date(value));

export function GiftCardAdmin({ brandId, brandName, draft, initial }: { brandId: string; brandName: string; draft: GiftCardDraft; initial: Row[] }) {
  const [rows, setRows] = useState(initial), [form, setForm] = useState(draft), [requestKey, setRequestKey] = useState(newKey);
  const [pending, start] = useTransition(), [error, setError] = useState(''), [message, setMessage] = useState('');
  const field = (key: keyof GiftCardDraft) => ({ id: `gift-${key}`, value: form[key], onChange: (e: { target: { value: string } }) => { setForm({ ...form, [key]: e.target.value }); setRequestKey(newKey()); } });
  function run(fn: () => Promise<{ ok: true; mailState: string; rows: Row[] } | { ok: false; error: string }>, success: (mailState: string) => string) {
    setError(''); setMessage('');
    start(async () => {
      try {
        const result = await fn();
        if (!result.ok) { setError(errors[result.error] || 'Handlingen kunne ikke gennemføres. Genindlæs siden og prøv igen.'); return; }
        setRows(result.rows);
        if (result.mailState === 'accepted') setMessage(success(result.mailState)); else setError('Gavekortet er oprettet, men mailen blev ikke sendt. Brug "Send igen" i listen.');
      } catch { setError('Handlingen kunne ikke gennemføres. Genindlæs siden og prøv igen.'); }
    });
  }
  // The key stays the same until the form changes or a card was created, so a retry after an
  // unknown result never creates a second card. The server keeps test and live requests apart.
  const issue = (test: boolean) => run(async () => {
    const result = await issueGiftCardAction({ brandId, ...form, test, requestKey });
    if (result.ok) setRequestKey(newKey());
    return result;
  },
    () => test ? `Testmail sendt til ${form.email}. Testgavekortet kan scannes, men ikke indløses.` : `Gavekortet er sendt til ${form.email}.`);
  return <div className="space-y-6" aria-busy={pending}>
    {error && <p role="alert" className="rounded-md border border-destructive p-3 text-sm text-destructive">{error}</p>}
    {message && <p role="status" className="rounded-md border p-3 text-sm">{message}</p>}
    <Card><CardHeader><CardTitle>Nyt gavekort · {brandName}</CardTitle></CardHeader><CardContent>
      <form className="grid gap-4 md:grid-cols-2" onSubmit={event => { event.preventDefault(); issue(false); }}>
        <div className="grid gap-1"><Label htmlFor="gift-name">Modtagerens navn</Label><Input {...field('name')} required maxLength={200} /></div>
        <div className="grid gap-1"><Label htmlFor="gift-email">Modtagerens e-mail</Label><Input {...field('email')} type="email" required maxLength={254} /></div>
        <div className="grid gap-1 md:col-span-2"><Label htmlFor="gift-title">Gavekortet dækker (overskrift)</Label><Input {...field('title')} required maxLength={120} placeholder="3 retter til 2 personer" /></div>
        <div className="grid gap-1 md:col-span-2"><Label htmlFor="gift-description">Indhold (én linje pr. punkt)</Label><Textarea {...field('description')} required maxLength={1000} rows={4} /></div>
        <div className="grid gap-1 md:col-span-2"><Label htmlFor="gift-terms">Betingelser (én linje pr. punkt)</Label><Textarea {...field('terms')} required maxLength={1000} rows={3} /></div>
        <div className="grid gap-1"><Label htmlFor="gift-validUntil">Gyldigt til og med</Label><Input {...field('validUntil')} type="date" required /></div>
        <div className="grid gap-1"><Label htmlFor="gift-bookingUrl">Link til bordbooking (valgfrit)</Label><Input {...field('bookingUrl')} type="url" maxLength={500} placeholder="https://" /></div>
        <div className="flex flex-wrap gap-2 md:col-span-2">
          <Button type="submit" disabled={pending}>{pending ? 'Sender…' : 'Udsted og send gavekort'}</Button>
          <Button type="button" variant="outline" disabled={pending} onClick={event => { const f = event.currentTarget.form; if (f?.reportValidity()) issue(true); }}>Send testmail</Button>
        </div>
        <p className="text-sm text-muted-foreground md:col-span-2">En testmail har [TEST] i emnet. Testgavekortet kan scannes i Kassevisningen, men aldrig indløses.</p>
      </form>
    </CardContent></Card>
    <Card><CardHeader><CardTitle>Udstedte gavekort</CardTitle></CardHeader><CardContent>
      {!rows.length ? <p className="text-sm text-muted-foreground">Ingen gavekort endnu.</p> :
        <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <thead className="border-b"><tr><th className="p-2">Modtager</th><th className="p-2">Kode · gavekort</th><th className="p-2">Gyldigt til</th><th className="p-2">Mail</th><th className="p-2">Status</th><th className="p-2"><span className="sr-only">Handling</span></th></tr></thead>
          <tbody>{rows.map(row => <tr key={row.id} className="border-b last:border-0">
            <td className="p-2"><span className="font-medium">{row.name}</span><br /><span className="text-muted-foreground">{row.email}</span></td>
            <td className="p-2"><span className="font-mono">{row.code}</span> · {row.title}{row.mode === 'test' && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs">Test</span>}</td>
            <td className="p-2">{day(row.validUntil)}</td>
            <td className="p-2">{mailLabels[row.mailState] || row.mailState}</td>
            <td className="p-2">{row.status === 'redeemed' && row.redeemedAt ? `Indløst ${time(row.redeemedAt)}` : 'Ikke indløst'}</td>
            <td className="p-2 text-right">{row.canResend && <Button size="sm" variant="outline" disabled={pending}
              onClick={() => run(() => resendGiftCardAction(brandId, row.id), () => `Mailen er sendt til ${row.email}.`)}>Send igen</Button>}</td>
          </tr>)}</tbody>
        </table></div>}
    </CardContent></Card>
  </div>;
}
