
'use server';
import { upsellClientData } from '@/lib/upsell-serialization';
import { requirePlatformSuperuser } from '@/lib/access/orderfly-session';
import { publicLocationRecord } from '@/lib/public-native-records';
import { selectorCatalog } from '@/lib/access/native-catalog';
import { calculateTimeSlots } from '@/lib/time-slots';
import { locationSlugCandidates, locationSlugError, slugifyBrandName } from '@/lib/brand-subdomain';
import { locationReferences, usedBy } from '@/lib/superadmin/delete-references';
import { deliveryMethodLabelSchema } from '@/lib/delivery-method-labels';

import { revalidatePath, revalidateTag } from 'next/cache';
import { getAdminDb, getAdminFieldValue } from '@/lib/firebase-admin';
import type { Location, TimeSlotResponse } from '@/types';
import { z } from 'zod';
import { redirect } from 'next/navigation';
import * as admin from 'firebase-admin';
import { hasPermission } from '@/lib/auth/permissions';
import { orderflySession } from '@/lib/access/orderfly-session';


const clockTime = /^([01]\d|2[0-3]):[0-5]\d$/;
const openingHoursSchema = z.object({
  isOpen: z.boolean().default(false),
  open: z.string(),
  close: z.string(),
}).refine(hours => !hours.isOpen || (clockTime.test(hours.open) && clockTime.test(hours.close)), { message: 'Åbningstider skal angives som TT:MM.' });

const locationSchema = z.object({
  id: z.string().optional(),
  brandId: z.string().min(1, { message: 'Brand is required.' }),
  name: z.string().min(2, { message: 'Location name must be at least 2 characters.' }),
  // Format and uniqueness are checked against the stored location below.
  slug: z.string().trim().min(1, { message: 'Slug is required.' }),
  street: z.string().min(2, 'Street name is required.'),
  zipCode: z.string().min(2, 'PO Box / ZIP Code is required.'),
  city: z.string().min(2, 'City is required.'),
  country: z.string().min(2, 'Country is required.'),
  isActive: z.boolean().default(false),
  deliveryFee: z.coerce.number().min(0, { message: 'Delivery fee must be a positive number.' }),
  minOrder: z.coerce.number().min(0, { message: 'Minimum order must be a positive number.' }),
  imageUrl: z.string().url({ message: "Please enter a valid URL." }).optional().or(z.literal('')),
  smileyUrl: z.string().url({ message: "Please enter a valid URL." }).optional().or(z.literal('')),
  deliveryTypes: z.array(z.enum(['delivery', 'pickup'])).min(1, { message: 'At least one delivery type is required.' }),
  openingHours: z.object({
    monday: openingHoursSchema,
    tuesday: openingHoursSchema,
    wednesday: openingHoursSchema,
    thursday: openingHoursSchema,
    friday: openingHoursSchema,
    saturday: openingHoursSchema,
    sunday: openingHoursSchema,
  }),
  allowPreOrder: z.boolean().default(false),
  prep_time: z.coerce.number().min(0),
  delivery_time: z.coerce.number().min(0),
  travlhed_factor: z.enum(['normal', 'medium', 'høj']),
  manual_override: z.coerce.number().min(0).optional().default(0),
  pickupSaveTag: z.string().optional(),
  contactPhone: z.string().trim().max(30, { message: 'Telefonnummeret må højst være 30 tegn.' }).regex(/^[+0-9 ()-]*$/, { message: 'Telefonnummeret må kun indeholde tal, mellemrum, +, - og parenteser.' }).optional().or(z.literal('')),
  contactEmail: z.string().trim().max(200).email({ message: 'Indtast en gyldig e-mailadresse.' }).optional().or(z.literal('')),
  pickupLabel: deliveryMethodLabelSchema,
  deliveryLabel: deliveryMethodLabelSchema,
});


export type FormState = {
  message: string;
  error: boolean;
};

export async function createOrUpdateLocation(
  prevState: FormState | null,
  formData: FormData
): Promise<FormState> {
  if (!await hasPermission(formData.get('id') ? 'locations:edit' : 'locations:create')) {
    return { message: 'Du har ikke adgang til at gemme denne lokation.', error: true };
  }
  const isChecked = (key: string) => ['true', 'on'].includes(String(formData.get(key)));
    
  const rawData: Record<string, any> = {
    openingHours: {},
    deliveryTypes: formData.getAll('deliveryTypes'),
    isActive: isChecked('isActive'),
    allowPreOrder: isChecked('allowPreOrder'),
  };

  const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

  for (const [key, value] of formData.entries()) {
    const dayMatch = key.match(/openingHours\.(.+)\.(.+)/);
    if (dayMatch) {
      const [, day, field] = dayMatch;
      if (!rawData.openingHours[day]) rawData.openingHours[day] = {};
      rawData.openingHours[day][field] = value;
    } else if (!['openingHours', 'deliveryTypes', 'isActive', 'allowPreOrder'].some(prefix => key.startsWith(prefix))) {
      rawData[key] = value;
    }
  }

  // Ensure all days have isOpen property, even if checkbox is not checked
  days.forEach(day => {
    if (!rawData.openingHours[day]) rawData.openingHours[day] = {};
    rawData.openingHours[day].isOpen = isChecked(`openingHours.${day}.isOpen`);
  });

  // A location without an address gets one from its name, like the form does on creation.
  if (!rawData.slug && rawData.name) rawData.slug = slugifyBrandName(String(rawData.name));
   
  const manualOverrideValue = formData.get('manual_override');
  if (manualOverrideValue === null || manualOverrideValue === '') {
    rawData.manual_override = undefined; // Make it optional
  } else {
    rawData.manual_override = manualOverrideValue;
  }

  const validatedFields = locationSchema.safeParse(rawData);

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

  const { id, ...locationData } = validatedFields.data;
  const address = `${locationData.street}, ${locationData.zipCode} ${locationData.city}, ${locationData.country}`;

  try {
    const db = getAdminDb();
    const locationRef = id ? db.collection('locations').doc(id) : db.collection('locations').doc();
    const finalData: any = { ...locationData, address, id: locationRef.id };
    
    if (finalData.manual_override === undefined) {
        delete finalData.manual_override;
    }

    const { slug, brandId } = locationData;
    const actorId = (await orderflySession()).actorId;
    const error = await db.runTransaction(async transaction => {
      const brandDoc = await transaction.get(db.collection('brands').doc(brandId));
      if (!brandDoc.exists) return 'Det valgte brand findes ikke. Vælg et eksisterende brand.';
      const stored = id ? (await transaction.get(locationRef)).data() : undefined;
      if (id && !stored) return 'Lokationen findes ikke længere. Genindlæs lokationsoversigten.';
      // Catalog records, access and terminals point at the location's brand: it is set once,
      // and only repaired when the stored brand is missing.
      const storedBrandId = typeof stored?.brandId === 'string' && stored.brandId ? stored.brandId : null;
      if (storedBrandId && storedBrandId !== brandId && (await transaction.get(db.collection('brands').doc(storedBrandId))).exists)
        return 'Brandet på en lokation kan ikke ændres. Opret en ny lokation under det andet brand i stedet.';
      // The slug is the public menu address: a change moves it, so it must be confirmed.
      const previousSlug = typeof stored?.slug === 'string' && stored.slug ? stored.slug : null;
      if (slug !== previousSlug) {
        const slugError = locationSlugError(slug);
        if (slugError) return slugError;
        if (previousSlug && formData.get('confirmSlugChange') !== 'on')
          return `Bekræft ændringen af adresse fra "${previousSlug}" til "${slug}". Den nuværende menuadresse holder op med at virke.`;
      }
      if (slug !== previousSlug || brandId !== storedBrandId) {
        const sameSlug = await transaction.get(db.collection('locations').where('brandId', '==', brandId).where('slug', '==', slug).limit(2));
        if (sameSlug.docs.some(doc => doc.id !== locationRef.id)) return `Adressen "${slug}" bruges allerede af en anden lokation under brandet. Vælg en anden.`;
      }
      transaction.set(locationRef, finalData, { merge: true });
      if (previousSlug && slug !== previousSlug) transaction.create(db.collection('auditLogs').doc(), {
        action: 'location_slug_changed', brandId, locationId: locationRef.id, oldSlug: previousSlug, newSlug: slug, actorId, createdAt: getAdminFieldValue().serverTimestamp(),
      });
      return null;
    });
    if (error) return { message: error, error: true };

  } catch (e) {
    console.error(e);
    const errorMessage = e instanceof Error ? e.message : 'An unknown error occurred.';
    return { message: `Failed to save location: ${errorMessage}`, error: true };
  }
  
  revalidatePath(`/superadmin/locations`);
  revalidateTag('storefront');
  redirect(`/superadmin/locations`);
}

export async function deleteLocation(locationId: string): Promise<FormState> {
  const { actorId } = await requirePlatformSuperuser();
  try {
    const db = getAdminDb();
    const locationRef = db.collection('locations').doc(locationId);
    const error = await db.runTransaction(async transaction => {
      const stored = await transaction.get(locationRef);
      if (!stored.exists) return 'Lokationen findes ikke længere. Genindlæs lokationsoversigten.';
      const brandId = String(stored.data()?.brandId || '');
      const labels = await usedBy(locationReferences(db, locationId, brandId), target => transaction.get(target as never));
      if (labels.length) return `Lokationen kan ikke slettes, fordi den stadig bruges af: ${labels.join(', ')}. Deaktivér lokationen i stedet.`;
      transaction.delete(locationRef);
      transaction.create(db.collection('auditLogs').doc(), { action: 'location_deleted', brandId, locationId, actorId, createdAt: getAdminFieldValue().serverTimestamp() });
      return null;
    });
    if (error) return { message: error, error: true };
  } catch (e) {
    console.error(e);
    return { message: 'Lokationen kunne ikke slettes. Prøv igen.', error: true };
  }
  revalidatePath('/superadmin/locations');
  revalidateTag('storefront');
  return { message: 'Lokationen er slettet.', error: false };
}

export async function getActiveLocationBySlug(brandId: string, locationSlug: string): Promise<Location | null> {
    const snapshot = await getAdminDb().collection('locations').where('brandId', '==', brandId).where('isActive', '==', true)
        .where('slug', 'in', locationSlugCandidates(locationSlug)).limit(1).get();
    const locationDoc = snapshot.docs[0];
    return locationDoc ? publicLocationRecord(locationDoc.id, locationDoc.data()) : null;
}

export async function getAllLocations(brandId?: string): Promise<Location[]> {
    const scope=await selectorCatalog();
    if(!scope.superuser)return scope.locations.filter(row=>!brandId||row.brandId===brandId) as Location[];
    const db = getAdminDb();
    let q: admin.firestore.Query = db.collection('locations');
    if (brandId) {
        q = q.where('brandId', '==', brandId);
    }
    // Imported locations without a name must remain visible for repair.
    const querySnapshot = await q.get();
    const locations = querySnapshot.docs.map(doc => ({ ...doc.data(), id: doc.id })) as Location[];
    
    return locations.map(location => upsellClientData({
        ...location,
        name: typeof location.name === 'string' && location.name.trim() ? location.name : `Restaurant (${location.id})`,
        supportsDelivery: Array.isArray(location.deliveryTypes) && location.deliveryTypes.includes('delivery'),
        supportsPickup: Array.isArray(location.deliveryTypes) && location.deliveryTypes.includes('pickup'),
    })).sort((a, b) => a.name.localeCompare(b.name, 'da'));
}


export async function getLocationById(locationId: string): Promise<Location | null> {
    const db = getAdminDb();
    const docRef = db.collection('locations').doc(locationId);
    const docSnap = await docRef.get();
    if (docSnap.exists) {
        const data = docSnap.data();
        return publicLocationRecord(docSnap.id, data || {});
    }
    return null;
}

export async function getTimeSlots(locationId: string, forDateStr?: string): Promise<TimeSlotResponse> {
    const location = await getLocationById(locationId);
    if (!location) {
        throw new Error("Location not found");
    }

    return calculateTimeSlots(location, forDateStr);
}
