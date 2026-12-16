
'use server';
import { promotionBoundary } from '@/lib/promotion-calendar';
import { savedPromotionTimestamp } from '@/lib/server/promotion-timestamp';

import { isQuantityMethod } from '@/lib/automatic-discounts';
import { activeStandardDiscounts } from '@/lib/discount-activity';
import { revalidatePath, revalidateTag } from 'next/cache';
import { getAdminDb } from '@/lib/firebase-admin';
import { verifiedOrderflyIdentity } from '@/lib/access/orderfly-session';
import { getScopedDocument, listScopedDocuments, mutateScopedDocument } from '@/lib/access/scoped-data';
import { Timestamp } from 'firebase-admin/firestore';
import type { StandardDiscount, CartItem, Product, ProductForMenu } from '@/types';
import { z } from 'zod';
import { redirect } from 'next/navigation';

import { standardDiscountSchema } from '@/lib/standard-discount-schema';
import { promotionDate } from '@/lib/promotion-date';




export type FormState = {
	message: string;
	error: boolean;
	errors?: z.ZodIssue[];
};

export type StandardDiscountActionResult = {
	success: boolean;
	message?: string;
	error?: string;
};

export async function createOrUpdateStandardDiscount(
	prevState: FormState | null,
	formData: FormData
): Promise<FormState> {
	try {
		await verifiedOrderflyIdentity();
		const rawData: Record<string, any> = Object.fromEntries(formData.entries());

		// Explicitly handle array fields from FormData
		rawData.locationIds = formData.getAll('locationIds');
		rawData.referenceIds = formData.getAll('referenceIds');
		rawData.activeDays = formData.getAll('activeDays');
		rawData.orderTypes = formData.getAll('orderTypes');
		rawData.tags = formData.getAll('tags');

		// Handle boolean fields correctly (if checkbox is not checked, it won't be in formData)
		rawData.isActive = formData.has('isActive');
		rawData.allowStacking = formData.has('allowStacking');
		rawData.assignToOfferCategory = formData.has('assignToOfferCategory');

		// Handle JSON fields
		rawData.activeTimeSlots = JSON.parse(formData.get('activeTimeSlots') as string || '[]');

		// Handle optional numbers: convert empty strings to undefined so Zod doesn't try to coerce them
		if (rawData.minOrderValue === '') rawData.minOrderValue = undefined;
		if (rawData.discountValue === '' || isQuantityMethod(rawData.discountMethod) || rawData.discountType === 'free_delivery') rawData.discountValue = undefined;
        for (const key of ['buyQuantity', 'payQuantity', 'bundlePrice']) if (rawData[key] === '') delete rawData[key];
        if (!['buy_x_pay_y', 'bundle_price'].includes(rawData.discountMethod)) delete rawData.buyQuantity;
        if (rawData.discountMethod !== 'buy_x_pay_y') delete rawData.payQuantity;
        if (rawData.discountMethod !== 'bundle_price') delete rawData.bundlePrice;
        rawData.quantityTiers = rawData.discountMethod === 'quantity_tiers' ? JSON.parse(String(formData.get('quantityTiers') || '[]')) : undefined;

        for (const key of ['startDate', 'endDate']) rawData[key] = rawData[key] ? (/^\d{4}-\d{2}-\d{2}$/.test(rawData[key]) ? promotionBoundary(rawData[key], key === 'endDate') : new Date(rawData[key])) : undefined;
        if (isQuantityMethod(rawData.discountMethod)) rawData.allowStacking = false;
		const validatedFields = standardDiscountSchema.safeParse(rawData);

		if (!validatedFields.success) {
			console.log('Validation failed:', validatedFields.error.flatten().fieldErrors);
			return {
				message: 'Validation failed. Please check the form for errors.',
				error: true,
				errors: validatedFields.error.issues,
			};
		}

		const { id, ...discountData } = validatedFields.data;
		const docId = id || getAdminDb().collection('standard_discounts').doc().id;

		const dataToSave: any = {
			...discountData,
			id: docId,
			startDate: discountData.startDate ? Timestamp.fromDate(new Date(discountData.startDate)) : formData.get('clearStartDate') === 'true' ? null : undefined,
			endDate: discountData.endDate ? Timestamp.fromDate(new Date(discountData.endDate)) : formData.get('clearEndDate') === 'true' ? null : undefined,
			updatedAt: Timestamp.now(),
		};

		if (!id) {
			dataToSave.createdAt = Timestamp.now();
		}

		Object.keys(dataToSave).forEach(key => dataToSave[key] === undefined && delete dataToSave[key]);

		await mutateScopedDocument('standard_discounts', docId, id ? 'orderfly.discounts:edit' : 'orderfly.discounts:create', 'locations', async (before, tx) => {
      for (const key of ['startDate', 'endDate'] as const) {
        const day = formData.get(key);
        if (typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)) dataToSave[key] = savedPromotionTimestamp(day, before?.[key], key === 'endDate');
      }
          if (before && before.brandId !== discountData.brandId) throw new Error('Discount not found for this brand.');

        if (discountData.discountType === 'product' || discountData.discountType === 'category') {
          const collectionName = discountData.discountType === 'product' ? 'products' : 'categories';
          for (const ref of discountData.referenceIds) {
            const record = await tx.get(getAdminDb().collection(collectionName).doc(ref));
            if (!record.exists) throw new Error('Selected product or category does not exist.');
            const value = record.data()!;
            // Categories derive ownership from locations; they do not store brandId.
            const matches = discountData.discountType === 'category'
              ? discountData.locationIds.some(loc => (value.locationIds || []).includes(loc))
              : value.brandId === discountData.brandId;
            if (!matches) throw new Error('Selected product or category does not belong to this brand/location.');
          }
        }
          return { ...before, ...dataToSave };
        }, true);

	} catch (e) {
		const errorMessage = e instanceof Error ? e.message : 'An unknown error occurred.';
		return { message: `Failed to save discount: ${errorMessage}`, error: true };
	}

	revalidatePath('/superadmin/standard-discounts');
    revalidateTag('storefront');
	redirect('/superadmin/standard-discounts');
}

export async function deleteStandardDiscount(id: string): Promise<StandardDiscountActionResult> {
	try {
		await mutateScopedDocument('standard_discounts', id, 'orderfly.discounts:delete', 'locations', () => null, true);
		revalidatePath("/superadmin/standard-discounts");
    revalidateTag('storefront');
		return { success: true, message: "Discount deleted successfully." };
	} catch (e) {
		console.error(e);
		const errorMessage = e instanceof Error ? e.message : 'An unknown error occurred.';
		return { success: false, error: `Failed to delete discount: ${errorMessage}` };
	}
}

export async function getStandardDiscounts(): Promise<StandardDiscount[]> {
	const documents = await listScopedDocuments('standard_discounts', 'orderfly.discounts:view', 'locations');
	return documents.sort((a, b) => String(a.data().discountName || '').localeCompare(String(b.data().discountName || ''))).map(doc => {
		const data = doc.data();
		return {
			...data,
			id: doc.id,
			startDate: promotionDate(data.startDate),
			endDate: promotionDate(data.endDate),
			createdAt: promotionDate(data.createdAt),
			updatedAt: promotionDate(data.updatedAt),
		} as StandardDiscount;
	});
}

// Type for serialized discount data for client components
export type SerializedStandardDiscount = Omit<StandardDiscount, 'startDate' | 'endDate' | 'createdAt' | 'updatedAt'> & {
	startDate?: string;
	endDate?: string;
	createdAt?: string;
	updatedAt?: string;
};

function optionalIsoDate(value: unknown): string | undefined {
  return promotionDate(value)?.toISOString();
}


export async function getStandardDiscountById(id: string): Promise<SerializedStandardDiscount | null> {
	const docSnap = await getScopedDocument('standard_discounts', id, 'orderfly.discounts:view', 'locations', true);
	if (docSnap) {
		const data = docSnap.data()!;
		return {
			...(data as StandardDiscount),
			id: docSnap.id,
			referenceIds: Array.isArray(data.referenceIds) && data.referenceIds.length > 0
				? data.referenceIds : data.referenceId ? [data.referenceId] : [],
			startDate: optionalIsoDate(data.startDate),
			endDate: optionalIsoDate(data.endDate),
			createdAt: optionalIsoDate(data.createdAt),
			updatedAt: optionalIsoDate(data.updatedAt),
		};
	}
	return null;
}

/** Active rules for checkout, cart restore and upsells; filtering is the pure `activeStandardDiscounts`. */
export async function getActiveStandardDiscounts({ brandId, locationId, deliveryType }: { brandId: string; locationId: string; deliveryType: 'delivery' | 'pickup' }): Promise<StandardDiscount[]> {
	const snapshot = await getAdminDb().collection('standard_discounts')
		.where('brandId', '==', brandId)
		.where('locationIds', 'array-contains', locationId)
		.where('isActive', '==', true).get();
	return activeStandardDiscounts(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })), deliveryType);
}

export async function updateStandardDiscountStatus(id: string, isActive: boolean): Promise<StandardDiscountActionResult> {
	try {
		if (typeof isActive !== 'boolean') throw new Error('Invalid activation value.');
		await mutateScopedDocument('standard_discounts', id, 'orderfly.discounts:edit', 'locations', before => ({ ...before, isActive, updatedAt: Timestamp.now() }), true);
		revalidatePath('/superadmin/standard-discounts');
    revalidateTag('storefront');
		return { success: true, message: 'Standard discount status updated successfully.' };
	} catch (e) {
		const errorMessage = e instanceof Error ? e.message : 'Failed to update status.';
		return { success: false, error: errorMessage };
	}
}
