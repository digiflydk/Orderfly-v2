

'use server';
import { promotionBoundary } from '@/lib/promotion-calendar';
import { savedPromotionTimestamp } from '@/lib/server/promotion-timestamp';

import { revalidatePath, revalidateTag } from 'next/cache';
import { getAdminDb } from '@/lib/firebase-admin';
import { getScopedDocument, listScopedDocuments, mutateScopedDocument } from '@/lib/access/scoped-data';
import { Timestamp } from 'firebase-admin/firestore';
import type { ComboMenu } from '@/types';
import type { z } from 'zod';
import { comboMenuSchema } from '@/lib/combo-schema';
import { redirect } from 'next/navigation';
import { omitUndefinedFields } from '@/lib/firestore-optional-fields';
import { getComboBrandReferences } from '@/lib/superadmin/product-brand-references';
import { promotionDate } from '@/lib/promotion-date';

export type FormState = {
  message: string;
  error: boolean;
  errors?: z.ZodIssue[];
};

export async function createOrUpdateCombo(
  prevState: FormState | null,
  formData: FormData
): Promise<FormState> {
  try {
    const id = formData.get('id') as string | null;

    const safeParseFloat = (value: FormDataEntryValue | null): number | undefined => {
        if (value === null || typeof value !== 'string' || value.trim() === '') {
            return undefined;
        }
        const num = parseFloat(value.replace(',', '.'));
        return isNaN(num) ? undefined : num;
    };

    const rawData: Record<string, any> = {
      brandId: formData.get('brandId'),
      locationIds: formData.getAll('locationIds'),
      comboName: formData.get('comboName'),
      description: formData.get('description'),
      imageUrl: formData.get('imageUrl'),
      pickupPrice: safeParseFloat(formData.get('pickupPrice')),
      deliveryPrice: safeParseFloat(formData.get('deliveryPrice')),
      isActive: formData.has('isActive'),
      isTestData: formData.has('isTestData') ? ['true','on'].includes(String(formData.get('isTestData'))) : undefined,
      orderTypes: formData.getAll('orderTypes'),
      activeDays: formData.getAll('activeDays'),
      tags: formData.getAll('tags'),
      storefrontVersions: formData.has('storefrontVersions') ? formData.getAll('storefrontVersions') : undefined,
      dineInOnly: formData.has('dineInOnly') ? ['true','on'].includes(String(formData.get('dineInOnly'))) : undefined,
      upgradeProductIds: formData.getAll('upgradeProductIds'),
    };

    if (id) rawData.id = id;

    const startDate = formData.get('startDate');
    if (startDate) rawData.startDate = (/^\d{4}-\d{2}-\d{2}$/.test(String(startDate)) ? promotionBoundary(String(startDate), false) : new Date(String(startDate)));
    const endDate = formData.get('endDate');
    if (endDate) rawData.endDate = (/^\d{4}-\d{2}-\d{2}$/.test(String(endDate)) ? promotionBoundary(String(endDate), true) : new Date(String(endDate)));

    const productGroupsJSON = formData.get('productGroups');
    if (typeof productGroupsJSON === 'string' && productGroupsJSON.trim() !== '') {
        let parsedGroups = JSON.parse(productGroupsJSON);
        rawData.productGroups = parsedGroups.map((group: any) => ({
            ...group,
            minSelection: Number(group.minSelection || 0),
            maxSelection: Number(group.maxSelection || 0)
        }));
    } else {
        rawData.productGroups = [];
    }

    const activeTimeSlotsJSON = formData.get('activeTimeSlots');
    if (typeof activeTimeSlotsJSON === 'string' && activeTimeSlotsJSON.trim() !== '') {
        rawData.activeTimeSlots = JSON.parse(activeTimeSlotsJSON);
    } else {
        rawData.activeTimeSlots = [];
    }

    const validatedFields = comboMenuSchema.safeParse(rawData);

    if (!validatedFields.success) {
      console.error('Validation errors:', validatedFields.error.flatten());
      return {
        message: 'Menuen kunne ikke gemmes. Kontrollér felterne.',
        error: true,
        errors: validatedFields.error.issues,
      };
    }

    const comboData = validatedFields.data;

    const allProductIds = comboData.productGroups.flatMap(g => g.productIds);
    if (comboData.upgradeProductIds.some(id => !allProductIds.includes(id))) return {message:'Alle opgraderingsprodukter skal også være valgmuligheder i menuen.',error:true};
    if (new Set(allProductIds).size > 30) return { message: 'En menu kan højst have 30 forskellige produkter.', error: true };

    const dataToSave = { ...comboData, updatedAt: Timestamp.now() } as any;

    if (comboData.startDate) dataToSave.startDate = Timestamp.fromDate(comboData.startDate);
    if (comboData.endDate) dataToSave.endDate = Timestamp.fromDate(comboData.endDate);

    const comboIdToSave = id || getAdminDb().collection('comboMenus').doc().id;
    dataToSave.id = comboIdToSave;

    if (!id) {
      dataToSave.createdAt = Timestamp.now();
    }

    await mutateScopedDocument('comboMenus',comboIdToSave,id?'orderfly.catalog:edit':'orderfly.catalog:create','locations',async(before,tx)=>{
      for (const key of ['startDate', 'endDate'] as const) {
        const day = formData.get(key);
        if (typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)) dataToSave[key] = savedPromotionTimestamp(day, before?.[key], key === 'endDate');
      }
      // Stored orphaned locations are tolerated.
      const liveLocations=[];
      for(const locationId of comboData.locationIds)if((await tx.get(getAdminDb().collection('locations').doc(locationId))).exists)liveLocations.push(locationId);
      for(const productId of new Set(allProductIds)) {
        const product=await tx.get(getAdminDb().collection('products').doc(productId)),data=product.data();
        if(!product.exists||data?.brandId!==comboData.brandId)throw new Error('All selected products must belong to the selected brand.');
        const sold:string[]=Array.isArray(data?.locationIds)?data.locationIds:[];
        // A deactivated (sold-out) product is handled by the storefront at runtime; only an active
        // combo must name products that its locations sell, so an admin can always switch it off.
        if(dataToSave.isActive===true&&sold.length&&liveLocations.some(locationId=>!sold.includes(locationId)))throw new Error(`Produktet "${data?.productName??productId}" sælges ikke på alle combo-menuens lokationer. Tilføj lokationerne på produktet, eller fjern det fra menuen.`);
      }
      const saved: Record<string, unknown> = {...before,...omitUndefinedFields(dataToSave)};
      // An emptied date or price is removed (like upsells), not kept from the previous version.
      for (const key of ['startDate', 'endDate', 'pickupPrice', 'deliveryPrice']) if (formData.get(key) === '') delete saved[key];
      // Fields no longer stored (they went stale when product prices changed and nothing read them).
      for (const key of ['calculatedNormalPricePickup', 'calculatedNormalPriceDelivery', 'priceDifferencePickup', 'priceDifferenceDelivery']) delete saved[key];
      return saved;
    }, true);

  } catch (e) {
    const errorMessage = e instanceof Error ? e.message : 'An unknown error occurred.';
    console.error('Error in createOrUpdateCombo:', e);
    return { message: `Failed to save combo: ${errorMessage}`, error: true };
  }

  revalidatePath('/superadmin/combos');
    revalidateTag('storefront');
  redirect('/superadmin/combos');
}

export async function deleteCombo(comboId: string) {
    try {
        await mutateScopedDocument('comboMenus',comboId,'orderfly.catalog:delete','locations',async(before,tx)=>{
          const references = await getComboBrandReferences(getAdminDb(), before!.brandId, comboId, tx);
          if (references.length) throw new Error(`Menuen bruges af: ${references.join('; ')}. Fjern den derfra før sletning (inaktive er medregnet).`);
          return null;
        });
        revalidatePath("/superadmin/combos");
    revalidateTag('storefront');
        return { message: "Combo deleted successfully.", error: false };
    } catch (e) {
        console.error(e);
        const errorMessage = e instanceof Error ? e.message : 'An unknown error occurred.';
        return { message: `Failed to delete combo: ${errorMessage}`, error: true };
    }
}

export async function getCombos(): Promise<ComboMenu[]> {
  const documents=await listScopedDocuments('comboMenus','orderfly.catalog:view','locations');
  return documents.sort((a,b)=>String(a.data().comboName||'').localeCompare(String(b.data().comboName||''))).map(doc => {
    const data = doc.data();
    return {
      ...data,
      id: doc.id,
      locationIds: Array.isArray(data.locationIds) ? data.locationIds : [],
      startDate: promotionDate(data.startDate)?.toISOString(),
      endDate: promotionDate(data.endDate)?.toISOString(),
      createdAt: promotionDate(data.createdAt) ?? doc.createTime?.toDate() ?? new Date(0),
      updatedAt: promotionDate(data.updatedAt) ?? doc.updateTime?.toDate() ?? new Date(0),
    }
  }) as ComboMenu[];
}

export async function getComboById(comboId: string): Promise<ComboMenu | null> {
    const docSnap = await getScopedDocument('comboMenus',comboId,'orderfly.catalog:view','locations', true);
    if (docSnap) {
        const data = docSnap.data()!;
        return {
            ...data,
            id: docSnap.id,
            locationIds: Array.isArray(data.locationIds) ? data.locationIds : [],
            startDate: promotionDate(data.startDate)?.toISOString(),
            endDate: promotionDate(data.endDate)?.toISOString(),
            createdAt: promotionDate(data.createdAt) ?? docSnap.createTime?.toDate() ?? new Date(0),
            updatedAt: promotionDate(data.updatedAt) ?? docSnap.updateTime?.toDate() ?? new Date(0),
        } as ComboMenu;
    }
    return null;
}
