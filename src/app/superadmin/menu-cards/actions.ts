'use server';

import { revalidateTag } from 'next/cache';
import { AuthorityError } from '@/lib/access/authority';
import { MenuCardError, readMenuCardEditor, saveMenuCard, saveProductTranslations, suggestMenuCardTranslations } from '@/lib/menu-card/admin';

export type MenuCardActionResult<T> = { ok: true; value: T } | { ok: false; error: string };

async function run<T>(operation: () => Promise<T>, refresh = false): Promise<MenuCardActionResult<T>> {
  try {
    const value = await operation();
    // The public card reads the cached storefront catalogue.
    if (refresh) { try { revalidateTag('storefront'); } catch (error) { console.error('[menu-cards] Cache refresh failed', error); } }
    return { ok: true, value };
  } catch (error) {
    if (error instanceof MenuCardError) return { ok: false, error: error.message };
    if (error instanceof AuthorityError) return { ok: false, error: error.status === 401 ? 'Du er blevet logget ud. Log ind igen; dine ændringer er bevaret i formularen.' : 'Du har ikke adgang til denne handling for denne afdeling.' };
    if (error instanceof Error && error.message === 'translation_failed') return { ok: false, error: 'Oversættelsesforslagene kunne ikke laves. Prøv igen.' };
    console.error('[menu-cards] Action failed', error);
    return { ok: false, error: 'Handlingen kunne ikke gennemføres. Prøv igen.' };
  }
}

export async function loadMenuCardEditorAction(input: unknown) { return run(() => readMenuCardEditor(input)); }
export async function saveMenuCardAction(input: unknown) { return run(() => saveMenuCard(input), true); }
export async function suggestMenuCardTranslationsAction(input: unknown) { return run(() => suggestMenuCardTranslations(input)); }
export async function saveProductTranslationsAction(input: unknown) { return run(() => saveProductTranslations(input), true); }
