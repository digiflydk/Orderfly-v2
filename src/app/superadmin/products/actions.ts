
'use server';

import 'server-only';

import { revalidatePath, revalidateTag } from 'next/cache';
import { z } from 'zod';
import { catalogIdentifier, requiredGroupError, toppingOverridesSchema, uncompletableAt, validateToppingOverrides } from '@/lib/superadmin/topping-catalog-schema';
import { locationOpen } from '@/lib/catalog/read-model';
import { toppingConditionsSchema, validateToppingConditions } from '@/lib/topping-condition-validation';
import type { Topping, ToppingGroup } from '@/types';
import { createHash } from 'node:crypto';
import { requireOrderflyAccess, verifiedOrderflyIdentity } from '@/lib/access/orderfly-session';
import { authorizeTransaction, documentScope, getScopedDocument, listScopedDocuments, mutateScopedDocument } from '@/lib/access/scoped-data';
import { uploadProductImage } from '@/lib/superadmin/product-image-storage';
import { getProductBrandReferences } from '@/lib/superadmin/product-brand-references';
import type { Product, ProductForMenu } from '@/types';
import * as admin from 'firebase-admin';
import { menuProduct } from '@/lib/server/menu-payload';
import { upsellClientData } from '@/lib/upsell-serialization';
import type { ProductTranslation } from '@/lib/menu-card/schema';
import { productCreateSchema, productUpdateSchema } from '@/lib/superadmin/product-schema';
import { getAdminDb } from '@/lib/firebase-admin';

type ActionOk = { ok: true; id: string };
type ActionErr = { ok: false; error: { message: string, code?: string, detail?: string } };
export type FormState = ActionOk | ActionErr | null;

async function fingerprintCreationRequest(
  productData: Record<string, unknown>,
  image: FormDataEntryValue | null,
): Promise<string> {
  const normalized = {
    ...productData,
    locationIds: [...(productData.locationIds as string[])].sort(),
    toppingGroupIds: [...(productData.toppingGroupIds as string[])],
    allergenIds: [...(productData.allergenIds as string[])].sort(),
    // Production Server Actions can represent an untouched file input as a
    // named, zero-byte File. Only bytes make this an actual upload.
    image: image instanceof File && image.size > 0
      ? {
          type: image.type,
          size: image.size,
          digest: createHash('sha256')
            .update(Buffer.from(await image.arrayBuffer()))
            .digest('hex'),
        }
      : null,
  };
  return createHash('sha256').update(JSON.stringify(normalized)).digest('hex');
}

/** Merges submitted English text into the stored translations; empty text removes a key, null removes the map. */
function mergeEnglish(stored: Product['translations'], english: Partial<ProductTranslation>): Product['translations'] | null {
  const en = Object.fromEntries(Object.entries({ ...stored?.en, ...english }).filter(([, value]) => value));
  const { en: _previous, ...others } = stored ?? {};
  const next = Object.keys(en).length ? { ...others, en } : others;
  return Object.keys(next).length ? next : null;
}


export async function createOrUpdateProduct(prevState: FormState | null, formData: FormData): Promise<FormState> {
    const id = formData.get('id')?.toString();
    const schema = id ? productUpdateSchema : productCreateSchema;
    const rawData: Record<string, unknown> = Object.fromEntries(formData);
    // HTML forms use the same name for each checked box, including a single choice.
    for (const key of ['locationIds', 'toppingGroupIds', 'allergenIds']) {
      rawData[key] = [...new Set([...formData.getAll(key), ...formData.getAll(`${key}[]`)])];
    }

    const parsed = schema.safeParse(rawData);

    if (!parsed.success) {
      const flatErrors = parsed.error.flatten();
      const errorMessages = Object.entries(flatErrors.fieldErrors)
        .map(([field, errors]) => `${field}: ${errors.join(', ')}`)
        .join('; ');
      return {
        ok: false,
        error: { message: `Ugyldige felter: ${errorMessages}` },
      };
    }
    
    const { id: validatedId, creationKey, originalBrandId, imageUrl: _imageUrl, enProductName, enDescription, ...productData } = parsed.data;
    // An emptied optional price removes the stored override on edit.
    const clearedPrices = id ? (['priceDelivery', 'priceMenuCard'] as const).filter(key => formData.get(key) === '') : [];
    const english: Partial<ProductTranslation> | undefined = enProductName === undefined && enDescription === undefined ? undefined
      : Object.fromEntries(Object.entries({ productName: enProductName, description: enDescription }).filter(([, value]) => value !== undefined));
    
    // For updates, filter out undefined values to prevent overwriting existing data.
    const toWrite: Partial<Product> = Object.fromEntries(
      Object.entries(productData).filter(([, value]) => value !== undefined),
    );

    try {
      const permission = `orderfly.catalog:${id ? 'edit' : 'create'}`;
      const identity = await verifiedOrderflyIdentity();
      await requireOrderflyAccess(productData.brandId, productData.locationIds.length ? productData.locationIds : null, permission);
      const db = getAdminDb();
      const brand = await db.collection('brands').doc(productData.brandId).get();
      if (!brand.exists) throw new Error('Det valgte brand findes ikke længere.');
      const ref = id || creationKey
        ? db.collection('products').doc(id || creationKey!)
        : db.collection('products').doc();
      const existing = await ref.get();
      const image = formData.get('imageUrl');
      const creationFingerprint = !id && creationKey
        ? await fingerprintCreationRequest({ ...productData, english }, image)
        : undefined;
      if (id && !existing.exists) throw new Error('Produktet findes ikke længere.');
      if (id) {
        const currentBrandId = existing.data()?.brandId;
        await requireOrderflyAccess(currentBrandId, existing.data()?.locationIds?.length ? existing.data()!.locationIds : null, 'orderfly.catalog:edit');
        // Compare the submitted source with the stored brand, separately from permission checks.
        if ((originalBrandId !== undefined && originalBrandId !== currentBrandId) ||
            (currentBrandId !== productData.brandId && originalBrandId !== currentBrandId)) {
          throw new Error('Produktets brand er ændret. Genindlæs produktet, før du gemmer.');
        }
        if (currentBrandId !== productData.brandId) {
          const references = await getProductBrandReferences(db, currentBrandId, ref.id);
          if (references.length > 0) {
            return { ok: false, error: {
              code: 'product/brand-in-use',
              message: `Brandet kan ikke skiftes, mens produktet bruges af: ${references.join('; ')}. Fjern eller erstat referencerne i det oprindelige brand først, og prøv igen (inaktive er medregnet). Dine indtastninger er bevaret.`,
            } };
          }
        }
      }
      // The same form retries the same creation key after a lost response.
      if (!id && existing.exists) {
        if (existing.data()?.creationKey !== creationKey ||
            existing.data()?.brandId !== productData.brandId ||
            existing.data()?.creationFingerprint !== creationFingerprint) {
          throw new Error('Oprettelsen er allerede gemt med andre værdier. Åbn en ny produktformular.');
        }
        return { ok: true, id: ref.id };
      }
      const brandLocations = await db.collection('locations').where('brandId', '==', productData.brandId).get();
      const brandLocationIds = new Set(brandLocations.docs.map(doc => doc.id));
      if (productData.locationIds.some(locationId => !brandLocationIds.has(locationId))) {
        throw new Error('Alle valgte lokationer skal høre til det valgte brand.');
      }
      const category = await db.collection('categories').doc(productData.categoryId).get();
      const categoryLocations: string[] = category.data()?.locationIds || [];
      // "All brand locations" means the brand's open locations; a closed one sells nothing.
      const requiredLocationIds = productData.locationIds.length > 0
        ? productData.locationIds
        : brandLocations.docs.filter(doc => locationOpen(doc.data())).map(doc => doc.id);
      if (!category.exists || brandLocationIds.size === 0 ||
          requiredLocationIds.some(locationId => !categoryLocations.includes(locationId))) {
        throw new Error('Kategorien skal høre til brandet og være tilgængelig på de valgte lokationer.');
      }
      const groupDocs = productData.toppingGroupIds.length
        ? await db.getAll(...productData.toppingGroupIds.map(groupId => db.collection('topping_groups').doc(groupId))) : [];
      if (groupDocs.some(group => !group.exists || !group.data()?.locationIds?.some((locationId: string) => brandLocationIds.has(locationId)))) {
        throw new Error('Alle tilvalgsgrupper skal høre til det valgte brand.');
      }
      const conditionGroups = groupDocs.map(group => ({ ...group.data(), id: group.id } as ToppingGroup));
      const overrides = toppingOverridesSchema.parse(productData.toppingOverrides ?? existing.data()?.toppingOverrides ?? {});
      if (productData.toppingOverrides !== undefined) toWrite.toppingOverrides = overrides;
      const overrideDocs = await Promise.all(Object.keys(overrides).map(optionId => db.collection('toppings').doc(optionId).get()));
      const overrideOptions = overrideDocs.filter(doc=>doc.exists).map(doc=>({...doc.data(),id:doc.id} as Topping));
      const overrideError = validateToppingOverrides(overrides,productData.toppingGroupIds,conditionGroups,overrideOptions,requiredLocationIds);
      if (overrideError) throw new Error(overrideError);
      const conditions = toppingConditionsSchema.parse(productData.toppingGroupConditions ?? existing.data()?.toppingGroupConditions ?? {});
      const triggerIds = [...new Set(Object.values(conditions).flat())];
      const triggerDocs = triggerIds.length ? await db.getAll(...triggerIds.map(trigger => db.collection('toppings').doc(trigger))) : [];
      const conditionToppings = triggerDocs.filter(doc => doc.exists && (!doc.data()?.brandId || doc.data()?.brandId === productData.brandId))
        .map(doc => ({ ...doc.data(), id: doc.id } as Topping));
      const conditionError = validateToppingConditions(conditions, productData.toppingGroupIds, conditionGroups, conditionToppings, requiredLocationIds);
      if (conditionError) throw new Error(conditionError);
      const allergenDocs = productData.allergenIds.length
        ? await db.getAll(...productData.allergenIds.map(allergenId => db.collection('allergens').doc(allergenId))) : [];
      if (allergenDocs.some(allergen => !allergen.exists)) throw new Error('Et valgt allergen findes ikke længere.');
      // A deactivated allergen stays on products that have it, but cannot be newly selected.
      const storedAllergenIds: unknown[] = existing.data()?.allergenIds ?? [];
      if (allergenDocs.some(allergen => allergen.data()?.isActive !== true && !storedAllergenIds.includes(allergen.id))) throw new Error('Et deaktiveret allergen kan ikke vælges på produktet.');

      if (image instanceof File && image.size > 0) {
        toWrite.imageUrl = await uploadProductImage(image, productData.brandId, ref.id);
      } else if (typeof image === 'string' && image && image !== existing.data()?.imageUrl) {
        throw new Error('Upload en billedfil i stedet for et eksternt billedlink.');
      }
      // With no replacement file, omit imageUrl entirely to preserve the stored image.
      const now = new Date();
      try {
      await db.runTransaction(async tx => {
        const current = await tx.get(ref);
        if (id && current.exists && current.data()?.brandId !== productData.brandId) {
          const linkedOptions = await tx.get(db.collection('toppings').where('productId', '==', id).limit(1));
          if (!linkedOptions.empty) throw new Error('Produktet bruges som tilvalg og kan ikke flyttes til et andet brand.');
        }
        // Re-read associations inside the write transaction. Group deletion and
        // option edits cannot race a new product reference into existence.
        const currentGroups: ToppingGroup[] = [];
        for (const groupId of productData.toppingGroupIds) {
          const group = await tx.get(db.collection('topping_groups').doc(groupId));
          if (!group.exists || !group.data()?.locationIds?.some((location:string)=>brandLocationIds.has(location))) throw new Error('Tilvalgsgruppen er ændret. Genindlæs produktet.');
          currentGroups.push({...group.data(),id:group.id} as ToppingGroup);
        }
        const currentOptions: Topping[] = [];
        for (const optionId of [...new Set([...Object.keys(overrides),...triggerIds])]) {
          const option = await tx.get(db.collection('toppings').doc(optionId));
          if (option.exists) currentOptions.push({...option.data(),id:option.id} as Topping);
        }
        const currentOverrideError=validateToppingOverrides(overrides,productData.toppingGroupIds,currentGroups,currentOptions,requiredLocationIds);
        const currentConditionError=validateToppingConditions(conditions,productData.toppingGroupIds,currentGroups,currentOptions,requiredLocationIds);
        if(currentOverrideError||currentConditionError)throw new Error(currentOverrideError||currentConditionError!);
        // Hiding options must leave every required group completable where the product is sold.
        for (const group of currentGroups.filter(group => group.minSelection > 0 && currentOptions.some(option => option.groupId === group.id && overrides[option.id]?.isAvailable === false))) {
          const options = await tx.get(db.collection('toppings').where('groupId', '==', group.id).limit(101));
          if (uncompletableAt(group, options.docs.map(option => ({...option.data(), id: option.id})), { toppingOverrides: overrides }, requiredLocationIds).length) throw new Error(requiredGroupError);
        }
        if (id) {
          if (!current.exists || !current.updateTime?.isEqual(existing.updateTime!)) throw Object.assign(new Error('The product changed while saving.'), { code: 'failed-precondition' });
          await authorizeTransaction(tx, identity, current.data()!, 'orderfly.catalog:edit', 'locations');
          await authorizeTransaction(tx, identity, { ...current.data(), ...toWrite }, 'orderfly.catalog:edit', 'locations');
          const translations = english && mergeEnglish(current.data()?.translations, english);
          tx.update(ref, {
            ...toWrite,
            ...Object.fromEntries(clearedPrices.map(key => [key, admin.firestore.FieldValue.delete()])),
            ...(english ? { translations: translations ?? admin.firestore.FieldValue.delete() } : {}),
            updatedAt: now,
          });
        } else {
          await authorizeTransaction(tx, identity, productData, 'orderfly.catalog:create', 'locations');
          if (current.exists) {
            if (!creationKey || current.data()?.creationKey !== creationKey || current.data()?.brandId !== productData.brandId || current.data()?.creationFingerprint !== creationFingerprint) throw new Error('Oprettelsen er allerede gemt med andre værdier.');
            return;
          }
          const translations = english && mergeEnglish(undefined, english);
          tx.create(ref, { ...toWrite, ...(translations ? { translations } : {}), id: ref.id, ...(creationKey ? { creationKey } : {}), ...(creationFingerprint ? { creationFingerprint } : {}), isActive: toWrite.isActive ?? false, createdAt: now, updatedAt: now });
        }
      });
      } catch (error) {
        // A committed creation may lose its acknowledgement. Recheck current
        // authority and the exact saved payload before acknowledging that retry.
        if (id || !creationKey) throw error;
        await requireOrderflyAccess(productData.brandId, productData.locationIds.length ? productData.locationIds : null, permission);
        const saved = await ref.get();
        if (saved.data()?.creationKey !== creationKey || saved.data()?.brandId !== productData.brandId ||
            saved.data()?.creationFingerprint !== creationFingerprint) throw error;
      }
      // A cache failure must not turn a committed write into a misleading save error.
      try {
        revalidatePath('/superadmin/products');
        revalidateTag('storefront');
      } catch (error) {
        console.error('[products.createOrUpdate] Cache refresh failed', error);
      }
      return { ok: true, id: ref.id };
    } catch (error) {
      const e = error as { code?: string | number; message?: string; stack?: string } | undefined;
      if (id && (e?.code === 9 || e?.code === 'failed-precondition')) {
        return { ok: false, error: { code: 'product/stale-edit', message: 'Produktet blev ændret, mens du gemte. Genindlæs det, og prøv igen. Dine indtastninger er bevaret.' } };
      }
      console.error('[products.createOrUpdate] Save failed', {
        message: e?.message,
        code: e?.code,
        stack: e?.stack,
      });
      return {
        ok: false,
        error: {
          message: 'Produktet kunne ikke gemmes',
          code: String(e?.code ?? 'unknown'),
          detail: e?.message ?? 'Ingen detaljer',
        },
      };
    }
}


// --- OTHER ACTIONS ---

export async function deleteProduct(productId: string) {
    try {
        const db = getAdminDb();
        await mutateScopedDocument('products', productId, 'orderfly.catalog:delete', 'locations', async (before, tx) => {
          const links = await tx.get(db.collection('toppings').where('productId', '==', productId).limit(1));
          if (!links.empty) throw new Error('Produktet bruges som tilvalg. Fjern produktreferencen før sletning.');
          // Checked after authorization, so reference names are only shown to someone allowed to delete.
          const references = await getProductBrandReferences(db, before!.brandId, productId, tx);
          if (references.length) throw new Error(`Produktet bruges af: ${references.join('; ')}. Fjern det derfra før sletning (inaktive er medregnet).`);
          return null;
        });
        revalidatePath('/superadmin/products');
        revalidateTag('storefront');
        return { message: 'Produktet er slettet.', error: false };
    } catch (e) {
        console.error(e);
        const errorMessage = e instanceof Error ? e.message : 'Der opstod en ukendt fejl.';
        return { message: `Produktet kunne ikke slettes: ${errorMessage}`, error: true };
    }
}

export async function updateProductSortOrder(orderedProducts: {id: string, sortOrder: number}[]) {
    try {
        const db = getAdminDb();
        const rows = z.array(z.object({ id: catalogIdentifier, sortOrder: z.number().int().min(0) }).strict()).max(400).parse(orderedProducts);
        if (new Set(rows.map(row => row.id)).size !== rows.length) throw new Error('Et produkt er valgt to gange.');
        const identity = await verifiedOrderflyIdentity();
        await db.runTransaction(async tx => {
          const updates = [];
          for (const row of rows) {
            const ref = db.collection('products').doc(row.id), saved = await tx.get(ref);
            if (!saved.exists) throw new Error('Produktet findes ikke.');
            await authorizeTransaction(tx, identity, saved.data()!, 'orderfly.catalog:edit', 'locations');
            updates.push({ ref, sortOrder: row.sortOrder });
          }
          for (const row of updates) tx.update(row.ref, { sortOrder: row.sortOrder });
        });
        revalidatePath('/superadmin/products');
        revalidateTag('storefront');
        return { message: 'Rækkefølgen er gemt.', error: false };
    } catch(e) {
        const errorMessage = e instanceof Error ? e.message : 'Der opstod en ukendt fejl.';
        return { message: `Rækkefølgen kunne ikke gemmes: ${errorMessage}`, error: true };
    }
}

export async function getProducts(): Promise<Product[]> {
    // New/imported products may not have sortOrder yet; orderBy would omit them.
    const querySnapshot = { docs: await listScopedDocuments('products', 'orderfly.catalog:view', 'locations') };
    const products = querySnapshot.docs.map(doc => upsellClientData({ ...doc.data(), id: doc.id })) as Product[];
    const order = (product: Product) => Number.isFinite(product.sortOrder) ? product.sortOrder! : Number.MAX_SAFE_INTEGER;
    return products.sort((a, b) => order(a) - order(b) || a.id.localeCompare(b.id));
}

export async function getProductById(productId: string): Promise<Product | null> {
    const docSnap = await getScopedDocument('products', productId, 'orderfly.catalog:view', 'locations');
    if (docSnap) {
        return upsellClientData({ ...docSnap.data(), id: docSnap.id }) as Product;
    }
    return null;
}

/** Admin selectors may include inactive products; every record is checked against its own scope. */
export async function getProductsByIds(productIds: string[], brandId?: string): Promise<ProductForMenu[]> {
    const ids = [...new Set(z.array(catalogIdentifier).max(500).parse(productIds))];
    await verifiedOrderflyIdentity();
    if (!ids.length) return [];
    const db = getAdminDb();
    const docs = (await db.getAll(...ids.map(id => db.collection('products').doc(id)))).filter(doc => doc.exists);
    // The same check getScopedDocument applies, once per distinct scope.
    const checks = new Map<string, Promise<unknown>>();
    for (const doc of docs) {
      const scope = documentScope(doc.data()!, 'locations');
      const key = JSON.stringify([scope.brandId, scope.locationIds?.slice().sort() ?? null]);
      if (!checks.has(key)) checks.set(key, requireOrderflyAccess(scope.brandId, scope.locationIds, 'orderfly.catalog:view'));
    }
    await Promise.all(checks.values());
    return docs.filter(doc => !brandId || doc.data()?.brandId === brandId)
      .map(doc => menuProduct({ ...doc.data(), id: doc.id } as Product));
}

/**
 * Copies products within their own brand to other locations. Combo menus, discounts and
 * topping groups belong to the brand, so a copy into another brand would carry broken
 * references. Copies start inactive, named "(kopi)", next to the source in the list.
 */
export async function duplicateProducts({
  productIds,
  targetBrandId,
  targetLocationIds,
}: {
  productIds: string[];
  targetBrandId: string;
  targetLocationIds: string[];
}): Promise<{ success: boolean; message: string }> {
  try {
    const input = z.object({ productIds: z.array(catalogIdentifier).min(1).max(100), targetBrandId: catalogIdentifier, targetLocationIds: z.array(catalogIdentifier).max(100) }).parse({ productIds, targetBrandId, targetLocationIds });
    const ids = [...new Set(input.productIds)];
    const identity = await verifiedOrderflyIdentity(), db = getAdminDb();
    const locations = [...new Set(input.targetLocationIds)];
    await requireOrderflyAccess(input.targetBrandId, locations.length ? locations : null, 'orderfly.catalog:create');
    await db.runTransaction(async tx => {
      const targetLocations = await tx.get(db.collection('locations').where('brandId', '==', input.targetBrandId));
      const requiredLocations = locations.length ? locations : targetLocations.docs.filter(doc => locationOpen(doc.data())).map(doc => doc.id);
      if (!requiredLocations.length) throw new Error('Brandet skal have en aktiv lokation, før produkter kan kopieres.');
      const copies = [];
      for (const id of ids) {
        const source = await tx.get(db.collection('products').doc(id));
        if (!source.exists) throw new Error('Et valgt produkt findes ikke længere.');
        const original = source.data()!;
        await authorizeTransaction(tx, identity, original, 'orderfly.catalog:view', 'locations');
        if (original.brandId !== input.targetBrandId) throw new Error('Produkter kan kun kopieres inden for deres eget brand.');
        const target: Record<string, any> = { ...original, locationIds: locations };
        await authorizeTransaction(tx, identity, target, 'orderfly.catalog:create', 'locations');
        const category = await tx.get(db.collection('categories').doc(catalogIdentifier.parse(original.categoryId)));
        if (!category.exists || requiredLocations.some(location => !category.data()?.locationIds?.includes(location))) throw new Error('Produktets kategori skal være tilgængelig på alle valgte lokationer.');
        const groupIds: string[] = original.toppingGroupIds || [];
        const copyGroups: ToppingGroup[] = [];
        for (const groupId of groupIds) {
          const group = await tx.get(db.collection('topping_groups').doc(catalogIdentifier.parse(groupId)));
          if (!group.exists || requiredLocations.some(location => !group.data()?.locationIds?.includes(location))) throw new Error('Tilvalgsgrupperne skal være tilgængelige på alle valgte lokationer.');
          copyGroups.push({ ...group.data(), id: group.id } as ToppingGroup);
        }
        const copyOverrides = toppingOverridesSchema.parse(original.toppingOverrides ?? {});
        const copyConditions = toppingConditionsSchema.parse(original.toppingGroupConditions ?? {});
        const copyOptions: Topping[] = [];
        for (const optionId of new Set([...Object.keys(copyOverrides), ...Object.values(copyConditions).flat()])) {
          const option = await tx.get(db.collection('toppings').doc(optionId));
          if (option.exists) copyOptions.push({ ...option.data(), id: option.id } as Topping);
        }
        const copyError = validateToppingOverrides(copyOverrides, groupIds, copyGroups, copyOptions, requiredLocations)
          || validateToppingConditions(copyConditions, groupIds, copyGroups, copyOptions, requiredLocations);
        if (copyError) throw new Error(copyError);
        // A copy is a new creation. It must not inherit a previous form's
        // idempotency key, which could acknowledge an unrelated retry.
        const { id: _id, creationKey: _key, creationFingerprint: _fingerprint, ...data } = target;
        const ref = db.collection('products').doc(), now = new Date();
        copies.push({ ref, data: {
          ...data, id: ref.id, productName: `${original.productName ?? ''} (kopi)`, isActive: false,
          ...(original.translations?.en?.productName ? { translations: { ...original.translations, en: { ...original.translations.en, productName: `${original.translations.en.productName} (kopi)` } } } : {}),
          sortOrder: original.sortOrder ?? 9999, createdAt: now, updatedAt: now,
        } });
      }
      for (const copy of copies) tx.create(copy.ref, copy.data);
    });
    revalidatePath('/superadmin/products');
    revalidateTag('storefront');
    return { success: true, message: `${ids.length} produkt(er) kopieret som inaktive kopier.` };
  } catch (error) {
    return { success: false, message: error instanceof Error ? error.message : 'Produkterne kunne ikke kopieres.' };
  }
}
