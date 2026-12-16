import { menuCardPath } from '@/lib/menu-card/schema';

// Records that point at a brand or location. Access control refuses records whose
// brand or location no longer exists, so deleting the target would lock them for
// everyone. Deletion is refused while any of them exists (#972).
type Target = { get(): Promise<unknown> };
type Db = {
  collection(path: string): { where(field: string, op: '==' | 'array-contains', value: string): { limit(n: number): Target }; limit(n: number): Target };
  doc(path: string): Target;
};
export type Reference = [label: string, target: Target];

// Catalog records list their locations in `locationIds` (see docs/catalog-read-model.md).
const LOCATION_LISTS: Array<[string, string]> = [
  ['products', 'produkter'], ['categories', 'kategorier'], ['topping_groups', 'tilvalgsgrupper'], ['toppings', 'tilvalg'],
  ['comboMenus', 'combo-menuer'], ['discounts', 'rabatter'], ['standard_discounts', 'standardrabatter'], ['upsells', 'upsells'],
];
const BRAND_RECORDS: Array<[string, string]> = [
  ['locations', 'lokationer'], ...LOCATION_LISTS, ['qrCodes', 'QR-koder'], ['orders', 'ordrer'], ['customers', 'kunder'],
];

export function locationReferences(db: Db, locationId: string, brandId: string): Reference[] {
  return [
    ...LOCATION_LISTS.map(([collection, label]): Reference => [label, db.collection(collection).where('locationIds', 'array-contains', locationId).limit(1)]),
    ['QR-koder', db.collection('qrCodes').where('locationId', '==', locationId).limit(1)],
    ['ordrer', db.collection('orders').where('locationId', '==', locationId).limit(1)],
    ['printere', db.collection(`locations/${locationId}/printers`).limit(1)],
    ['terminal-login', db.doc(`terminalCredentials/${locationId}`)],
    ...(brandId ? [['QR-menukort', db.doc(menuCardPath(brandId, locationId))] as Reference] : []),
  ];
}

export function brandReferences(db: Db, brandId: string): Reference[] {
  return BRAND_RECORDS.map(([collection, label]) => [label, db.collection(collection).where('brandId', '==', brandId).limit(1)]);
}

/** Labels of the references that still exist. `read` is a transaction get or a plain get. */
export async function usedBy(references: Reference[], read: (target: Target) => Promise<unknown> = target => target.get()): Promise<string[]> {
  const found = await Promise.all(references.map(async ([label, target]) => {
    const snapshot = await read(target) as { empty?: boolean; exists?: boolean | (() => boolean) };
    const exists = 'empty' in snapshot ? !snapshot.empty : typeof snapshot.exists === 'function' ? snapshot.exists() : !!snapshot.exists;
    return exists ? label : null;
  }));
  return [...new Set(found.filter((label): label is string => label !== null))];
}
