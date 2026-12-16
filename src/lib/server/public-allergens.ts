import 'server-only';
import { unstable_cache } from 'next/cache';
import { getAdminDb } from '@/lib/firebase-admin';
import type { Allergen } from '@/types';

/**
 * Allergens for public pages (product dialog, QR menu card); cached like the storefront catalog. A deactivated
 * allergen is included: it stays shown on the products that have it (owner decision 2026-12-16).
 */
export const getPublicAllergens = unstable_cache(async (): Promise<Allergen[]> => {
  const snapshot = await getAdminDb().collection('allergens').get();
  return snapshot.docs.map(doc => {
    const data = doc.data(), en = data.translations?.en?.allergenName;
    return {id: doc.id, allergenName: data.allergenName, icon: data.icon || '', isActive: data.isActive === true, ...(typeof en === 'string' && en ? {translations: {en: {allergenName: en}}} : {})};
  });
}, ['public-allergens-v2'], {revalidate: 60, tags: ['storefront']});
