import type { Metadata } from 'next';
import type { Location } from '@/types';
import type { MenuCardLanguage } from './schema';

/** Guest-facing texts of the QR menu card. Product, section and allergen texts come from the card view. */
export const menuCardCopy = {
  da: { menu: 'Menukort', categories: 'kategorier', open: 'Åbn menukortet', contents: 'Kategorier', pick: 'Vælg en kategori, eller swipe dig videre til den næste.', close: 'Luk', back: 'Tilbage', of: 'af', dish: 'ret', dishes: 'retter', tap: 'Tryk på en ret for billede og detaljer', tapDetails: 'Tryk på en ret for detaljer', prev: 'Forrige kategori', nextUp: 'Næste', browse: 'Bladr i menukortet', allergens: 'Allergener', vegetarian: 'Vegetar', language: 'Skift sprog til engelsk', included: 'Inkl.', menuContents: 'Menuen indeholder' },
  en: { menu: 'Menu', categories: 'categories', open: 'Open the menu', contents: 'Categories', pick: 'Pick a category, or swipe on to the next one.', close: 'Close', back: 'Back', of: 'of', dish: 'dish', dishes: 'dishes', tap: 'Tap a dish for photo and details', tapDetails: 'Tap a dish for details', prev: 'Previous category', nextUp: 'Next', browse: 'Browse the menu', allergens: 'Allergens', vegetarian: 'Vegetarian', language: 'Change language to Danish', included: 'Incl.', menuContents: 'The menu includes' },
} satisfies Record<MenuCardLanguage, Record<string, string>>;

/** Shown in Danish only, when the phone prefers English and no language was chosen in the link. */
export const menuCardEnglishSuggestion = { text: 'Your phone is in English.', question: 'Show the menu in English?', accept: 'Yes', dismiss: 'Luk forslag' };
export const MENU_CARD_PREVIEW_BANNER = 'Forhåndsvisning – ikke publiceret';

/** "95 kr."; a price of 0 is included in something else ("Inkl."). */
export function menuCardPriceLabel(price: number, language: MenuCardLanguage): string {
  if (!price) return menuCardCopy[language].included;
  return `${new Intl.NumberFormat(language === 'en' ? 'en-GB' : 'da-DK', { maximumFractionDigits: 2 }).format(price)} kr.`;
}

/** "1 ret" or "11 retter". */
export function menuCardDishCount(count: number, language: MenuCardLanguage): string {
  const copy = menuCardCopy[language];
  return `${count} ${count === 1 ? copy.dish : copy.dishes}`;
}

/**
 * Link preview of a shared card (WhatsApp, Messenger, SMS): title, text and a large photo, the first candidate a
 * messenger can fetch: an https address, or a site path (Esmeralda's own photos) on the card's host. Inline data
 * images are skipped; without a usable photo the preview is text only.
 */
export function menuCardShareMetadata(title: string, description: string, url: string, siteName: string, images: (string | undefined)[]): Pick<Metadata, 'openGraph' | 'twitter'> {
  const origin = new URL(url).origin;
  const photo = images.map(image => /^https:\/\//.test(image ?? '') ? image : /^\/[^/]/.test(image ?? '') ? origin + image : undefined).find(Boolean);
  return {
    openGraph: { type: 'website', locale: 'da_DK', siteName, title, description, url, ...(photo ? { images: [{ url: photo }] } : {}) },
    twitter: { card: photo ? 'summary_large_image' : 'summary', title, description, ...(photo ? { images: [photo] } : {}) },
  };
}

/** "Menukort – Esmeralda Pizza Amager", without repeating a brand name the location name already holds. */
export function menuCardTitle(brandName: string, locationName: string): string {
  const brand = brandName.trim(), location = locationName.trim();
  return `Menukort – ${location.includes(brand) ? location : `${brand} ${location}`}`;
}

const WEEK = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const SCHEDULE = {
  da: { days: ['man', 'tir', 'ons', 'tor', 'fre', 'lør', 'søn'], everyDay: 'Alle dage', and: ' og ', at: (s: string, e: string) => `kl. ${s}–${e}`, from: (s: string) => `fra kl. ${s}`, until: (e: string) => `til kl. ${e}` },
  en: { days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], everyDay: 'Every day', and: ' and ', at: (s: string, e: string) => `${s}–${e}`, from: (s: string) => `from ${s}`, until: (e: string) => `until ${e}` },
};
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
/** "15" or "11.30" in Danish, "15:00" in English. */
const clock = (time: string, language: MenuCardLanguage) => language === 'en' ? time : time.endsWith(':00') ? String(Number(time.slice(0, 2))) : `${Number(time.slice(0, 2))}.${time.slice(3)}`;

/** "Alle dage", "Fre–søn" or "Man, ons–fre": consecutive days (also across Sunday) are shown as a range. */
function scheduleDays(activeDays: string[], language: MenuCardLanguage): string {
  const copy = SCHEDULE[language], on = WEEK.map(day => activeDays.includes(day));
  if (on.every(Boolean) || !on.some(Boolean)) return copy.everyDay;
  const first = on.findIndex((day, i) => day && !on[(i + 6) % 7]), runs: string[] = [];
  for (let i = 0; i < 7;) {
    const day = (first + i) % 7;
    if (!on[day]) { i++; continue; }
    let length = 1;
    while (i + length < 7 && on[(day + length) % 7]) length++;
    runs.push(length === 1 ? copy.days[day] : `${copy.days[day]}–${copy.days[(day + length - 1) % 7]}`);
    i += length;
  }
  const text = runs.join(', ');
  return text[0].toUpperCase() + text.slice(1);
}

/**
 * The short "when" line of a menu on the card, e.g. "Alle dage kl. 11–15", "Fre–søn fra kl. 15" or "Every day from 15:00".
 * Weekdays and time slots never hide a menu on the card (owner decision 2026-12-14); they are only described here.
 * A slot that ends at 23:59 or at (or after) the location's latest closing time on those days reads "fra kl. 15";
 * one that starts at 00:00 reads "til kl. 15". An all-day, every-day menu has no line ('').
 */
export function menuCardComboSchedule(
  combo: { activeDays?: string[]; activeTimeSlots?: Array<{ start: string; end: string }> },
  language: MenuCardLanguage, openingHours?: Location['openingHours'],
): string {
  const copy = SCHEDULE[language], activeDays = combo.activeDays ?? [];
  const closes = (activeDays.length ? activeDays : WEEK).flatMap(day => {
    const hours = openingHours?.[day];
    if (!hours?.isOpen || !TIME.test(hours.open) || !TIME.test(hours.close)) return [];
    const close = minutes(hours.close);
    return [close <= minutes(hours.open) ? close + 24 * 60 : close];
  });
  const closing = closes.length ? Math.max(...closes) : null;
  const slots = (combo.activeTimeSlots ?? []).filter(slot => TIME.test(slot.start) && TIME.test(slot.end)).sort((a, b) => a.start.localeCompare(b.start));
  const phrases = slots.map(slot => {
    const fromStart = slot.start === '00:00', toClose = slot.end === '23:59' || (closing !== null && minutes(slot.end) >= closing);
    if (fromStart && toClose) return null;
    if (toClose) return copy.from(clock(slot.start, language));
    return fromStart ? copy.until(clock(slot.end, language)) : copy.at(clock(slot.start, language), clock(slot.end, language));
  });
  const days = scheduleDays(activeDays, language), times = phrases.includes(null) ? '' : phrases.join(copy.and);
  if (!times) return days === copy.everyDay ? '' : days;
  return `${days} ${times}`;
}
