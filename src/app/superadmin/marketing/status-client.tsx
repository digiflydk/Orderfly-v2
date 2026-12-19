'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
type Job = {
    id: string;
    kind: 'contact' | 'paid_order';
    state: string;
    attempts: number;
    updatedAt: number;
    lastError: string | null;
};
const states: Record<string, string> = { pending: 'Afventer', dispatching: 'Sendes', synced: 'Synkroniseret', accepted: 'Accepteret', failed: 'Fejlet', uncertain: 'Ukendt leveringsstatus', suppressed: 'Afmeldt eller blokeret' };
const configurationErrors: Record<string, string> = {
    secret_unavailable: 'Serveren mangler ORDERFLY_OMNISEND_BRANDS. Tilføj brandets sikre nøgle og genstart den aktive revision.',
    invalid_mapping: 'ORDERFLY_OMNISEND_BRANDS har ugyldigt format eller mangler påkrævede felter.',
    duplicate_mapping: 'Omnisend-konfigurationen indeholder dublerede brand-ID’er.',
    brand_not_mapped: 'Dette Orderfly-brand mangler i Omnisend-konfigurationen.',
    brand_disabled: 'Omnisend er slået fra for dette brand i serverkonfigurationen.',
};
const stages: Record<string, string> = { 1: 'Gratis tiramisu (3 uger)', 2: '15 % (6 uger)', 3: '25 % (9 uger)' };
function WinbackCodes({ brandId }: { brandId: string }) {
    const [free, setFree] = useState<Record<string, number> | null>(null), [message, setMessage] = useState(''), [busy, setBusy] = useState(false), [email, setEmail] = useState('');
    async function call(init?: RequestInit, path = 'winback-codes') {
        setBusy(true);
        setMessage('');
        try {
            const response = await fetch(init ? `/api/superadmin/marketing/${path}` : `/api/superadmin/marketing/winback-codes?${new URLSearchParams({ brandId })}`, { cache: 'no-store', ...init }), data = await response.json();
            if (!response.ok)
                throw new Error(data.error || 'Koderne kunne ikke indlæses.');
            if (data.sent)
                setMessage(`${data.sent} testmails sendt til ${email}.`);
            else
                setFree(data.free);
            if (data.added !== undefined)
                setMessage(`${data.added} nye koder importeret.`);
        }
        catch (e) {
            setMessage(e instanceof Error ? e.message : 'Koderne kunne ikke indlæses.');
        }
        finally {
            setBusy(false);
        }
    }
    async function upload(file: File) {
        await call({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ brandId, csv: await file.text() }) });
    }
    return <section className="space-y-3"><h2 className="text-xl font-semibold">Win-back-rabatkoder</h2><p>Engangskoder fra Mealo. Hver kunde får sin egen kode i win-back-mailen. Importér Mealos kodeliste (CSV med code,tier); koder, der allerede findes, ændres ikke.</p>
    <div className="flex gap-3 items-end"><Button variant="outline" disabled={busy} onClick={() => call()}>Vis lager</Button><label>Kodeliste (CSV)<Input type="file" accept=".csv,text/csv" disabled={busy} onChange={e => { const file = e.target.files?.[0]; if (file) void upload(file); e.target.value = ''; }}/></label></div>
    <div className="flex gap-3 items-end"><label>Testmodtager (tilmeldt i Omnisend)<Input type="email" value={email} disabled={busy} onChange={e => setEmail(e.target.value)}/></label><Button variant="outline" disabled={busy || !email} onClick={() => call({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ brandId, email }) }, 'winback-test')}>Send 6 testmails</Button></div>
    {message && <p role="status">{message}</p>}
    {free && <ul className="text-sm">{Object.entries(stages).map(([stage, label]) => <li key={stage}>{label}: {free[stage] ?? 0} ledige koder</li>)}</ul>}
  </section>;
}
export function MarketingStatus() {
    const [brandId, setBrandId] = useState(''), [jobs, setJobs] = useState<Job[]>([]), [busy, setBusy] = useState(false), [error, setError] = useState(''), [configured, setConfigured] = useState<boolean | null>(null), [configurationError, setConfigurationError] = useState<string | null>(null);
    async function load() {
        setBusy(true);
        setError('');
        try {
            const response = await fetch(`/api/superadmin/marketing?${new URLSearchParams({ brandId })}`, { cache: 'no-store' }), data = await response.json();
            if (!response.ok)
                throw new Error(data.error || 'Status kunne ikke indlæses.');
            setJobs(data.jobs);
            setConfigured(data.configured);
            setConfigurationError(data.configurationError);
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'Status kunne ikke indlæses.');
        }
        finally {
            setBusy(false);
        }
    }
    async function retry(job: Job) {
        setBusy(true);
        try {
            const r = await fetch('/api/superadmin/marketing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ brandId, id: job.id, kind: job.kind }) });
            if (!r.ok || !(await r.json()).success)
                throw new Error();
            await load();
        }
        catch {
            setError('Genforsøget kunne ikke startes.');
        }
        finally {
            setBusy(false);
        }
    }
    return <div className="p-6 space-y-5"><h1 className="text-2xl font-bold">Nyhedsbrev og Omnisend</h1><p>Samtykke indsamles ved checkout. Synkronisering kører separat fra betalingen.</p>
    <form onSubmit={e => { e.preventDefault(); void load(); }} className="flex gap-3 max-w-lg"><label className="flex-1">Brand-ID<Input disabled={busy} value={brandId} onChange={e => { setBrandId(e.target.value); setJobs([]); setConfigured(null); }} required/></label><Button className="self-end" disabled={busy}>Vis status</Button></form>
    {error && <p role="alert">{error}</p>}{configured === false && <p role="alert">{configurationErrors[configurationError || ''] || 'Omnisend kræver serveropsætning for dette brand.'} Samtykker er gemt og afventer synkronisering.</p>}
    {configured && <WinbackCodes brandId={brandId}/>}
    <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th>Type</th><th>Reference</th><th>Status</th><th>Forsøg</th><th>Opdateret</th><th>Handling</th></tr></thead><tbody>{jobs.map(job => <tr key={`${job.kind}-${job.id}`} className="border-t"><td className="py-3">{job.kind === 'paid_order' ? 'Betalt ordre' : 'Samtykke'}</td><td>{job.id.slice(0, 12)}</td><td>{states[job.state] || job.state}{job.lastError && <p className="text-xs">{configurationErrors[job.lastError] || job.lastError}</p>}</td><td>{job.attempts}</td><td>{new Date(job.updatedAt).toLocaleString('da-DK')}</td><td>{configured && (job.state === 'failed' || job.state === 'pending' && !!job.lastError) && <Button variant="outline" disabled={busy} onClick={() => retry(job)}>Prøv igen</Button>}</td></tr>)}</tbody></table></div>
  </div>;
}
