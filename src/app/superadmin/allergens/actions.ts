

'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { requirePlatformSuperuser } from '@/lib/access/orderfly-session';
import { getAdminDb } from '@/lib/firebase-admin';
import type { Allergen } from '@/types';
import { z } from 'zod';
import { redirect } from 'next/navigation';
import { FieldValue } from 'firebase-admin/firestore';
import { MENU_CARD_LIMITS } from '@/lib/menu-card/schema';
import { catalogIdentifier } from '@/lib/superadmin/topping-catalog-schema';

const allergenSchema = z.object({
  id: catalogIdentifier.optional(),
  allergenName: z.string().min(2, { message: 'Allergen name must be at least 2 characters.' }),
  icon: z.string().optional(),
  isActive: z.preprocess((val) => val === 'on' || val === true, z.boolean()),
  enAllergenName: z.string().trim().max(MENU_CARD_LIMITS.allergenName).optional(),
});

export type FormState = {
  message: string;
  error: boolean;
};

export async function createOrUpdateAllergen(
  prevState: FormState | null,
  formData: FormData
): Promise<FormState> {
  const rawData = Object.fromEntries(formData.entries());
  const validatedFields = allergenSchema.safeParse(rawData);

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

  const { id, enAllergenName, ...allergenData } = validatedFields.data;
  // An emptied English name removes the translation (the Danish name is shown).
  const translations = enAllergenName === undefined ? {}
    : { translations: enAllergenName ? { en: { allergenName: enAllergenName } } : FieldValue.delete() };
  const db = getAdminDb();

  try {
    await requirePlatformSuperuser();
    const allergenRef = id ? db.collection('allergens').doc(id) : db.collection('allergens').doc();
    await allergenRef.set({ ...allergenData, ...translations, id: allergenRef.id }, { merge: true });

  } catch (e) {
    console.error(e);
    const errorMessage = e instanceof Error ? e.message : 'An unknown error occurred.';
    return { message: `Failed to save allergen: ${errorMessage}`, error: true };
  }
  
  revalidatePath('/superadmin/allergens');
  revalidateTag('storefront'); // public allergen list and QR menu cards
  redirect('/superadmin/allergens');
}

export async function deleteAllergen(allergenId: string) {
    try {
        await requirePlatformSuperuser();
        const id = catalogIdentifier.parse(allergenId), db = getAdminDb();
        await db.runTransaction(async tx => {
          const used = await tx.get(db.collection('products').where('allergenIds', 'array-contains', id).limit(1));
          if (!used.empty) throw new Error('Allergenet bruges på produkter. Deaktivér det i stedet: så kan det ikke vælges på flere produkter, men vises fortsat på de produkter, der har det. Eller fjern det fra produkterne først.');
          tx.delete(db.collection('allergens').doc(id));
        });
        revalidatePath("/superadmin/allergens");
        revalidateTag("storefront");
        return { message: "Allergen deleted successfully.", error: false };
    } catch (e) {
        console.error(e);
        const errorMessage = e instanceof Error ? e.message : 'An unknown error occurred.';
        return { message: `Failed to delete allergen: ${errorMessage}`, error: true };
    }
}

export async function getAllergens(): Promise<Allergen[]> {
  const db = getAdminDb();
  const q = db.collection('allergens').orderBy('allergenName');
  const querySnapshot = await q.get();
  return querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Allergen[];
}
