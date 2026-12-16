import 'server-only';
import type { Category, ComboMenu, Product, ProductForMenu, ToppingOverride } from '@/types';
import type { MenuPayload } from '@/lib/menu-payload';

const productFields = ['id', 'brandId', 'locationIds', 'categoryId', 'productName', 'description', 'price', 'priceDelivery', 'imageUrl', 'comboOnly', 'dineInOnly', 'isActive', 'allergenIds', 'toppingGroupIds', 'toppingGroupConditions', 'toppingOverrides', 'isFeatured', 'isNew', 'isPopular', 'sortOrder'] as const;
const categoryFields = ['id', 'brandId', 'locationIds', 'categoryName', 'description', 'isActive', 'sortOrder', 'icon'] as const;
const comboFields = ['id', 'brandId', 'locationIds', 'comboName', 'description', 'pickupPrice', 'deliveryPrice', 'imageUrl', 'activeDays', 'activeTimeSlots', 'orderTypes', 'tags', 'productGroups', 'startDate', 'endDate', 'isActive', 'createdAt', 'updatedAt', 'upgradeProductIds', 'storefrontVersions', 'dineInOnly', 'isTestData', 'excludedToppingGroupIds'] as const;

function pick<T extends object, K extends keyof T>(value: T, fields: readonly K[]): Pick<T, K> {
  return Object.fromEntries(fields.filter(key => Object.hasOwn(value, key)).map(key => [key, value[key]])) as Pick<T, K>;
}

/** The one public projection of a product: no administrative, import or menu-card-only fields. */
export function menuProduct(product: Product | ProductForMenu): ProductForMenu {
  return pick(product as ProductForMenu, productFields);
}

/** Hidden-category products the browser needs as data, never as menu items: components of the offered combo
 *  menus and products linked from options (docs/catalog-read-model.md). */
export function offMenuReferences(combos: Pick<ComboMenu, 'productGroups'>[], options: Record<string, unknown>[]): Set<string> {
  return new Set([
    ...combos.flatMap(combo => (combo.productGroups || []).flatMap(group => group.productIds || [])),
    ...options.flatMap(option => typeof option.productId === 'string' ? [option.productId] : []),
  ]);
}

/** Exclude administrative/import fields; losslessly intern repeated option IDs and override values. */
export function createMenuPayload(menu: {
  categories: Category[];
  productsByCategory: Record<string, ProductForMenu[]>;
  fallbackUsed?: boolean;
  offMenuProducts?: ProductForMenu[];
}, references: Set<string> = new Set()): MenuPayload {
  const optionIds: string[] = [], overrideValues: ToppingOverride[] = [];
  const optionIndex = new Map<string, number>(), valueIndex = new Map<string, number>();
  const compact = (product: ProductForMenu) => {
    const { toppingOverrides, ...fields } = menuProduct(product);
    return { ...fields, ...(toppingOverrides == null ? {} : {
      toppingOverrides: Object.entries(toppingOverrides).map(([id, value]): [number, number] => {
        if (!optionIndex.has(id)) { optionIndex.set(id, optionIds.length); optionIds.push(id); }
        // Preserve every override value, including explicit false and zero; never infer defaults.
        const key = JSON.stringify(value);
        if (!valueIndex.has(key)) { valueIndex.set(key, overrideValues.length); overrideValues.push(value); }
        return [optionIndex.get(id)!, valueIndex.get(key)!];
      }),
    }) };
  };
  const productsByCategory = Object.fromEntries(Object.entries(menu.productsByCategory).map(([category, products]) => [category, products.map(compact)]));
  return { categories: menu.categories.map(category => pick(category, categoryFields)), productsByCategory, optionIds, overrideValues,
    offMenuProducts: (menu.offMenuProducts ?? []).filter(product => references.has(product.id)).map(compact),
    ...(menu.fallbackUsed === undefined ? {} : { fallbackUsed: menu.fallbackUsed }) };
}

export function menuCombo(combo: ComboMenu): ComboMenu {
  return pick(combo, comboFields);
}
