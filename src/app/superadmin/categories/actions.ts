'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { getAdminDb } from '@/lib/firebase-admin';
import { catalogProductUse, getLocationCatalogDocument, listLocationCatalog, mutateLocationCatalog, removedLocations, reorderLocationCatalog } from '@/lib/access/location-catalog';

import type { Category } from '@/types';
import { z } from 'zod';
import { redirect } from 'next/navigation';
import { catalogIdentifier } from '@/lib/superadmin/topping-catalog-schema';

// The owning brand is derived from the stored locations, never from the form.
const categorySchema = z.object({
  id: catalogIdentifier.optional(),
  locationIds: z.array(catalogIdentifier).min(1, { message: 'At least one location must be selected.' }),
  categoryName: z.string().min(2, { message: 'Category name must be at least 2 characters.' }),
  description: z.string().optional(),
  isActive: z.boolean().default(false),
  sortOrder: z.coerce.number().optional(),
  icon: z.string().optional(),
});

const productsUsing = (categoryId: string) => getAdminDb().collection('products').where('categoryId', '==', categoryId);
const productCount = (count: number) => count === 1 ? '1 produkt' : `${count} produkter`;

export type FormState = {
  message: string;
  error: boolean;
};

export async function createOrUpdateCategory(
  prevState: FormState | null,
  formData: FormData
): Promise<FormState> {
  const rawData: Record<string, any> = Object.fromEntries(formData.entries());

  const locationIds = formData.getAll('locationIds');
  rawData.locationIds = Array.isArray(locationIds) ? locationIds : [locationIds].filter(Boolean);

  rawData.isActive = formData.has('isActive');

  const validatedFields = categorySchema.safeParse(rawData);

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

  try {
    const categoryId=id||getAdminDb().collection('categories').doc().id;
    await mutateLocationCatalog('categories',categoryId,id?'orderfly.catalog:edit':'orderfly.catalog:create',async(before,tx)=>{
      const after={...before,...categoryData,id:categoryId};
      // Products keep a valid category: no hidden category and no location they are sold at may disappear.
      const removed=removedLocations(before,after);
      const moved=await catalogProductUse(tx,productsUsing(categoryId),removed);
      if(moved.length)throw new Error(`Kategorien bruges af ${productCount(moved.length)} på de lokationer, du fjerner. Flyt produkterne til en anden kategori først.`);
      if(before&&before.isActive!==false&&!after.isActive){
        const active=(await catalogProductUse(tx,productsUsing(categoryId),before.locationIds)).filter(product=>product.isActive===true);
        if(active.length)throw new Error(`Kategorien har aktive produkter (${active.length}). Flyt dem til en anden kategori, eller deaktivér dem først.`);
      }
      return after;
    });

  } catch (e) {
    console.error(e);
    const errorMessage = e instanceof Error ? e.message : 'An unknown error occurred.';
    return { message: `Failed to save category: ${errorMessage}`, error: true };
  }

  revalidatePath('/superadmin/categories');
    revalidateTag('storefront');
  redirect('/superadmin/categories');
}

export async function deleteCategory(categoryId: string) {
    try {
        await mutateLocationCatalog('categories',categoryId,'orderfly.catalog:delete',async(before,tx)=>{
          const used=await catalogProductUse(tx,productsUsing(categoryId),before!.locationIds,false);
          if(used.length)throw new Error(`Kategorien bruges af ${productCount(used.length)}. Flyt produkterne til en anden kategori, eller deaktivér kategorien i stedet.`);
          return null;
        });
        revalidatePath("/superadmin/categories");
    revalidateTag('storefront');
        return { message: "Category deleted successfully.", error: false };
    } catch (e) {
        console.error(e);
        const errorMessage = e instanceof Error ? e.message : 'An unknown error occurred.';
        return { message: `Failed to delete category: ${errorMessage}`, error: true };
    }
}

export async function updateCategorySortOrder(orderedCategories: {id: string, sortOrder: number}[]) {
    try {
        await reorderLocationCatalog('categories',orderedCategories);
        revalidatePath('/superadmin/categories');
    revalidateTag('storefront');
        return { message: 'Category order updated.', error: false };
    } catch(e) {
        const errorMessage = e instanceof Error ? e.message : 'An unknown error occurred.';
        return { message: `Failed to update category order: ${errorMessage}`, error: true };
    }
}

export async function getCategories(brandId?: string): Promise<Category[]> {
    return (await listLocationCatalog('categories',brandId) as Category[]).sort((a,b)=>a.categoryName.localeCompare(b.categoryName));
}
export async function getCategoryById(id: string): Promise<Category | null> {
    return await getLocationCatalogDocument('categories',id) as Category|null;
}
