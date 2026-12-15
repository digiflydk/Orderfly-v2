'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowLeft, ArrowUp, ExternalLink, Plus, QrCode, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { AdminSelectField } from '@/components/superadmin/admin-select-field';
import { formatDKK } from '@/lib/catalog-display';
import { MENU_CARD_LIMITS, menuCardComboIds, menuCardProductIds, type MenuCardInput, type MenuCardSection } from '@/lib/menu-card/schema';
import type { MenuCardEditor, MenuCardEditorCombo, MenuCardEditorProduct } from '@/lib/menu-card/admin';
import { saveMenuCardAction } from './actions';

type Notice = { error: boolean; text: string } | null;

type Item = MenuCardEditorProduct | MenuCardEditorCombo;
type ItemKey = 'productIds' | 'comboIds';

const EMPTY_CARD: MenuCardInput = { published: false, showImages: true, coverProductId: null, coverComboId: null, sections: [] };
const newSectionId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const cardOf = (card: MenuCardInput | null): MenuCardInput | null => card && { published: card.published, showImages: card.showImages, coverProductId: card.coverProductId, coverComboId: card.coverComboId, sections: card.sections };
const isProduct = (item: Item): item is MenuCardEditorProduct => 'menuCardPrice' in item;
/** Cover choice as one select value: a dish (`p:`) or a menu (`c:`). */
const coverValue = (card: MenuCardInput) => card.coverProductId ? `p:${card.coverProductId}` : card.coverComboId ? `c:${card.coverComboId}` : '';
const move = <T,>(list: T[], index: number, by: -1 | 1) => {
  const next = [...list], target = index + by;
  if (target < 0 || target >= list.length) return list;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
};
/** What a dish or menu lacks on this card; a photo only counts when the card shows photos. */
function missing(item: Item, showImages: boolean) {
  return [
    ...(showImages && !item.imageUrl ? ['billede'] : []),
    ...(isProduct(item) && item.menuCardPrice < item.price ? ['menukort-pris under afhentningspris'] : []),
  ];
}

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return <Button type="button" variant="outline" size="icon" aria-label={label} title={label} disabled={disabled} onClick={onClick}>{children}</Button>;
}

/** A dish or menu row; `unknown` names an id that is no longer in the catalogue. */
function ItemRow({ item, unknown, actions }: { item?: Item; unknown: string; actions: React.ReactNode }) {
  return <li className="flex flex-wrap items-center gap-3 rounded-md border bg-background p-2">
    {item?.imageUrl ? <img src={item.imageUrl} alt="" width={40} height={40} className="h-10 w-10 rounded object-cover" /> : <span aria-hidden className="h-10 w-10 rounded bg-muted" />}
    <span className="min-w-0 flex-1">
      <span className="block font-medium">{item?.name || unknown}</span>
      {item && <span className="block text-xs text-muted-foreground">Afhentning {formatDKK(item.price)}{isProduct(item) && ` · Menukort ${formatDKK(item.menuCardPrice)}`}</span>}
    </span>
    {(!item || !item.visible) && <Badge variant="outline">Vises ikke</Badge>}
    <span className="flex gap-1">{actions}</span>
  </li>;
}

/** Edits one location's QR menu card. The server rechecks every permission, product and revision. */
export function MenuCardEditorPage({ initial }: { initial: MenuCardEditor }) {
  const [editor, setEditor] = useState<MenuCardEditor>(initial);
  const [draft, setDraft] = useState<MenuCardInput | null>(() => cardOf(initial.card));
  const [newTitle, setNewTitle] = useState({ da: '', en: '' });
  const [categoryId, setCategoryId] = useState('');
  const [picker, setPicker] = useState<{ sectionId: string; key: ItemKey; search: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const saved = cardOf(editor.card);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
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

  const catalog = useMemo(() => ({
    productIds: new Map<string, Item>(editor.products.map(p => [p.id, p])),
    comboIds: new Map<string, Item>(editor.combos.map(c => [c.id, c])),
  }), [editor]);
  const onCard = useMemo(() => ({
    productIds: new Set(draft ? menuCardProductIds({ ...draft, coverProductId: null }) : []),
    comboIds: new Set(draft ? menuCardComboIds({ ...draft, coverComboId: null }) : []),
  }), [draft]);
  const cardProducts = editor.products.filter(p => onCard.productIds.has(p.id)), cardCombos = editor.combos.filter(c => onCard.comboIds.has(c.id));
  const canEdit = editor.canEdit && !busy;
  const updateSections = (update: (sections: MenuCardSection[]) => MenuCardSection[]) => setDraft(card => card && { ...card, sections: update(card.sections) });
  const updateSection = (id: string, update: (section: MenuCardSection) => MenuCardSection) => updateSections(sections => sections.map(s => s.id === id ? update(s) : s));

  const addSection = () => {
    const da = newTitle.da.trim(), en = newTitle.en.trim();
    if (!da) return;
    updateSections(sections => [...sections, { id: newSectionId(), title: { da, ...(en ? { en } : {}) }, productIds: [], comboIds: [] }]);
    setNewTitle({ da: '', en: '' });
  };
  const addCategory = () => {
    const category = editor.categories.find(c => c.id === categoryId);
    if (!category) return;
    const productIds = editor.products.filter(p => p.visible && p.categoryId === category.id && !onCard.productIds.has(p.id)).map(p => p.id).slice(0, MENU_CARD_LIMITS.productsPerSection);
    updateSections(sections => [...sections, { id: newSectionId(), title: { da: category.name.slice(0, MENU_CARD_LIMITS.title) }, productIds, comboIds: [] }]);
    setCategoryId('');
  };

  const save = async () => {
    if (!draft || !canEdit) return;
    setBusy(true); setNotice(null);
    try {
      const result = await saveMenuCardAction({ brandId: editor.brandId, locationId: editor.locationId, revision: editor.card?.revision ?? 0, card: draft });
      if (!result.ok) { setNotice({ error: true, text: result.error }); return; }
      setEditor({ ...editor, card: { ...result.value, updatedAt: new Date().toISOString() } });
      setDraft(cardOf(result.value));
      setNotice({ error: false, text: 'Menukortet er gemt.' });
    } catch { setNotice({ error: true, text: 'Vi kunne ikke bekræfte, at menukortet blev gemt. Dine ændringer er stadig i formularen.' }); }
    finally { setBusy(false); }
  };
  const qrHref = editor.publicUrl && `/superadmin/qr-codes?${new URLSearchParams({ brandId: editor.brandId, locationId: editor.locationId, destination: editor.publicUrl, name: `QR-menukort ${editor.locationName}` })}`;
  const gaps = [...cardProducts, ...cardCombos].map(item => ({ item, missing: missing(item, draft?.showImages ?? true) })).filter(row => row.missing.length);
  const pickerResults = picker ? [...catalog[picker.key].values()].filter(item => item.visible && !onCard[picker.key].has(item.id) && item.name.toLocaleLowerCase('da').includes(picker.search.trim().toLocaleLowerCase('da'))).slice(0, 12) : [];
  const limit = { productIds: MENU_CARD_LIMITS.productsPerSection, comboIds: MENU_CARD_LIMITS.combosPerSection };
  const noun = { productIds: { one: 'ret', many: 'retter', unknown: 'Ukendt ret' }, comboIds: { one: 'menu', many: 'menuer', unknown: 'Ukendt menu' } };
  /** A section's dishes or menus, each with move up/down and remove. */
  const itemList = (section: MenuCardSection, key: ItemKey) => section[key].length > 0 && <ul className="space-y-2" aria-label={`${noun[key].many[0].toUpperCase()}${noun[key].many.slice(1)} i ${section.title.da}`}>
    {section[key].map((id, position) => {
      const item = catalog[key].get(id), name = item?.name ?? id;
      return <ItemRow key={id} item={item} unknown={`${noun[key].unknown} (${id})`} actions={<>
        <IconButton label={`Flyt ${name} op`} disabled={!canEdit || position === 0} onClick={() => updateSection(section.id, s => ({ ...s, [key]: move(s[key], position, -1) }))}><ArrowUp /></IconButton>
        <IconButton label={`Flyt ${name} ned`} disabled={!canEdit || position === section[key].length - 1} onClick={() => updateSection(section.id, s => ({ ...s, [key]: move(s[key], position, 1) }))}><ArrowDown /></IconButton>
        <IconButton label={`Fjern ${name}`} disabled={!canEdit} onClick={() => updateSection(section.id, s => ({ ...s, [key]: s[key].filter(row => row !== id) }))}><Trash2 /></IconButton>
      </>} />;
    })}
  </ul>;

  return <div className="space-y-6">
    <header>
      <Button variant="ghost" size="sm" asChild className="-ml-2 mb-2"><Link href="/superadmin/menu-cards"><ArrowLeft className="mr-2 h-4 w-4" />Alle menukort</Link></Button>
      <h1 className="text-2xl font-bold tracking-tight">QR-menukort · {editor.locationName}</h1>
      <p className="text-muted-foreground">Byg afdelingens menukort af retter fra produktkataloget. Gæsterne åbner det med en QR-kode på bordet.</p>
    </header>
    {notice && <p role={notice.error ? 'alert' : 'status'} className={notice.error ? 'rounded-md border border-destructive p-3 text-sm' : 'rounded-md border p-3 text-sm'}>{notice.text}</p>}

    {!draft && <section className="space-y-3 rounded-lg border bg-white p-6 text-center">
      <h2 className="text-lg font-semibold">Intet menukort for denne afdeling endnu</h2>
      {editor.canEdit ? <Button type="button" onClick={() => setDraft(EMPTY_CARD)}><Plus /> Opret menukort</Button> : <p className="text-sm text-muted-foreground">Du kan se menukort, men ikke oprette dem.</p>}
    </section>}

    {draft && <>
      <section aria-label="Opsætning" className="flex flex-wrap items-end gap-4 rounded-lg border bg-white p-4">
        <label className="flex items-center gap-2 text-sm font-medium">
          <Switch checked={draft.published} disabled={!canEdit} aria-label="Publicér menukortet" onCheckedChange={published => setDraft({ ...draft, published })} />
          {draft.published ? 'Publiceret' : 'Skjult for gæster'}
        </label>
        <span className="grid gap-1 text-sm">
          <label className="flex items-center gap-2 font-medium">
            <Switch checked={draft.showImages} disabled={!canEdit} aria-label="Vis billeder af retterne" aria-describedby="menu-card-images-hint" onCheckedChange={showImages => setDraft({ ...draft, showImages })} />
            Vis billeder af retterne
          </label>
          <span id="menu-card-images-hint" className="text-muted-foreground">Slå fra for et klassisk menukort uden billeder. Forsidebilledet vises stadig.</span>
        </span>
        <AdminSelectField label="Forsidebillede" value={coverValue(draft)} disabled={!canEdit} onChange={event => {
          const [kind, id] = event.target.value.split(':');
          setDraft({ ...draft, coverProductId: kind === 'p' ? id : null, coverComboId: kind === 'c' ? id : null });
        }}>
          <option value="">Ingen</option>
          <optgroup label="Retter">{cardProducts.filter(p => p.visible || p.id === draft.coverProductId).map(p => <option key={p.id} value={`p:${p.id}`}>{p.name}</option>)}</optgroup>
          {cardCombos.length > 0 && <optgroup label="Menuer">{cardCombos.filter(c => c.visible || c.id === draft.coverComboId).map(c => <option key={c.id} value={`c:${c.id}`}>{c.name}</option>)}</optgroup>}
        </AdminSelectField>
        <span className="flex flex-1 flex-wrap justify-end gap-2">
          {editor.previewPath && <Button asChild variant="outline"><a href={editor.previewPath} target="_blank" rel="noopener noreferrer"><ExternalLink /> Åbn forhåndsvisning</a></Button>}
          {editor.canCreateQr && qrHref && (dirty ? <Button type="button" variant="outline" disabled title="Gem menukortet først"><QrCode /> Lav QR-kode</Button> : <Button asChild variant="outline"><a href={qrHref}><QrCode /> Lav QR-kode</a></Button>)}
          {editor.canEdit && <Button type="button" disabled={!canEdit || !dirty || draft.sections.some(s => !s.title.da.trim())} onClick={() => void save()}>Gem menukort</Button>}
        </span>
        <p role="status" className="w-full text-sm">{dirty ? 'Ændringerne er ikke gemt. Gæsterne ser først dem, når du trykker "Gem menukort".'
          : editor.card?.published ? 'Udgivet: gæsterne kan åbne kortet med QR-koden.' : 'Ikke udgivet: QR-koden viser "siden findes ikke", indtil kortet er slået til og gemt.'}</p>
        {!editor.publicUrl && <p className="w-full text-sm text-muted-foreground">Brandet eller afdelingen mangler en webadresse, så der kan ikke vises et link.</p>}
      </section>

      <section aria-labelledby="menu-card-sections" className="space-y-4">
        <h2 id="menu-card-sections" className="text-lg font-semibold">Kategorier på kortet</h2>
        {!draft.sections.length && <p className="text-sm text-muted-foreground">Kortet har ingen kategorier endnu. Tilføj en kategori eller en hel kategori fra kataloget.</p>}
        {draft.sections.map((section, index) => <article key={section.id} aria-label={`Kategori ${section.title.da}`} className="space-y-3 rounded-lg border bg-white p-4">
          <div className="flex flex-wrap items-end gap-2">
            <label className="grid flex-1 gap-1 text-sm font-medium">Dansk titel<Input value={section.title.da} maxLength={MENU_CARD_LIMITS.title} disabled={!canEdit} onChange={event => updateSection(section.id, s => ({ ...s, title: { ...s.title, da: event.target.value } }))} /></label>
            <label className="grid flex-1 gap-1 text-sm font-medium">Engelsk titel<Input placeholder="Valgfri" value={section.title.en ?? ''} maxLength={MENU_CARD_LIMITS.title} disabled={!canEdit} onChange={event => updateSection(section.id, s => ({ ...s, title: { da: s.title.da, ...(event.target.value ? { en: event.target.value } : {}) } }))} /></label>
            <IconButton label={`Flyt ${section.title.da} op`} disabled={!canEdit || index === 0} onClick={() => updateSections(s => move(s, index, -1))}><ArrowUp /></IconButton>
            <IconButton label={`Flyt ${section.title.da} ned`} disabled={!canEdit || index === draft.sections.length - 1} onClick={() => updateSections(s => move(s, index, 1))}><ArrowDown /></IconButton>
            <IconButton label={`Slet kategorien ${section.title.da}`} disabled={!canEdit} onClick={() => updateSections(s => s.filter(row => row.id !== section.id))}><Trash2 /></IconButton>
          </div>
          {itemList(section, 'productIds')}
          {itemList(section, 'comboIds')}
          {editor.canEdit && (picker?.sectionId === section.id ? <div className="space-y-2 rounded-md border p-3">
            <label className="grid gap-1 text-sm font-medium">Søg efter {noun[picker.key].one}<Input autoFocus value={picker.search} onChange={event => setPicker({ ...picker, search: event.target.value })} /></label>
            <ul className="space-y-2" aria-label={`${picker.key === 'productIds' ? 'Retter' : 'Menuer'} du kan tilføje`}>
              {pickerResults.map(item => <ItemRow key={item.id} item={item} unknown={item.id} actions={<Button type="button" size="sm" disabled={!canEdit || section[picker.key].length >= limit[picker.key]} aria-label={`Tilføj ${item.name}`} onClick={() => updateSection(section.id, s => ({ ...s, [picker.key]: [...s[picker.key], item.id] }))}>Tilføj</Button>} />)}
            </ul>
            {!pickerResults.length && <p className="text-sm text-muted-foreground">Ingen {noun[picker.key].many} matcher, eller de står allerede på kortet.</p>}
            <Button type="button" variant="outline" onClick={() => setPicker(null)}>Luk</Button>
          </div> : <span className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={!canEdit} onClick={() => setPicker({ sectionId: section.id, key: 'productIds', search: '' })}><Plus /> Tilføj retter</Button>
            <Button type="button" variant="outline" disabled={!canEdit} onClick={() => setPicker({ sectionId: section.id, key: 'comboIds', search: '' })}><Plus /> Tilføj menuer</Button>
          </span>)}
        </article>)}
        {editor.canEdit && <div className="grid gap-4 rounded-lg border bg-white p-4 md:grid-cols-2">
          <div className="flex flex-wrap items-end gap-2">
            <label className="grid flex-1 gap-1 text-sm font-medium">Ny kategori (dansk)<Input value={newTitle.da} maxLength={MENU_CARD_LIMITS.title} onChange={event => setNewTitle({ ...newTitle, da: event.target.value })} /></label>
            <label className="grid flex-1 gap-1 text-sm font-medium">Engelsk titel<Input placeholder="Valgfri" value={newTitle.en} maxLength={MENU_CARD_LIMITS.title} onChange={event => setNewTitle({ ...newTitle, en: event.target.value })} /></label>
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
        {gaps.length ? <ul className="space-y-1 text-sm">{gaps.map(({ item, missing }) => <li key={item.id}><span className="font-medium">{item.name}</span>: {missing.join(', ')}</li>)}</ul>
          : <p className="text-sm text-muted-foreground">Alle retter og menuer på kortet har {draft.showImages ? 'billede og ' : ''}en gyldig pris.</p>}
      </section>
    </>}
  </div>;
}
