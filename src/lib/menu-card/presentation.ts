import type { MenuCardLanguage } from './schema';

/** Guest-facing texts of the QR menu card. Product, section and allergen texts come from the card view. */
export const menuCardCopy = {
  da: { menu: 'Menukort', pages: 'sider', open: 'Åbn menukortet', hint: 'Bladr som i et rigtigt menukort', contents: 'Kategorier', pick: 'Vælg en kategori, eller swipe dig frit gennem kortet.', close: 'Luk', back: 'Tilbage', page: 'Side', pageRange: 'Side', pageNav: 'Sider', of: 'af', tap: 'Tryk på en ret for billede og detaljer', prev: 'Forrige side', next: 'Næste side', allergens: 'Allergener', noAllergens: 'Allergener er endnu ikke registreret for denne ret. Spørg venligst personalet.', vegetarian: 'Vegetar', language: 'Skift sprog til engelsk', included: 'Inkl.' },
  en: { menu: 'Menu', pages: 'pages', open: 'Open the menu', hint: 'Flip through it like a real menu', contents: 'Categories', pick: 'Pick a category, or swipe freely through the menu.', close: 'Close', back: 'Back', page: 'Page', pageRange: 'Pages', pageNav: 'Pages', of: 'of', tap: 'Tap a dish for photo and details', prev: 'Previous page', next: 'Next page', allergens: 'Allergens', noAllergens: 'Allergens have not yet been registered for this dish. Please ask our staff.', vegetarian: 'Vegetarian', language: 'Change language to Danish', included: 'Incl.' },
} satisfies Record<MenuCardLanguage, Record<string, string>>;

/** Shown in Danish only, when the phone prefers English and no language was chosen in the link. */
export const menuCardEnglishSuggestion = { text: 'Your phone is in English.', question: 'Show the menu in English?', accept: 'Yes', dismiss: 'Luk forslag' };
export const MENU_CARD_PREVIEW_BANNER = 'Forhåndsvisning – ikke publiceret';

/** "95 kr."; a price of 0 is included in something else ("Inkl."). */
export function menuCardPriceLabel(price: number, language: MenuCardLanguage): string {
  if (!price) return menuCardCopy[language].included;
  return `${new Intl.NumberFormat(language === 'en' ? 'en-GB' : 'da-DK', { maximumFractionDigits: 2 }).format(price)} kr.`;
}

/** "Side 5" or "Side 2–4". */
export function menuCardPageRange(firstPage: number, lastPage: number, language: MenuCardLanguage): string {
  const copy = menuCardCopy[language];
  return firstPage === lastPage ? `${copy.page} ${firstPage}` : `${copy.pageRange} ${firstPage}–${lastPage}`;
}

/** "Menukort – Esmeralda Pizza Amager", without repeating a brand name the location name already holds. */
export function menuCardTitle(brandName: string, locationName: string): string {
  return `Menukort – ${locationName.includes(brandName) ? locationName : `${brandName} ${locationName}`}`;
}
