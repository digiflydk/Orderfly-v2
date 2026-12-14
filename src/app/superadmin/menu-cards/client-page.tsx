'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, Plus, QrCode, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { AdminSelectField } from '@/components/superadmin/admin-select-field';
import { formatDKK } from '@/lib/catalog-display';
import { MAX_TRANSLATION_PRODUCTS, MENU_CARD_LIMITS, menuCardProductIds, type MenuCardInput, type MenuCardSection } from '@/lib/menu-card/schema';
import type { MenuCardEditor, MenuCardEditorProduct, MenuCardSuggestion } from '@/lib/menu-card/admin';
import { loadMenuCardEditorAction, saveMenuCardAction, saveProductTranslationsAction, suggestMenuCardTranslationsAction } from './actions';

export type MenuCardBrandChoice = { id: string; name: string; locations: Array<{ id: string; name: string }> };
type Notice = { error: boolean; text: string } | null;

const EMPTY_CARD: MenuCardInput = { published: false, coverProductId: null, sections: [] };
const DISCARD = 'Du har ændringer, som ikke er gemt. Vil du kassere dem?';
const newSectionId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const cardOf = (editor: MenuCardEditor | null): MenuCardInput | null => editor?.card ? { published: editor.card.published, coverProductId: editor.card.coverProductId, sections: editor.card.sections } : null;
const move = <T,>(list: T[], index: number, by: -1 | 1) => {
  const next = [...list], target = index + by;
  if (target < 0 || target >= list.length) return list;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
};
function missing(product: MenuCardEditorProduct) {
  return [
    ...(!product.en.productName || product.description && !product.en.description ? ['engelsk tekst'] : []),
    ...(!product.imageUrl ? ['billede'] : []),
    ...(product.menuCardPrice < product.price ? ['menukort-pris under afhentningspris'] : []),
  ];
}
const missingEnglish = (product: MenuCardEditorProduct) => !product.en.productName || !!product.description && !product.en.description;

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return <Button type="button" variant="outline" size="icon" aria-label={label} title={label} disabled={disabled} onClick={onClick}>{children}</Button>;
}

function ProductRow({ product, id, actions }: { product?: MenuCardEditorProduct; id: string; actions: React.ReactNode }) {
  return <li className="flex flex-wrap items-center gap-3 rounded-md border bg-background p-2">
    {product?.imageUrl ? <img src={product.imageUrl} alt="" width={40} height={40} className="h-10 w-10 rounded object-cover" /> : <span aria-hidden className="h-10 w-10 rounded bg-muted" />}
    <span className="min-w-0 flex-1">
      <span className="block font-medium">{product?.name || `Ukendt ret (${id})`}</span>
      {product && <span className="block text-xs text-muted-foreground">Afhentning {formatDKK(product.price)} · Menukort {formatDKK(product.menuCardPrice)}</span>}
    </span>
    {(!product || !product.visible) && <Badge variant="outline">Vises ikke</Badge>}
    <span className="flex gap-1">{actions}</span>
  </li>;
}

/** Edits one location's QR menu card. The server rechecks every permission, product and revision. */
export function MenuCardsClientPage({ brands }: { brands: MenuCardBrandChoice[] }) {
  const [brandId, setBrandId] = useState(brands[0]?.id ?? '');
  const brand = brands.find(b => b.id === brandId);
  const [locationId, setLocationId] = useState(brand?.locations[0]?.id ?? '');
  const [editor, setEditor] = useState<MenuCardEditor | null>(null);
  const [draft, setDraft] = useState<MenuCardInput | null>(null);
  const [suggestions, setSuggestions] = useState<Array<MenuCardSuggestion & { loaded: MenuCardEditorProduct['en'] }> | null>(null);
  const [newTitle, setNewTitle] = useState({ da: '', en: '' });
  const [categoryId, setCategoryId] = useState('');
  const [picker, setPicker] = useState<{ sectionId: string; search: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const request = useRef(0);

  const saved = cardOf(editor);
  const cardDirty = JSON.stringify(draft) !== JSON.stringify(saved), dirty = cardDirty || suggestions !== null;
  useEffect(() => {
    if (!dirty) return;
    let confirmed = false;
    const warn = (event: BeforeUnloadEvent) => { if (confirmed) return; event.preventDefault(); event.returnValue = ''; };
    // Client-side links (the admin sidebar) never fire beforeunload, so same-tab link clicks ask first, once.
    const leave = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.('a[href]');
      if (!(link instanceof HTMLAnchorElement) || link.target === '_blank' || link.hasAttribute('download') || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (window.confirm('Du har ændringer, der ikke er gemt. Vil du forlade siden og kassere dem?')) confirmed = true;
      else { event.preventDefault(); event.stopPropagation(); }
    };
    window.addEventListener('beforeunload', warn);
    document.addEventListener('click', leave, true);
    return () => { window.removeEventListener('beforeunload', warn); document.removeEventListener('click', leave, true); };
  }, [dirty]);

  const load = async (nextBrand: string, nextLocation: string) => {
    const current = ++request.current;
    setEditor(null); setDraft(null); setSuggestions(null); setPicker(null); setNotice(null);
    if (!nextBrand || !nextLocation) return;
    setBusy(true);
    try {
      const result = await loadMenuCardEditorAction({ brandId: nextBrand, locationId: nextLocation });
      if (current !== request.current) return;
      if (!result.ok) { setNotice({ error: true, text: result.error }); return; }
      setEditor(result.value); setDraft(cardOf(result.value));
    } catch { if (current === request.current) setNotice({ error: true, text: 'Menukortet kunne ikke hentes. Prøv igen.' }); }
    finally { if (current === request.current) setBusy(false); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load(brandId, locationId); }, []);
  const select = (nextBrand: string, nextLocation: string) => {
    if (dirty && !window.confirm(DISCARD)) return;
    setBrandId(nextBrand); setLocationId(nextLocation); void load(nextBrand, nextLocation);
  };

  const products = useMemo(() => new Map((editor?.products ?? []).map(p => [p.id, p])), [editor]);
  const onCard = useMemo(() => new Set(draft ? menuCardProductIds({ ...draft, coverProductId: null }) : []), [draft]);
  const cardProducts = [...onCard].flatMap(id => products.get(id) ? [products.get(id)!] : []);
  const canEdit = editor?.canEdit === true && !busy;
  const updateSections = (update: (sections: MenuCardSection[]) => MenuCardSection[]) => setDraft(card => card && { ...card, sections: update(card.sections) });
  const updateSection = (id: string, update: (section: MenuCardSection) => MenuCardSection) => updateSections(sections => sections.map(s => s.id === id ? update(s) : s));

  const addSection = () => {
    const da = newTitle.da.trim(), en = newTitle.en.trim();
    if (!da) return;
    updateSections(sections => [...sections, { id: newSectionId(), title: { da, ...(en ? { en } : {}) }, productIds: [] }]);
    setNewTitle({ da: '', en: '' });
  };
  const addCategory = () => {
    const category = editor?.categories.find(c => c.id === categoryId);
    if (!category) return;
    const productIds = (editor?.products ?? []).filter(p => p.visible && p.categoryId === category.id && !onCard.has(p.id)).map(p => p.id).slice(0, MENU_CARD_LIMITS.productsPerSection);
    updateSections(sections => [...sections, { id: newSectionId(), title: { da: category.name.slice(0, MENU_CARD_LIMITS.title) }, productIds }]);
    setCategoryId('');
  };

  const save = async () => {
    if (!editor || !draft || !canEdit) return;
    setBusy(true); setNotice(null);
    try {
      const result = await saveMenuCardAction({ brandId: editor.brandId, locationId: editor.locationId, revision: editor.card?.revision ?? 0, card: draft });
      if (!result.ok) { setNotice({ error: true, text: result.error }); return; }
      setEditor({ ...editor, card: { ...result.value, updatedAt: new Date().toISOString() } });
      setDraft({ published: result.value.published, coverProductId: result.value.coverProductId, sections: result.value.sections });
      setNotice({ error: false, text: 'Menukortet er gemt.' });
    } catch { setNotice({ error: true, text: 'Vi kunne ikke bekræfte, at menukortet blev gemt. Dine ændringer er stadig i formularen.' }); }
    finally { setBusy(false); }
  };
  const suggest = async () => {
    if (!editor) return;
    const productIds = cardProducts.filter(missingEnglish).map(p => p.id);
    setBusy(true); setNotice(null);
    try {
      const result = await suggestMenuCardTranslationsAction({ brandId: editor.brandId, locationId: editor.locationId, productIds: productIds.slice(0, MAX_TRANSLATION_PRODUCTS) });
      if (!result.ok) { setNotice({ error: true, text: result.error }); return; }
      // Existing approved English text is kept; only missing fields take the suggestion.
      setSuggestions(productIds.flatMap(id => {
        const product = products.get(id)!, suggestion = result.value.find(s => s.id === id);
        return suggestion ? [{ id, productName: product.en.productName || suggestion.productName, description: product.en.description || suggestion.description, loaded: product.en }] : [];
      }));
      if (!result.value.length) setNotice({ error: true, text: 'Der kom ingen forslag. Prøv igen eller skriv teksterne på produktarket.' });
    } catch { setNotice({ error: true, text: 'Oversættelsesforslagene kunne ikke laves. Prøv igen.' }); }
    finally { setBusy(false); }
  };
  const saveTranslations = async () => {
    if (!editor || !suggestions?.length) return;
    setBusy(true); setNotice(null);
    try {
      const result = await saveProductTranslationsAction({ brandId: editor.brandId, translations: suggestions });
      if (!result.ok) { setNotice({ error: true, text: result.error }); return; }
      const saved = new Map(result.value.map(row => [row.id, row]));
      setEditor({ ...editor, products: editor.products.map(p => saved.has(p.id) ? { ...p, en: { productName: saved.get(p.id)!.productName.trim(), description: saved.get(p.id)!.description.trim() } } : p) });
      setSuggestions(null);
      setNotice({ error: false, text: 'Oversættelserne er gemt på produkterne.' });
    } catch { setNotice({ error: true, text: 'Vi kunne ikke bekræfte, at oversættelserne blev gemt. Teksterne er stadig i tabellen.' }); }
    finally { setBusy(false); }
  };

  const qrHref = editor?.publicUrl && `/superadmin/qr-codes?${new URLSearchParams({ brandId: editor.brandId, locationId: editor.locationId, destination: editor.publicUrl, name: `QR-menukort ${editor.locationName}` })}`;
  const gaps = cardProducts.map(product => ({ product, missing: missing(product) })).filter(row => row.missing.length);
  const pickerResults = picker ? (editor?.products ?? []).filter(p => p.visible && !onCard.has(p.id) && p.name.toLocaleLowerCase('da').includes(picker.search.trim().toLocaleLowerCase('da'))).slice(0, 12) : [];

  return <div className="space-y-6">
    <header className="space-y-1">
      <h1 className="text-2xl font-bold">QR-menukort</h1>
      <p className="text-sm text-muted-foreground">Byg afdelingens menukort af retter fra produktkataloget. Gæsterne åbner det med en QR-kode på bordet.</p>
    </header>
    <div className="flex flex-wrap items-end gap-3">
      <AdminSelectField label="Brand" value={brandId} disabled={busy} onChange={event => { const next = brands.find(b => b.id === event.target.value); select(event.target.value, next?.locations[0]?.id ?? ''); }}>
        {brands.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
      </AdminSelectField>
      <AdminSelectField label="Afdeling" value={locationId} disabled={busy} onChange={event => select(brandId, event.target.value)}>
        {brand?.locations.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
      </AdminSelectField>
    </div>
    {!brands.length && <p>Du har ikke adgang til nogen aktive afdelinger.</p>}
    {notice && <p role={notice.error ? 'alert' : 'status'} className={notice.error ? 'rounded-md border border-destructive p-3 text-sm' : 'rounded-md border p-3 text-sm'}>{notice.text}</p>}
    {busy && !editor && <p role="status">Henter menukortet …</p>}

    {editor && !draft && <section className="space-y-3 rounded-lg border bg-white p-6 text-center">
      <h2 className="text-lg font-semibold">Intet menukort for denne afdeling endnu</h2>
      {editor.canEdit ? <Button type="button" onClick={() => setDraft(EMPTY_CARD)}><Plus /> Opret menukort</Button> : <p className="text-sm text-muted-foreground">Du kan se menukort, men ikke oprette dem.</p>}
    </section>}

    {editor && draft && <>
      <section aria-label="Opsætning" className="flex flex-wrap items-end gap-4 rounded-lg border bg-white p-4">
        <label className="flex items-center gap-2 text-sm font-medium">
          <Switch checked={draft.published} disabled={!canEdit} aria-label="Publicér menukortet" onCheckedChange={published => setDraft({ ...draft, published })} />
          {draft.published ? 'Publiceret' : 'Skjult for gæster'}
        </label>
        <AdminSelectField label="Ret på forsiden" value={draft.coverProductId ?? ''} disabled={!canEdit} onChange={event => setDraft({ ...draft, coverProductId: event.target.value || null })}>
          <option value="">Ingen</option>
          {cardProducts.filter(p => p.visible || p.id === draft.coverProductId).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </AdminSelectField>
        <span className="flex flex-1 flex-wrap justify-end gap-2">
          {editor.previewPath && <Button asChild variant="outline"><a href={editor.previewPath} target="_blank" rel="noopener noreferrer"><ExternalLink /> Åbn forhåndsvisning</a></Button>}
          {editor.canCreateQr && qrHref && <Button asChild variant="outline"><a href={qrHref}><QrCode /> Lav QR-kode</a></Button>}
          {editor.canEdit && <Button type="button" disabled={!canEdit || !cardDirty || draft.sections.some(s => !s.title.da.trim())} onClick={() => void save()}>Gem menukort</Button>}
        </span>
        {!editor.publicUrl && <p className="w-full text-sm text-muted-foreground">Brandet eller afdelingen mangler en webadresse, så der kan ikke vises et link.</p>}
      </section>

      <section aria-labelledby="menu-card-sections" className="space-y-4">
        <h2 id="menu-card-sections" className="text-lg font-semibold">Kategorier på kortet</h2>
        {!draft.sections.length && <p className="text-sm text-muted-foreground">Kortet har ingen kategorier endnu. Tilføj en kategori eller en hel kategori fra kataloget.</p>}
        {draft.sections.map((section, index) => <article key={section.id} aria-label={`Kategori ${section.title.da}`} className="space-y-3 rounded-lg border bg-white p-4">
          <div className="flex flex-wrap items-end gap-2">
            <label className="grid flex-1 gap-1 text-sm font-medium">Dansk titel<Input value={section.title.da} maxLength={MENU_CARD_LIMITS.title} disabled={!canEdit} onChange={event => updateSection(section.id, s => ({ ...s, title: { ...s.title, da: event.target.value } }))} /></label>
            <label className="grid flex-1 gap-1 text-sm font-medium">Engelsk titel<Input value={section.title.en ?? ''} maxLength={MENU_CARD_LIMITS.title} disabled={!canEdit} onChange={event => updateSection(section.id, s => ({ ...s, title: { da: s.title.da, ...(event.target.value ? { en: event.target.value } : {}) } }))} /></label>
            <IconButton label={`Flyt ${section.title.da} op`} disabled={!canEdit || index === 0} onClick={() => updateSections(s => move(s, index, -1))}><ArrowUp /></IconButton>
            <IconButton label={`Flyt ${section.title.da} ned`} disabled={!canEdit || index === draft.sections.length - 1} onClick={() => updateSections(s => move(s, index, 1))}><ArrowDown /></IconButton>
            <IconButton label={`Slet kategorien ${section.title.da}`} disabled={!canEdit} onClick={() => updateSections(s => s.filter(row => row.id !== section.id))}><Trash2 /></IconButton>
          </div>
          <ul className="space-y-2">
            {section.productIds.map((id, position) => <ProductRow key={id} id={id} product={products.get(id)} actions={<>
              <IconButton label={`Flyt ${products.get(id)?.name ?? id} op`} disabled={!canEdit || position === 0} onClick={() => updateSection(section.id, s => ({ ...s, productIds: move(s.productIds, position, -1) }))}><ArrowUp /></IconButton>
              <IconButton label={`Flyt ${products.get(id)?.name ?? id} ned`} disabled={!canEdit || position === section.productIds.length - 1} onClick={() => updateSection(section.id, s => ({ ...s, productIds: move(s.productIds, position, 1) }))}><ArrowDown /></IconButton>
              <IconButton label={`Fjern ${products.get(id)?.name ?? id}`} disabled={!canEdit} onClick={() => updateSection(section.id, s => ({ ...s, productIds: s.productIds.filter(p => p !== id) }))}><Trash2 /></IconButton>
            </>} />)}
          </ul>
          {editor.canEdit && (picker?.sectionId === section.id ? <div className="space-y-2 rounded-md border p-3">
            <label className="grid gap-1 text-sm font-medium">Søg efter ret<Input autoFocus value={picker.search} onChange={event => setPicker({ sectionId: section.id, search: event.target.value })} /></label>
            <ul className="space-y-2" aria-label="Retter du kan tilføje">
              {pickerResults.map(product => <ProductRow key={product.id} id={product.id} product={product} actions={<Button type="button" size="sm" disabled={!canEdit || section.productIds.length >= MENU_CARD_LIMITS.productsPerSection} aria-label={`Tilføj ${product.name}`} onClick={() => updateSection(section.id, s => ({ ...s, productIds: [...s.productIds, product.id] }))}>Tilføj</Button>} />)}
            </ul>
            {!pickerResults.length && <p className="text-sm text-muted-foreground">Ingen retter matcher, eller de står allerede på kortet.</p>}
            <Button type="button" variant="outline" onClick={() => setPicker(null)}>Luk</Button>
          </div> : <Button type="button" variant="outline" disabled={!canEdit} onClick={() => setPicker({ sectionId: section.id, search: '' })}><Plus /> Tilføj retter</Button>)}
        </article>)}
        {editor.canEdit && <div className="grid gap-4 rounded-lg border bg-white p-4 md:grid-cols-2">
          <div className="flex flex-wrap items-end gap-2">
            <label className="grid flex-1 gap-1 text-sm font-medium">Ny kategori (dansk)<Input value={newTitle.da} maxLength={MENU_CARD_LIMITS.title} onChange={event => setNewTitle({ ...newTitle, da: event.target.value })} /></label>
            <label className="grid flex-1 gap-1 text-sm font-medium">Engelsk titel (valgfri)<Input value={newTitle.en} maxLength={MENU_CARD_LIMITS.title} onChange={event => setNewTitle({ ...newTitle, en: event.target.value })} /></label>
            <Button type="button" disabled={!canEdit || !newTitle.da.trim() || draft.sections.length >= MENU_CARD_LIMITS.sections} onClick={addSection}><Plus /> Tilføj kategori</Button>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <AdminSelectField label="Kategori fra kataloget" value={categoryId} disabled={!canEdit} onChange={event => setCategoryId(event.target.value)}>
              <option value="">Vælg kategori</option>
              {editor.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </AdminSelectField>
            <Button type="button" disabled={!canEdit || !categoryId || draft.sections.length >= MENU_CARD_LIMITS.sections} onClick={addCategory}><Plus /> Tilføj hel kategori</Button>
          </div>
        </div>}
      </section>

      <section aria-labelledby="menu-card-gaps" className="space-y-3 rounded-lg border bg-white p-4">
        <h2 id="menu-card-gaps" className="text-lg font-semibold">Mangler</h2>
        {gaps.length ? <ul className="space-y-1 text-sm">{gaps.map(({ product, missing }) => <li key={product.id}><span className="font-medium">{product.name}</span>: {missing.join(', ')}</li>)}</ul>
          : <p className="text-sm text-muted-foreground">Alle retter på kortet har engelsk tekst, billede og en gyldig pris.</p>}
        {editor.canEdit && editor.canTranslate && cardProducts.some(missingEnglish) && !suggestions && <Button type="button" variant="outline" disabled={!canEdit} onClick={() => void suggest()}>Foreslå alle oversættelser</Button>}
        {suggestions && <div className="space-y-3">
          <p className="text-sm">Forslagene er ikke gemt. Ret teksterne og tryk “Gem oversættelser”. Tomme felter fjerner den engelske tekst.</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="text-left text-xs text-muted-foreground"><th className="p-2">Dansk</th><th className="p-2">Engelsk</th></tr></thead>
              <tbody>{suggestions.map((row, index) => { const product = products.get(row.id); return <tr key={row.id} className="border-t align-top">
                <td className="p-2"><span className="block font-medium">{product?.name}</span><span className="block text-muted-foreground">{product?.description}</span></td>
                <td className="space-y-2 p-2">
                  <Input aria-label={`Engelsk navn for ${product?.name}`} value={row.productName} maxLength={MENU_CARD_LIMITS.productName} disabled={busy} onChange={event => setSuggestions(suggestions.map((s, i) => i === index ? { ...s, productName: event.target.value } : s))} />
                  {(product?.description || row.description) && <textarea aria-label={`Engelsk beskrivelse for ${product?.name}`} className="min-h-20 w-full rounded-md border bg-background px-3 py-2 text-sm" value={row.description} maxLength={MENU_CARD_LIMITS.description} disabled={busy} onChange={event => setSuggestions(suggestions.map((s, i) => i === index ? { ...s, description: event.target.value } : s))} />}
                </td>
              </tr>; })}</tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={busy || !suggestions.length} onClick={() => void saveTranslations()}>Gem oversættelser</Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setSuggestions(null)}>Kassér forslag</Button>
          </div>
        </div>}
      </section>
    </>}
  </div>;
}
