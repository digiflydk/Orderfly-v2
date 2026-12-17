'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import type { SoldOutItems } from '@/lib/sold-out';
import { useKdsLanguage } from './kds-language';

type Product = { id: string; name: string; categoryName: string };
type State = { products: Product[]; items: SoldOutItems; revision: number };

/** "Udsolgt i dag" for one location: loads while `active`, marks and unmarks with the expected revision. */
export function useSoldOut(endpoint: string, brandId: string | undefined, locationId: string | undefined, active: boolean) {
  const { t } = useKdsLanguage();
  const [state, setState] = useState<State | null>(null), [error, setError] = useState(''), [message, setMessage] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const latest = useRef(0), scope = useRef(0);
  const load = useCallback(async () => {
    if (!brandId || !locationId) return;
    const request = ++latest.current;
    try {
      const response = await fetch(`${endpoint}?${new URLSearchParams({ brandId, locationId })}`, { credentials: 'same-origin', cache: 'no-store' });
      const result = await response.json();
      if (request !== latest.current) return;
      if (!response.ok || !result.success) throw Error(result.message);
      setState({ products: result.products, items: result.items, revision: result.revision }); setError('');
    } catch (cause) { if (request === latest.current) setError(cause instanceof Error && cause.message ? cause.message : 'Udsolgt-listen kunne ikke hentes.'); }
  }, [endpoint, brandId, locationId]);
  useEffect(() => { scope.current++; latest.current++; setState(null); setError(''); setMessage(''); setBusy(null); }, [endpoint, brandId, locationId]);
  useEffect(() => { if (active) void load(); }, [active, load]);
  async function toggle(product: Product, soldOut: boolean) {
    if (busy || !state || !brandId || !locationId) return;
    // A response that arrives after a location switch belongs to the old location and is dropped.
    const generation = scope.current, sameScope = () => generation === scope.current;
    setBusy(product.id); setMessage('');
    try {
      const response = await fetch(endpoint, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brandId, locationId, productId: product.id, soldOut, expectedRevision: state.revision, requestId: crypto.randomUUID() }) });
      const result = await response.json();
      if (!sameScope()) return;
      if (response.status === 409) { await load(); throw Error(result.message); }
      if (!response.ok || !result.success) throw Error(result.message);
      latest.current++;
      setState(current => current && { ...current, items: result.items, revision: result.revision });
      setMessage(`${product.name} ${soldOut ? t('er markeret som udsolgt.') : t('er tilgængelig igen.')}`);
    } catch (cause) { if (sameScope()) setMessage(cause instanceof Error && cause.message ? cause.message : 'Ændringen er ikke bekræftet. Prøv igen.'); }
    finally { if (sameScope()) setBusy(null); }
  }
  return { state, error, message, busy, load, toggle, count: state ? Object.keys(state.items).length : 0 };
}

export function SoldOutPanel({ soldOut }: { soldOut: ReturnType<typeof useSoldOut> }) {
  const { t, language } = useKdsLanguage();
  const [search, setSearch] = useState('');
  const { state, error, message, busy, load, toggle, count } = soldOut;
  if (error && !state) return <div role="alert" className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-4"><p>{t(error)}</p>
    <button type="button" className="min-h-12 rounded-xl border bg-white px-4 font-medium" onClick={() => void load()}>{t('Prøv igen')}</button></div>;
  if (!state) return <p role="status" className="text-sm text-slate-500">{t('Indlæser…')}</p>;
  const query = search.trim().toLocaleLowerCase('da');
  const groups = new Map<string, Product[]>();
  for (const product of state.products) if (!query || product.name.toLocaleLowerCase('da').includes(query)) groups.set(product.categoryName, [...groups.get(product.categoryName) ?? [], product]);
  const until = (at: number) => new Date(at).toLocaleString(language === 'en' ? 'en-GB' : 'da-DK', { timeZone: 'Europe/Copenhagen', weekday: 'short', hour: '2-digit', minute: '2-digit' });
  return <div className="space-y-4">
    <p className="text-sm text-slate-600">{t('Markér en vare, når den er udsolgt. Kunderne kan ikke bestille den, før restauranten åbner igen.')}</p>
    <p className="font-semibold">{count ? `${count} ${count === 1 ? t('vare er udsolgt') : t('varer er udsolgt')}` : t('Ingen varer er udsolgt')}</p>
    <label className="flex min-h-12 items-center gap-2 rounded-xl border px-3"><Search aria-hidden="true" className="h-5 w-5 text-slate-500" />
      <input type="search" aria-label={t('Søg vare')} placeholder={t('Søg vare')} value={search} onChange={event => setSearch(event.target.value)} className="min-h-11 flex-1 bg-transparent text-base outline-none" /></label>
    {message && <p role="status" className="rounded-xl bg-slate-900 p-3 text-sm text-white">{t(message)}</p>}
    {!groups.size && <p className="text-sm text-slate-500">{state.products.length ? t('Ingen varer matcher søgningen.') : t('Lokationen har ingen varer til salg online.')}</p>}
    {[...groups].map(([category, products]) => <section key={category} aria-label={t(category)}>
      <h3 className="mb-2 text-base font-bold">{t(category)}</h3>
      <ul className="divide-y rounded-xl border">{products.map(product => { const item = state.items[product.id]; return <li key={product.id} className={`flex items-center gap-3 px-4 py-3 ${item ? 'bg-red-50' : ''}`}>
        <span className="min-w-0 flex-1"><span className="block font-semibold">{product.name}</span>
          {item && <span className="mt-1 block text-sm text-red-700">{t('Udsolgt til')} {until(item.until)}</span>}</span>
        <button type="button" aria-label={`${item ? t('Tilgængelig igen') : t('Udsolgt')}: ${product.name}`} disabled={!!busy}
          onClick={() => void toggle(product, !item)} className={`min-h-12 shrink-0 rounded-xl px-4 font-semibold disabled:opacity-50 ${item ? 'bg-slate-900 text-white' : 'border border-red-300 bg-white text-red-700'}`}>
          {busy === product.id ? t('Gemmer…') : item ? t('Tilgængelig igen') : t('Udsolgt')}</button>
      </li>; })}</ul>
    </section>)}
  </div>;
}
