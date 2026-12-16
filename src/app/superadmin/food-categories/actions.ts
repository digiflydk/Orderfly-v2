

'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { requirePlatformSuperuser } from '@/lib/access/orderfly-session';
import { getAdminDb } from '@/lib/firebase-admin';
import type { FoodCategory } from '@/types';
import { foodCategorySchema } from '@/lib/superadmin/food-category-schema';
import { catalogIdentifier } from '@/lib/superadmin/topping-catalog-schema';

// Brands' public data shows their food categories.
function refreshFoodCategories() { revalidatePath('/superadmin/food-categories'); revalidateTag('storefront'); }

export type FormState = {
  message: string;
  error: boolean;
};

export async function createOrUpdateFoodCategory(
  prevState: FormState | null,
  formData: FormData
): Promise<FormState> {
  const rawData = Object.fromEntries(formData.entries());
  const validatedFields = foodCategorySchema.safeParse(rawData);

  if (!validatedFields.success) {
    console.error(validatedFields.error.flatten());
    const errorMessages = Object.entries(validatedFields.error.flatten().fieldErrors)
        .map(([field, errors]) => `${field}: ${errors.join(', ')}`)
        .join('; ');
    return {
      message: 'Validation failed: ' + errorMessages,
      error: true,
    };
  }

  const { id, ...categoryData } = validatedFields.data;
  const db = getAdminDb();

  try {
    await requirePlatformSuperuser();
    const categoryRef = id ? db.collection('food_categories').doc(id) : db.collection('food_categories').doc();
    await categoryRef.set({ ...categoryData, id: categoryRef.id }, { merge: true });

  } catch (e) {
    console.error(e);
    const errorMessage = e instanceof Error ? e.message : 'An unknown error occurred.';
    return { message: `Failed to save category: ${errorMessage}`, error: true };
  }

  refreshFoodCategories();
  return { message: 'Køkkentypen er gemt.', error: false };
}

export async function deleteFoodCategory(categoryId: string) {
    try {
        await requirePlatformSuperuser();
        const id = catalogIdentifier.parse(categoryId), db = getAdminDb();
        await db.runTransaction(async tx => {
          const used = await tx.get(db.collection('brands').where('foodCategories', 'array-contains', id).limit(1));
          if (!used.empty) throw new Error('Køkkentypen bruges af et eller flere brands. Fjern den fra brandene før sletning.');
          tx.delete(db.collection('food_categories').doc(id));
        });
        refreshFoodCategories();
        return { message: "Food Category deleted successfully.", error: false };
    } catch (e) {
        console.error(e);
        const errorMessage = e instanceof Error ? e.message : 'An unknown error occurred.';
        return { message: `Failed to delete category: ${errorMessage}`, error: true };
    }
}

export async function getFoodCategories(): Promise<FoodCategory[]> {
  const db = getAdminDb();
  const q = db.collection('food_categories').orderBy('name');
  const querySnapshot = await q.get();
  return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as FoodCategory[];
}
