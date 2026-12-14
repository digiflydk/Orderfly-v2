

'use server';
import { promotionBoundary } from '@/lib/promotion-calendar';
import { savedPromotionTimestamp } from '@/lib/server/promotion-timestamp';

import { revalidatePath, revalidateTag } from 'next/cache';
import { comboEligible } from '@/lib/combo-eligibility';
import { storefrontRows } from '@/lib/storefront-cache';
import { getAdminDb } from '@/lib/firebase-admin';
import { verifiedOrderflyIdentity } from '@/lib/access/orderfly-session';
import { getScopedDocument, listScopedDocuments, mutateScopedDocument } from '@/lib/access/scoped-data';
import { Timestamp } from 'firebase-admin/firestore';
import type { ComboMenu, Product, Category, ProductForMenu } from '@/types';
import { z } from 'zod';
import { comboProductAdjustmentsSchema, validComboAdjustmentKeys } from '@/lib/combo-pricing-schema';
import { redirect } from 'next/navigation';
import { getProductsByIds } from '../products/actions';
import { optionalComboImageUrl } from '@/lib/optional-image-url';
import { omitUndefinedFields } from '@/lib/firestore-optional-fields';
import { promotionDate } from '@/lib/promotion-date';

const productGroupSchema = z.object({
  id: z.string(),
  productPriceAdjustments: comboProductAdjustmentsSchema,
  groupName: z.string().min(1, "Group name is required."),
  productIds: z.array(z.string()).min(1, "Each group must have at least one product."),
  minSelection: z.coerce.number().min(0, "Min selection must be 0 or more."),
  maxSelection: z.coerce.number().min(0, "Max selection must be 0 or more."),
}).refine(validComboAdjustmentKeys, {message: 'Supplements must refer to selected products.', path: ['productPriceAdjustments']}).refine(data => data.maxSelection === 0 || data.maxSelection >= data.minSelection, {
    message: "Max selection must be 0 (for unlimited) or greater than or equal to min selection.",
    path: ["maxSelection"],
});

const activeTimeSlotSchema = z.object({
  start: z.string(),
  end: z.string(),
});

const comboMenuSchema = z.object({
    id: z.string().optional(),
    brandId: z.string().min(1, 'A brand must be selected.'),
    locationIds: z.array(z.string()).min(1, 'At least one location must be selected.'),
    comboName: z.string().min(2, 'Combo name must be at least 2 characters.'),
    description: z.string().optional(),
    imageUrl: optionalComboImageUrl,
    pickupPrice: z.coerce.number().min(0, "Price must be a non-negative number.").optional(),
    deliveryPrice: z.coerce.number().min(0, "Price must be a non-negative number.").optional(),
    isActive: z.boolean().default(true),
    startDate: z.date().optional(),
    endDate: z.date().optional(),
    activeDays: z.array(z.string()).optional().default([]),
    activeTimeSlots: z.array(activeTimeSlotSchema).optional().default([]),
    orderTypes: z.array(z.enum(['pickup', 'delivery'])).min(1, 'At least one order type must be selected.'),
    tags: z.array(z.enum(['Popular', 'Recommended', 'Campaign'])).optional().default([]),
    isTestData: z.boolean().optional(),
    storefrontVersions: z.array(z.enum(['v1', 'v2'])).min(1).optional(),
    dineInOnly: z.boolean().optional(),
    upgradeProductIds: z.array(z.string()).max(30).default([]),
    productGroups: z.array(productGroupSchema).min(1, 'At least one product group must be configured.'),
}).refine(data => data.pickupPrice !== undefined || data.deliveryPrice !== undefined, {
    message: "At least one price (Pickup or Delivery) must be provided.",
    path: ["pickupPrice"],
}).refine(data => {
    return !(data.orderTypes.includes('pickup') && (data.pickupPrice === undefined || data.pickupPrice === null));
}, {
    message: "Pickup price must be set if pickup is an available order type.",
    path: ["pickupPrice"],
}).refine(data => {
    return !(data.orderTypes.includes('delivery') && (data.deliveryPrice === undefined || data.deliveryPrice === null));
}, {
    message: "Delivery price must be set if delivery is an available order type.",
    path: ["deliveryPrice"],
});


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
    await verifiedOrderflyIdentity();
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
        message: 'Validation failed. Check your inputs.',
        error: true,
        errors: validatedFields.error.issues,
      };
    }

    const comboData = validatedFields.data;

    const allProductIds = comboData.productGroups.flatMap(g => g.productIds);
    if (comboData.upgradeProductIds.some(id => !allProductIds.includes(id))) return {message:'Every upgrade product must also be an option in this combo.',error:true};
    if (allProductIds.length === 0) {
      return { message: "Combo must contain at least one product.", error: true };
    }

    if (allProductIds.length > 30) {
        return { message: "Cannot fetch more than 30 products for a combo.", error: true };
    }

    const products = await getProductsByIds(allProductIds, comboData.brandId);

    if(allProductIds.some(id => !products.some(p => p.id === id && p.brandId === comboData.brandId))) {
      return { message: "Error: All selected products must belong to the selected brand.", error: true };
    }

    const calculateNormalPriceForType = (priceType: 'pickup' | 'delivery'): number => {
      return comboData.productGroups.reduce((total, group) => {
          const highestPricedProductInGroup = group.productIds.reduce((maxPrice, productId) => {
              const product = products.find(p => p.id === productId);
              if (!product) return maxPrice;
              const price = priceType === 'delivery' ? (product.priceDelivery ?? product.price) : product.price;
              return Math.max(maxPrice, price);
          }, 0);
          return total + (highestPricedProductInGroup * group.minSelection); // Using minSelection for this calculation
      }, 0);
    }

    const calculatedNormalPricePickup = calculateNormalPriceForType('pickup');
    const calculatedNormalPriceDelivery = calculateNormalPriceForType('delivery');

    const priceDifferencePickup = typeof comboData.pickupPrice === 'number' ? calculatedNormalPricePickup - comboData.pickupPrice : undefined;
    const priceDifferenceDelivery = typeof comboData.deliveryPrice === 'number' ? calculatedNormalPriceDelivery - comboData.deliveryPrice : undefined;

      const dataToSave = {
        ...comboData,
        calculatedNormalPricePickup,
        calculatedNormalPriceDelivery,
        priceDifferencePickup,
        priceDifferenceDelivery,
        updatedAt: Timestamp.now(),
      } as any;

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
      for(const productId of new Set(allProductIds)) {
        const product=await tx.get(getAdminDb().collection('products').doc(productId));
        if(!product.exists||product.data()?.brandId!==comboData.brandId)throw new Error('All selected products must belong to the selected brand.');
      }
      return {...before,...omitUndefinedFields(dataToSave)};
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
        await mutateScopedDocument('comboMenus',comboId,'orderfly.catalog:delete','locations',()=>null);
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

export async function getActiveCombosForLocation(locationId: string): Promise<ComboMenu[]> {
    const now = new Date();


    const rows = await storefrontRows('comboMenus', '', locationId);
    const allCombos = rows.map((data: any) => {
      return {
        ...data,
        id: data.id,
        startDate: data.startDate ? new Date(data.startDate).toISOString() : undefined,
        endDate: data.endDate ? new Date(data.endDate).toISOString() : undefined,
        createdAt: data.createdAt ? new Date(data.createdAt) : new Date(),
        updatedAt: data.updatedAt ? new Date(data.updatedAt) : new Date(),
      } as ComboMenu
    });

    return allCombos.filter(combo => comboEligible(combo, {locationId, now}));
}
