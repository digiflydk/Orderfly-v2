
'use server';
import { upsellRead } from '@/lib/server/upsell-request-cache';
import { publicMenuProducts } from '@/lib/server/menu-products';
import { upsellCart, type UpsellCartItem } from '@/lib/server/upsell-cart';
import { upsellTriggered, upsellParentEligible, compareUpsells, upsellExcluded, upsellHeading } from '@/lib/upsell-rules';
import { getActiveStandardDiscounts } from '@/app/superadmin/standard-discounts/actions';
import { linkedCartProductIds } from '@/lib/server/upsell-linked-options';
import { promotionBoundary } from '@/lib/promotion-calendar';
import { savedPromotionTimestamp } from '@/lib/server/promotion-timestamp';

import { verifiedOrderflyIdentity } from '@/lib/access/orderfly-session';
import { getScopedDocument, listScopedDocuments, mutateScopedDocument } from '@/lib/access/scoped-data';
import { listLocationCatalog } from '@/lib/access/location-catalog';
import { scheduledNow } from '@/lib/promotion-schedule';
import { promotionDate } from '@/lib/promotion-date';
import { upsellClientData } from '@/lib/upsell-serialization';
import { revalidatePath } from 'next/cache';
import { getAdminDb, admin } from '@/lib/firebase-admin';
import type { Upsell, Product, Category, CartItem, ProductForMenu, Brand, Location } from '@/types';
import { z, type ZodIssue } from 'zod';
import { redirect } from 'next/navigation';
import { orderableOnline } from '@/lib/online-product';
import { readSoldOutProductIds } from '@/lib/server/sold-out';

const activeTimeSlotSchema = z.object({
  start: z.string(),
  end: z.string(),
});

const triggerConditionSchema = z.object({
  id: z.string(),
  type: z.enum([
    'product_in_cart',
    'category_in_cart',
    'cart_value_over',
    'combo_in_cart',
    'product_tag_in_cart',
  ]),
  referenceId: z.string().min(1, 'A reference value is required.'),
  minQuantity: z.number().int().min(1).max(999).optional(),
  maxQuantity: z.number().int().min(1).max(999).optional(),
}).refine(v => !v.maxQuantity || v.maxQuantity >= (v.minQuantity ?? 1), {message:'Maksimum skal være mindst minimum.',path:['maxQuantity']})
  .refine(v => v.type !== 'cart_value_over' || (/^\d+(\.\d+)?$/.test(v.referenceId) && Number.isFinite(Number(v.referenceId))), {message:'Kurvens værdi skal være et beløb i kroner.',path:['referenceId']})
  .refine(v => v.type !== 'product_tag_in_cart' || ['Popular', 'Recommended', 'Campaign'].includes(v.referenceId), {message:'Vælg et gyldigt mærke.',path:['referenceId']});

/**
 * Every product, category and combo menu the campaign names must be the brand's (a legacy category without brand is shared).
 * Offers and triggers must exist. A deleted record left in an exclusion list (the form cannot show it) is dropped on save
 * instead of blocking the campaign.
 */
async function foreignUpsellReferences(db: FirebaseFirestore.Firestore, tx: FirebaseFirestore.Transaction, data: z.infer<typeof upsellSchema>): Promise<boolean> {
  const triggers = (type: string) => data.triggerConditions.filter(t => t.type === type).map(t => t.referenceId);
  const lists = [
    { collection: 'products', required: [...data.offerProductIds, ...triggers('product_in_cart')], excluded: 'excludeProductIds' },
    { collection: 'categories', required: [...data.offerCategoryIds, ...triggers('category_in_cart')], excluded: 'excludeCategoryIds' },
    { collection: 'comboMenus', required: triggers('combo_in_cart'), excluded: 'excludeComboIds' },
  ] as const;
  for (const { collection, required, excluded } of lists) {
    const ids = [...new Set([...required, ...data[excluded]])];
    if (!ids.length) continue;
    if (ids.some(value => !/^[^/]{1,160}$/.test(value))) return true;
    const rows = await Promise.all(ids.map(value => tx.get(db.collection(collection).doc(value))));
    const missing = new Set(ids.filter((_, index) => !rows[index].exists));
    if (required.some(value => missing.has(value))) return true;
    if (rows.some(row => row.exists && row.data()?.brandId !== data.brandId && !(collection === 'categories' && row.data()?.brandId == null))) return true;
    data[excluded] = data[excluded].filter(value => !missing.has(value));
  }
  return false;
}

const upsellSchema = z.object({
 afterUpsellId: z.string().max(160).optional().default(''),
 automaticBadges: z.boolean().optional().default(true),
 badgeOverrides: z.record(z.enum(['popular','recommended','none'])).optional().default({}),
 controlPercent: z.coerce.number().int().min(0).max(50).optional().default(10),
    id: z.string().optional(),
    brandId: z.string().min(1, 'A brand must be selected.'),
    locationIds: z.array(z.string()).min(1, 'At least one location must be selected.'),
    upsellName: z.string().min(2, 'Upsell name must be at least 2 characters.'),
 headingSingular: z.string().max(160).optional(),
 headingPlural: z.string().max(160).optional(),
    priority: z.coerce.number().int().min(0).max(9999).default(0),
    description: z.string().optional().nullable(),
    imageUrl: z.string().url({ message: "Please enter a valid URL." }).optional().or(z.literal('')).nullable(),

    offerType: z.enum(['product', 'category']),
    offerProductIds: z.array(z.string()).optional().default([]),
    offerCategoryIds: z.array(z.string()).optional().default([]),

    discountType: z.enum(['none', 'percentage', 'fixed_amount']),
    discountValue: z.coerce.number({ invalid_type_error: 'Indtast et gyldigt tal.' }).finite('Indtast et endeligt tal.').positive('Rabatten skal være større end 0.').optional(),

    excludeProductIds: z.array(z.string().min(1).max(160)).max(500).default([]),
excludeCategoryIds: z.array(z.string().min(1).max(160)).max(500).default([]),
excludeComboIds: z.array(z.string().min(1).max(160)).max(500).default([]),
triggerConditions: z.array(triggerConditionSchema).min(1, 'At least one trigger condition is required.'),

    orderTypes: z.array(z.enum(['pickup', 'delivery'])).min(1, 'At least one order type must be selected.'),
    activeDays: z.array(z.string()).optional().default([]),
    activeTimeSlots: z.array(activeTimeSlotSchema).optional().default([]),
    startDate: z.date().optional(),
    endDate: z.date().optional(),
    isActive: z.boolean().default(true),
    tags: z.array(z.enum(['Popular', 'Recommended', 'Campaign'])).optional().default([]),
  }).refine(data => data.discountType !== 'percentage' || data.discountValue === undefined || data.discountValue <= 100, {message: 'Procentrabatten må højst være 100 %.', path: ['discountValue']}).refine(data => {
      return !(data.offerType === 'product' && (!data.offerProductIds || data.offerProductIds.length === 0));
  }, {
      message: "At least one product must be selected for a product-based offer.",
      path: ["offerProductIds"],
  }).refine(data => {
      return !(data.offerType === 'category' && (!data.offerCategoryIds || data.offerCategoryIds.length === 0));
  }, {
      message: "At least one category must be selected for a category-based offer.",
      path: ["offerCategoryIds"],
  }).refine(data => {
      return !((data.discountType === 'percentage' || data.discountType === 'fixed_amount') && (data.discountValue === undefined || data.discountValue <= 0));
  }, {
      message: "A positive discount value is required for this discount type.",
      path: ["discountValue"],
  });


export type FormState = {
  message: string;
  error: boolean;
  errors?: z.ZodIssue[];
};

export async function createOrUpdateUpsell(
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
        const num = Number(value.replace(',', '.'));
        return isNaN(num) ? undefined : num;
    };

    const rawData: Record<string, any> = {
      afterUpsellId: formData.get('afterUpsellId') || '',
      automaticBadges: formData.get('automaticBadges') !== 'false',
      badgeOverrides: JSON.parse(String(formData.get('badgeOverrides') || '{}')),
      controlPercent: Number(formData.get('controlPercent') ?? 10),
      brandId: formData.get('brandId'),
      excludeProductIds: formData.getAll('excludeProductIds'),
      excludeCategoryIds: formData.getAll('excludeCategoryIds'),
      excludeComboIds: formData.getAll('excludeComboIds'),

      locationIds: formData.getAll('locationIds'),
      upsellName: formData.get('upsellName'),
      headingSingular: formData.get('headingSingular') ?? undefined,
      headingPlural: formData.get('headingPlural') ?? undefined,
      priority: formData.get('priority') ?? 0,
      description: formData.get('description'),
      imageUrl: formData.get('imageUrl'),
      offerType: formData.get('offerType'),
      offerProductIds: formData.getAll('offerProductIds'),
      offerCategoryIds: formData.getAll('offerCategoryIds'),
      discountType: formData.get('discountType'),
      discountValue: safeParseFloat(formData.get('discountValue')),
      isActive: formData.has('isActive'),
      orderTypes: formData.getAll('orderTypes'),
      activeDays: formData.getAll('activeDays'),
      tags: formData.getAll('tags'),
    };
    
    if (id) rawData.id = id;

    const startDateString = formData.get('startDate') as string | null;
    if (startDateString) rawData.startDate = (/^\d{4}-\d{2}-\d{2}$/.test(String(startDateString)) ? promotionBoundary(String(startDateString), false) : new Date(String(startDateString)));
    
    const endDateString = formData.get('endDate') as string | null;
    if (endDateString) rawData.endDate = (/^\d{4}-\d{2}-\d{2}$/.test(String(endDateString)) ? promotionBoundary(String(endDateString), true) : new Date(String(endDateString)));
    
    const activeTimeSlotsJSON = formData.get('activeTimeSlots');
    if (typeof activeTimeSlotsJSON === 'string' && activeTimeSlotsJSON.trim() !== '') {
        rawData.activeTimeSlots = JSON.parse(activeTimeSlotsJSON);
    } else {
        rawData.activeTimeSlots = [];
    }

    const triggerConditionsJSON = formData.get('triggerConditions');
    if (typeof triggerConditionsJSON === 'string' && triggerConditionsJSON.trim() !== '') {
        rawData.triggerConditions = JSON.parse(triggerConditionsJSON);
    } else {
        rawData.triggerConditions = [];
    }

    const validatedFields = upsellSchema.safeParse(rawData);
    
    if (!validatedFields.success) {
      console.error('Validation errors:', validatedFields.error.flatten());
      return {
        message: 'Validation failed. Check your inputs.',
        error: true,
        errors: validatedFields.error.issues,
      };
    }
    
    const { id: _ignoredId, startDate, endDate, description, imageUrl, ...rest } = validatedFields.data;
    
    const normalised = {
        ...rest,
        description: description ?? null,
        imageUrl: imageUrl ?? null,
    };

    const db = getAdminDb();

    
    const dataToSave: Omit<
      Upsell,
      'id' | 'createdAt' | 'updatedAt' | 'startDate' | 'endDate' | 'conversions'
    > & {
      createdAt?: admin.firestore.Timestamp;
      updatedAt: admin.firestore.Timestamp;
      startDate?: admin.firestore.Timestamp;
      endDate?: admin.firestore.Timestamp;
    } = {
      ...normalised,
      updatedAt: admin.firestore.Timestamp.now(),
    };
    
    if (startDate) dataToSave.startDate = admin.firestore.Timestamp.fromDate(startDate);
    if (endDate) dataToSave.endDate = admin.firestore.Timestamp.fromDate(endDate);
    if (!id) dataToSave.createdAt = admin.firestore.Timestamp.now();

    if(dataToSave.afterUpsellId){
      if(dataToSave.afterUpsellId===id)throw Error('En kampagne kan ikke følge efter sig selv.');
      const parent=await getScopedDocument('upsells',dataToSave.afterUpsellId,'orderfly.catalog:view','locations',true);
      if(!parent || parent.data()?.brandId!==dataToSave.brandId || parent.data()?.afterUpsellId)throw Error('Vælg en første kampagne fra samme brand.');
      if(!dataToSave.locationIds.every((locationId:string)=>parent.data()?.locationIds?.includes(locationId)))throw Error('Første kampagne skal gælde de samme restauranter.');
    }
    const upsellRef = id ? db.collection('upsells').doc(id) : db.collection('upsells').doc();
    
    const writeData = Object.fromEntries(Object.entries({ ...dataToSave, id: upsellRef.id }).filter(([, value]) => value !== undefined));
    await mutateScopedDocument('upsells',upsellRef.id,id?'orderfly.catalog:edit':'orderfly.catalog:create','locations',async(before,tx)=>{
      if (await foreignUpsellReferences(db, tx, validatedFields.data)) throw new Error('Upsellen henviser til produkter, kategorier eller menuer, der ikke findes i det valgte brand.');
      for (const key of ['excludeProductIds', 'excludeCategoryIds', 'excludeComboIds'] as const) if (key in writeData) writeData[key] = validatedFields.data[key];
      if (id && formData.get('sequenceSubmitted') !== '1') {
        for (const key of ['afterUpsellId','automaticBadges','badgeOverrides','controlPercent']) delete writeData[key];
      }
      if (id && formData.get('exclusionsSubmitted') !== '1') {
        for (const key of ['excludeProductIds', 'excludeCategoryIds', 'excludeComboIds']) delete writeData[key];
      }
      for (const key of ['startDate', 'endDate'] as const) {
        const day = formData.get(key);
        if (day === '') writeData[key] = null;
        if (typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)) writeData[key] = savedPromotionTimestamp(day, before?.[key], key === 'endDate');
      }
      const { views: _views, ...kept } = before ?? {};
      return {...kept,...writeData,conversions:before?.conversions??0};
    }, true);
    
  } catch (e) {
    const errorMessage = e instanceof Error ? e.message : 'An unknown error occurred.';
    console.error('Error in createOrUpdateUpsell:', e);
    return { message: `Failed to save upsell: ${errorMessage}`, error: true };
  }

  revalidatePath('/superadmin/upsells');
  redirect('/superadmin/upsells');
}

export async function deleteUpsell(upsellId: string) {
    try {
        const db = getAdminDb();
        await mutateScopedDocument('upsells',upsellId,'orderfly.catalog:delete','locations',()=>null);
        revalidatePath("/superadmin/upsells");
        return { message: "Upsell deleted successfully.", error: false };
    } catch (e) {
        console.error(e);
        const errorMessage = e instanceof Error ? e.message : 'An unknown error occurred.';
        return { message: `Failed to delete upsell: ${errorMessage}`, error: true };
    }
}

export async function getUpsells(): Promise<Upsell[]> {
  const documents=await listScopedDocuments('upsells','orderfly.catalog:view','locations');
  return documents.sort((a,b)=>String(a.data().upsellName||'').localeCompare(String(b.data().upsellName||''))).map(doc => {
    const data = doc.data() as Omit<Upsell, 'id'>;
    return upsellClientData({
      ...data,
      id: doc.id,
    } as Upsell);
  });
}

export async function getUpsellById(upsellId: string): Promise<Upsell | null> {
    const docSnap=await getScopedDocument('upsells',upsellId,'orderfly.catalog:view','locations', true);
    if (docSnap) {
        const data = docSnap.data() as Omit<Upsell, 'id'>;
        return upsellClientData({
            ...data,
            id: docSnap.id,
        } as Upsell);
    }
    return null;
}

// Logic to find a matching upsell for the current cart state
type GetActiveUpsellParams = {
  brandId: string;
  locationId: string;
  deliveryType: 'pickup' | 'delivery';
  cartItems: UpsellCartItem[];
  cartTotal: number;
  excludedUpsellIds?: string[];
  previousUpsellId?: string;
};
export async function getActiveUpsellForCart({
  brandId,
  locationId,
  deliveryType,
  cartItems,
  excludedUpsellIds = [],
  previousUpsellId,
}: GetActiveUpsellParams): Promise<{
  upsell: Upsell;
  products: ProductForMenu[];
} | null> {
  const now = new Date();
  const db = getAdminDb();

  // 1. Fetch all potentially active upsells for the brand and location
  const q = db.collection('upsells')
    .where('brandId', '==', brandId)
    .where('locationIds', 'array-contains', locationId)
    .where('isActive', '==', true);
  
  const snapshot = await upsellRead(`campaigns/${brandId}/${locationId}`, () => q.get());
  
  const allUpsells = snapshot.docs.map(doc => {
    const data = doc.data() as Omit<Upsell, 'id'>;
    return {
      ...data,
      id: doc.id,
    } as Upsell;
  });
  
  // 2. Filter by order type and schedule (dates, weekdays, time slots) in code
  const activeNowUpsells = allUpsells.sort(compareUpsells).filter(upsell =>
    (upsell.orderTypes || []).includes(deliveryType) && scheduledNow(upsell, now));
  
  if (activeNowUpsells.length === 0) return null;

  // One authoritative, request-local public catalog snapshot. Avoid repeating
  // location/brand/product reads for triggers, exclusions and offered products.
  const scope = {brandId, locationId, deliveryType};
  const [catalog, discounts, soldOut] = await Promise.all([
    upsellRead(`products/${brandId}/${locationId}`, () => publicMenuProducts(locationId, undefined, brandId)),
    upsellRead(`discounts/${brandId}/${locationId}/${deliveryType}`, () => getActiveStandardDiscounts(scope)),
    upsellRead(`soldOut/${brandId}/${locationId}`, () => readSoldOutProductIds(brandId, locationId)),
  ]);
  const readProducts = async (ids: string[]) => {
    const wanted = new Set(ids);
    return [...wanted].flatMap(id=>{const product=catalog.find(p=>p.id===id);return product?[product]:[];});
  };
  const [linkedIds, context] = await Promise.all([
    upsellRead(`links/${brandId}/${locationId}/${JSON.stringify(cartItems.flatMap(i=>i.toppingIds || []))}`, () => linkedCartProductIds(db, brandId, locationId, cartItems, readProducts)),
    upsellCart(db, cartItems, scope, readProducts, discounts),
  ]);
  const currentCartProductIds = new Set([...cartItems.flatMap(item => [item.id, ...(item.includedProductIds || []), ...(item.comboSelections?.flatMap(group => group.products.map(product => product.id)) || [])]), ...linkedIds]);
  const exclusionProducts = catalog.filter(product => currentCartProductIds.has(product.id));
  const comboIds = context.catalog.filter(p => p.isCombo).map(p => p.id);
  for (const upsell of activeNowUpsells) {
      if (excludedUpsellIds.includes(upsell.id)) continue;
      if ((upsell.afterUpsellId || undefined) !== previousUpsellId) continue;
      if (!upsellParentEligible(upsell, activeNowUpsells, context.items, context.catalog, context.standardPrices)) continue;
      if (upsellExcluded(upsell, exclusionProducts, comboIds)) continue;
      // Candidates are checked individually below; no offered item can qualify itself.
          let offeredProductIds: string[] = [];
          if (upsell.offerType !== 'product' && !upsell.offerCategoryIds?.length) continue;
          if (upsell.offerType === 'product') {
              offeredProductIds = upsell.offerProductIds;
          } else { // offerType is 'category'
              offeredProductIds = catalog.filter(product => upsell.offerCategoryIds.includes(product.categoryId)).map(product => product.id);
          }
          
          // 5. Suppression Logic: Filter out products already in the cart
          const finalProductIds = offeredProductIds.filter(id => !currentCartProductIds.has(id) && upsellTriggered(upsell, id, context.items, context.catalog, context.standardPrices));

          if (finalProductIds.length > 0) {
              // Fetch full product details
              // Only return products that are currently public at this restaurant.
              // If an old offer has no valid products, continue to the next offer.
              // A product marked "Udsolgt i dag" at this location is never offered.
              const products = (await readProducts(finalProductIds)).filter(product => orderableOnline(product) && !soldOut.includes(product.id));
              
              if (products.length > 0) {
                  // Read only. UI telemetry records impressions when actually visible.
                  const serializableUpsell = {
                    ...upsell,
                    displayHeading: upsellHeading(upsell, products[0].id, context.items, context.catalog, context.standardPrices),
                    startDate: promotionDate(upsell.startDate)?.toISOString(),
                    endDate: promotionDate(upsell.endDate)?.toISOString(),
                    createdAt: promotionDate(upsell.createdAt)?.toISOString(),
                    updatedAt: promotionDate(upsell.updatedAt)?.toISOString(),
                  };
                  return { upsell: serializableUpsell as unknown as Upsell, products: products as ProductForMenu[] }; // Return the first valid upsell found
              }
          }
  }

  return null; // No valid upsell found
}


// Retained for stale browser bundles. A browser click must never mutate paid counters.
export async function incrementUpsellConversion(_upsellId: string): Promise<{ success: boolean }> {
  return { success: false };
}

export async function getProductsForBrand(brandId: string): Promise<ProductForMenu[]> {
  const rows=await listScopedDocuments('products','orderfly.catalog:view','locations',[['brandId','==',brandId]]);
  return upsellClientData(rows.map(doc=>({...doc.data(),id:doc.id})).sort((a:any,b:any)=>(a.sortOrder||999)-(b.sortOrder||999))) as ProductForMenu[];
}
export async function getCategoriesForBrand(brandId: string): Promise<Category[]> {
  return (await listLocationCatalog('categories',brandId)).sort((a,b)=>String(a.categoryName).localeCompare(String(b.categoryName))) as Category[];
}

export async function getCombosForUpsellBrand(brandId: string): Promise<import('@/types').ComboMenu[]> {
  const rows = await listScopedDocuments('comboMenus', 'orderfly.catalog:view', 'locations', [['brandId', '==', brandId]]);
  return upsellClientData(rows.map(doc => ({...doc.data(), id:doc.id})).sort((a:any,b:any) => String(a.comboName).localeCompare(String(b.comboName)))) as import('@/types').ComboMenu[];
}
