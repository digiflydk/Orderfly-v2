import 'server-only';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase-admin';
import { getMenuForRender } from '@/lib/server/catalog';
import { readSoldOutState, saveSoldOut, SoldOutError } from '@/lib/server/sold-out';
import { commandFailure, commandRoute, noStore, type CommandErrors } from './location-command';
import { locationEditor, type LocationEditSource } from './location-editor';

const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const scopeSchema = z.object({ brandId: id, locationId: id }).strict();
const errors: CommandErrors = { code: 'sold_out', unavailable: 'Udsolgt-listen er ikke tilgængelig lige nu. Prøv igen.', rejected: error => {
  if (!(error instanceof SoldOutError)) return null;
  if (error.status === 409) return { status: 409, error: 'sold_out_conflict', message: 'Listen er lige blevet ændret. Den er opdateret, prøv igen.' };
  if (error.status === 404) return { status: 404, error: 'sold_out_product', message: 'Varen sælges ikke online på denne lokation.' };
  return { status: 400, error: 'sold_out_invalid', message: 'Ugyldig ordrehandling.' };
} };
export type SoldOutProduct = { id: string; name: string; categoryName: string };

/**
 * The staff page "Udsolgt i dag": the location's products a customer can order online (combo components included,
 * restaurant-only dishes excluded) in menu order, with the fresh markings. Same authority as saving.
 */
export async function soldOutPage(source: LocationEditSource, input: unknown) {
  const parsed = scopeSchema.safeParse(input);
  if (!parsed.success) throw new SoldOutError(400);
  const scope = parsed.data, { authorize } = await locationEditor(source, scope);
  await getAdminDb().runTransaction(tx => authorize(tx), { readOnly: true });
  const [menu, state] = await Promise.all([getMenuForRender(scope), readSoldOutState(scope.brandId, scope.locationId)]);
  const names = new Map(menu.categories.map(category => [category.id, category.categoryName]));
  const rank = (categoryId: string) => { const index = menu.categories.findIndex(category => category.id === categoryId); return index < 0 ? menu.categories.length : index; };
  // Products outside the shown categories (combo components, linked options) are listed last under "Øvrige varer";
  // with the virtual menu the shown products are all "Menu".
  const shown = Object.values(menu.productsByCategory).flat(), shownIds = new Set(shown.map(product => product.id));
  const products: SoldOutProduct[] = [...shown, ...menu.offMenuProducts.filter(product => !shownIds.has(product.id))]
    .filter(product => product.dineInOnly !== true)
    .sort((a, b) => rank(a.categoryId) - rank(b.categoryId))
    .map(product => ({ id: product.id, name: product.productName || product.id,
      categoryName: names.get(product.categoryId) ?? (menu.fallbackUsed && shownIds.has(product.id) ? menu.categories[0].categoryName : 'Øvrige varer') }));
  return { success: true as const, products, ...state };
}

/** GET (page data for `?brandId&locationId`) and POST (mark/unmark) for one fixed source. */
export function soldOutRoutes(source: LocationEditSource) {
  return {
    async GET(request: Request) {
      try {
        const params = new URL(request.url).searchParams;
        if ([...params.keys()].some(key => params.getAll(key).length !== 1)) throw new SoldOutError(400);
        return noStore(await soldOutPage(source, Object.fromEntries(params)));
      } catch (error) { return commandFailure(error, errors); }
    },
    POST: commandRoute(input => saveSoldOut(input, source), errors),
  };
}
