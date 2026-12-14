import type { MenuCardLanguage } from './schema';

/** Guest-facing texts of the QR menu card. Product, section and allergen texts come from the card view. */
export const menuCardCopy = {
  da: { menu: 'Menukort', categories: 'kategorier', open: 'Åbn menukortet', contents: 'Kategorier', pick: 'Vælg en kategori, eller swipe dig videre til den næste.', close: 'Luk', back: 'Tilbage', of: 'af', dish: 'ret', dishes: 'retter', tap: 'Tryk på en ret for billede og detaljer', prev: 'Forrige kategori', nextUp: 'Næste', browse: 'Bladr i menukortet', allergens: 'Allergener', vegetarian: 'Vegetar', language: 'Skift sprog til engelsk', included: 'Inkl.' },
  en: { menu: 'Menu', categories: 'categories', open: 'Open the menu', contents: 'Categories', pick: 'Pick a category, or swipe on to the next one.', close: 'Close', back: 'Back', of: 'of', dish: 'dish', dishes: 'dishes', tap: 'Tap a dish for photo and details', prev: 'Previous category', nextUp: 'Next', browse: 'Browse the menu', allergens: 'Allergens', vegetarian: 'Vegetarian', language: 'Change language to Danish', included: 'Incl.' },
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

/** "Menukort – Esmeralda Pizza Amager", without repeating a brand name the location name already holds. */
export function menuCardTitle(brandName: string, locationName: string): string {
  const brand = brandName.trim(), location = locationName.trim();
  return `Menukort – ${location.includes(brand) ? location : `${brand} ${location}`}`;
}
