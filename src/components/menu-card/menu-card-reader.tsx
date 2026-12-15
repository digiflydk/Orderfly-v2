'use client';

import './menu-card.css';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import type { MenuCardLanguage } from '@/lib/menu-card/schema';
import type { MenuCardDish, MenuCardImage } from '@/lib/menu-card/pages';
import type { PublicMenuCard } from '@/lib/menu-card/public';
import { MENU_CARD_PREVIEW_BANNER, menuCardCopy, menuCardDishCount, menuCardEnglishSuggestion, menuCardPriceLabel } from '@/lib/menu-card/presentation';

type Screen = 'cover' | 'contents' | 'section';
type Copy = (typeof menuCardCopy)[MenuCardLanguage];
const SERIF = { fontFamily: "'Playfair Display', Georgia, serif" };
const SWIPE_PX = 50;

function Icon({ d, size = 20 }: { d: string; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
}
const ICON = {
  close: 'M6 6l12 12M18 6L6 18',
  prev: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18',
  grid: 'M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z',
  book: 'M2 5c3-1 6-1 10 1v14c-4-2-7-2-10-1zM22 5c-3-1-6-1-10 1v14c4-2 7-2 10-1z',
};

function Picture({ image, className, eager }: { image: MenuCardImage; className: string; eager?: boolean }) {
  return <img src={image.thumb} alt="" className={`${className} ${image.cutout ? 'mc-cutout' : 'mc-photo'}`} loading={eager ? 'eager' : 'lazy'} decoding="async" />;
}

function LanguageButton({ language, copy, onToggle }: { language: MenuCardLanguage; copy: Copy; onToggle: () => void }) {
  return <button type="button" className="mc-lang" aria-label={copy.language} onClick={onToggle}><Icon d={ICON.globe} size={18} />{language.toUpperCase()}</button>;
}

/** Bottom sheet with the dish's large picture and details; focus stays inside until it closes. */
function DishSheet({ dish, language, copy, onClose }: { dish: MenuCardDish; language: MenuCardLanguage; copy: Copy; onClose: () => void }) {
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    sheet.current?.querySelector<HTMLElement>('button')?.focus();
    return () => opener?.focus();
  }, []);
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') return onClose();
    if (event.key !== 'Tab') return;
    const buttons = [...(sheet.current?.querySelectorAll<HTMLElement>('button') ?? [])];
    const edge = event.shiftKey ? buttons[0] : buttons[buttons.length - 1];
    if (document.activeElement === edge) { event.preventDefault(); (event.shiftKey ? buttons[buttons.length - 1] : buttons[0]).focus(); }
  };
  return <>
    <div className="mc-backdrop" aria-hidden="true" onClick={onClose} />
    <div ref={sheet} role="dialog" aria-modal="true" aria-labelledby="mc-dish-name" className="mc-sheet" onKeyDown={onKeyDown}>
      <div className="mc-sheet-media">
        {dish.image && <img src={dish.image.full} alt={dish.name} className={dish.image.cutout ? 'mc-sheet-cutout' : 'mc-sheet-photo'} decoding="async" />}
        <button type="button" className="mc-sheet-close" aria-label={copy.close} onClick={onClose}><Icon d={ICON.close} size={18} /></button>
      </div>
      <div className="mc-sheet-body">
        <div className="mc-sheet-heading">
          <h2 id="mc-dish-name" style={SERIF}>{dish.name}</h2>
          <span className="mc-sheet-price">{menuCardPriceLabel(dish.price, language)}</span>
        </div>
        {dish.schedule && <p className="mc-schedule">{dish.schedule}</p>}
        {dish.description && <p className="mc-sheet-description">{dish.description}</p>}
        {!!dish.contents?.length && <ul className="mc-menu-contents" aria-label={copy.menuContents}>{dish.contents.map((line, index) => <li key={index}>{line}</li>)}</ul>}
        {dish.vegetarian && <div><span className="mc-badge">{copy.vegetarian}</span></div>}
        {dish.allergens.length > 0 && <section className="mc-allergens" aria-labelledby="mc-allergens">
          <h3 id="mc-allergens">{copy.allergens}</h3>
          <p>{dish.allergens.join(', ')}</p>
        </section>}
        <button type="button" className="mc-secondary" onClick={onClose}>{copy.back}</button>
      </div>
    </div>
  </>;
}

/** App-like QR menu card: full-screen cover → categories → one scrolling page per category → dish sheet. Read-only; no ordering. */
export function MenuCardReader({ brandName, locationName, preview, views, initialLanguage, languageInLink }: PublicMenuCard & {
  initialLanguage: MenuCardLanguage;
  /** `?lang=` chose the language, so the phone's language is not suggested. */
  languageInLink: boolean;
}) {
  const [language, setLanguage] = useState(initialLanguage);
  const [screen, setScreen] = useState<Screen>('cover');
  const [contentsFrom, setContentsFrom] = useState<Screen>('cover');
  const [index, setIndex] = useState(0);
  const [turn, setTurn] = useState<'next' | 'prev' | null>(null);
  const [dishId, setDishId] = useState<string | null>(null);
  const [suggest, setSuggest] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null), moved = useRef(false), readAt = useRef(0), pointer = useRef<{ x: number; y: number } | null>(null), swiped = useRef(false);
  // Both languages hold the same visible sections, so the index survives a language switch.
  const view = views[language], copy = menuCardCopy[language], total = view.sections.length;
  const current = view.sections[index], following = view.sections[index + 1];
  const dish = dishId ? view.sections.flatMap(s => s.dishes).find(d => d.id === dishId) ?? null : null;
  const cover = view.cover?.image;

  useEffect(() => {
    if (!languageInLink && initialLanguage === 'da' && navigator.language.toLowerCase().startsWith('en')) setSuggest(true);
  }, [languageInLink, initialLanguage]);
  // Move focus to the new screen's or category's heading after navigation (not on first load).
  useEffect(() => { if (moved.current) heading.current?.focus({ preventScroll: true }); moved.current = true; }, [screen, index]);

  const show = (target: number, animate: boolean) => {
    setTurn(animate ? (target > index ? 'next' : 'prev') : null);
    setIndex(target);
    setScreen('section');
    window.scrollTo(0, 0);
  };
  const go = (target: number) => { if (target >= 0 && target < total && target !== index) show(target, true); };
  useEffect(() => {
    if (screen !== 'section' || dish) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'ArrowRight') go(index + 1);
      else if (event.key === 'ArrowLeft') go(index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const setLanguageChoice = (next: MenuCardLanguage) => { setLanguage(next); setSuggest(false); };
  const languageButton = <LanguageButton language={language} copy={copy} onToggle={() => setLanguageChoice(language === 'da' ? 'en' : 'da')} />;
  const openContents = () => { readAt.current = window.scrollY; setContentsFrom(screen); setScreen('contents'); window.scrollTo(0, 0); };
  // "Tilbage" returns to where the guest was reading.
  const closeContents = () => { setTurn(null); setScreen(contentsFrom); requestAnimationFrame(() => window.scrollTo(0, readAt.current)); };
  const onPointerDown = (event: PointerEvent) => { pointer.current = { x: event.clientX, y: event.clientY }; swiped.current = false; };
  const onPointerUp = (event: PointerEvent) => {
    if (!pointer.current) return;
    const dx = event.clientX - pointer.current.x, dy = event.clientY - pointer.current.y;
    pointer.current = null;
    if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < Math.abs(dy)) return;
    swiped.current = true;
    go(index + (dx < 0 ? 1 : -1));
  };

  let content: ReactNode;
  if (screen === 'cover') {
    content = <div className="mc-screen mc-cover" data-photo={cover && !cover.cutout ? '' : undefined}>
      <div className="mc-cover-top">
        <div className="mc-brand">{brandName.toUpperCase()}</div>
        {languageButton}
      </div>
      {suggest && language === 'da' && <div className="mc-suggest" lang="en">
        <p>{menuCardEnglishSuggestion.text} <strong>{menuCardEnglishSuggestion.question}</strong></p>
        <button type="button" className="mc-suggest-yes" onClick={() => setLanguageChoice('en')}>{menuCardEnglishSuggestion.accept}</button>
        <button type="button" className="mc-icon" lang="da" aria-label={menuCardEnglishSuggestion.dismiss} onClick={() => setSuggest(false)}><Icon d={ICON.close} size={16} /></button>
      </div>}
      {cover && !cover.cutout && <img src={cover.full} alt="" className="mc-cover-photo" />}
      <div className="mc-cover-main">
        {cover?.cutout && <img src={cover.full} alt="" className="mc-cover-cutout" />}
        <h1 ref={heading} tabIndex={-1} style={SERIF}>{copy.menu}</h1>
        <p className="mc-cover-meta">{locationName} · {total} {copy.categories}</p>
      </div>
      <div className="mc-cover-actions">
        <button type="button" className="mc-primary" onClick={openContents}><Icon d={ICON.book} />{copy.open}</button>
      </div>
    </div>;
  } else if (screen === 'contents') {
    content = <div className="mc-screen">
      <div className="mc-bar">
        <button type="button" className="mc-icon" aria-label={copy.back} onClick={closeContents}><Icon d={ICON.prev} /></button>
        <h1 ref={heading} tabIndex={-1} className="mc-contents-title">{copy.contents}</h1>
        {languageButton}
      </div>
      <p className="mc-muted mc-pick">{copy.pick}</p>
      <ul className="mc-sections">
        {view.sections.map((section, i) => <li key={section.id}>
          <button type="button" className="mc-section" data-active={(contentsFrom === 'section' && i === index) || undefined} onClick={() => show(i, false)}>
            {section.image ? <Picture image={section.image} className="mc-section-image" /> : view.images && <span className="mc-section-image" />}
            <span className="mc-section-text"><span className="mc-section-title">{section.title}</span><span className="mc-muted">{menuCardDishCount(section.dishes.length, language)}</span></span>
            <Icon d={ICON.next} size={16} />
          </button>
        </li>)}
      </ul>
    </div>;
  } else {
    content = <div className="mc-screen">
      <div className="mc-bar">
        <div className="mc-bar-title">
          <h1 ref={heading} tabIndex={-1}>{current.title}</h1>
          <p className="mc-muted">{index + 1} {copy.of} {total}</p>
        </div>
      </div>
      <div className="mc-stage" onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => { pointer.current = null; }}
        onClickCapture={event => { if (swiped.current) { swiped.current = false; event.preventDefault(); event.stopPropagation(); } }}>
        <div key={current.id} className="mc-paper" data-turn={turn ?? undefined}>
          <div className="mc-paper-brand">{brandName.toUpperCase()}</div>
          <h2 className="mc-paper-title" style={SERIF}>{current.title}</h2>
          <p className="mc-paper-hint">{view.images ? copy.tap : copy.tapDetails}</p>
          <ul className={current.compact ? 'mc-dishes mc-compact' : 'mc-dishes'}>
            {current.dishes.map(d => <li key={d.id}>
              <button type="button" className="mc-dish" onClick={() => setDishId(d.id)}>
                {d.image && <Picture image={d.image} className="mc-dish-image" />}
                <span className="mc-dish-text">
                  <span className="mc-dish-line"><span className="mc-dish-name">{d.name}</span><span aria-hidden="true" className="mc-dots" /><span className="mc-dish-price">{menuCardPriceLabel(d.price, language)}</span></span>
                  {d.schedule && <span className="mc-schedule">{d.schedule}</span>}
                  {d.description && <span className="mc-dish-description">{d.description}</span>}
                </span>
              </button>
            </li>)}
          </ul>
        </div>
      </div>
      {/* Always visible at the bottom: categories first, then back and forward. */}
      <nav className="mc-nav" aria-label={copy.browse}>
        <button type="button" className="mc-nav-contents" aria-label={copy.contents} onClick={openContents}><Icon d={ICON.grid} /><span>{copy.contents}</span></button>
        <button type="button" className="mc-icon mc-nav-prev" aria-label={copy.prev} disabled={index === 0} onClick={() => go(index - 1)}><Icon d={ICON.prev} /></button>
        <button type="button" className="mc-nav-next" aria-label={following ? `${copy.nextUp}: ${following.title}` : copy.nextUp} disabled={!following} onClick={() => go(index + 1)}>
          <span><small>{copy.nextUp}</small><strong>{following?.title}</strong></span><Icon d={ICON.next} />
        </button>
      </nav>
    </div>;
  }

  return <main className="mc-root" lang={language} data-menu-card="">
    {preview && <p className="mc-preview" role="status">{MENU_CARD_PREVIEW_BANNER}</p>}
    {content}
    {dish && <DishSheet dish={dish} language={language} copy={copy} onClose={() => setDishId(null)} />}
  </main>;
}
