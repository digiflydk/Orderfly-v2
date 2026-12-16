

'use server';
import { requirePlatformSuperuser, requireOrderflyAccess } from '@/lib/access/orderfly-session';
import { mpanelAdminEnabled, assertLegacyAdminWrite } from '@/lib/mpanel-admin-cutover';

import 'server-only';

import { revalidatePath, revalidateTag } from 'next/cache';
import { z } from 'zod';
import { redirect } from 'next/navigation';
import { getAdminDb, getAdminFieldValue } from '@/lib/firebase-admin';
import type { Brand, BrandAppearances } from '@/types';
import { publicBrandRecord } from '@/lib/public-native-records';
import { selectorCatalog } from '@/lib/access/native-catalog';
import { brandRecord } from '@/lib/brand-record';
import { hasPermission } from '@/lib/auth/permissions';
import { orderflySession } from '@/lib/access/orderfly-session';
import { brandSlugAlternatives, brandSlugError } from '@/lib/brand-subdomain';
import { brandReferences, usedBy } from '@/lib/superadmin/delete-references';

const appearancesSchema = z.object({
  colors: z.object({
    primary: z.string(),
    secondary: z.string(),
    background: z.string(),
    text: z.string(),
    border: z.string(),
    buttonText: z.string(),
  }),
  typography: z.object({
    fontFamily: z.string(),
  }),
});

const brandSchema = z.object({
  id: z.string().optional(),
  
  // Step 1: User Info
  ownerId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/).optional(),
  ownerName: z.string().min(2, 'Owner name is required.'),
  ownerEmail: z.string().email('A valid email for the owner is required.'),

  // Step 2: Brand Info
  companyName: z.string().min(2, 'Company name is required.'),
  name: z.string().min(2, 'Brand name must be at least 2 characters.'),
  // The slug is also the brand subdomain (#12): {slug}.orderfly.dk.
  slug: z.string().trim().superRefine((value, ctx) => { const error = brandSlugError(value); if (error) ctx.addIssue({ code: z.ZodIssueCode.custom, message: error }); }),
  street: z.string().min(2, 'Street name is required.'),
  zipCode: z.string().min(2, 'PO Box / ZIP Code is required.'),
  city: z.string().min(2, 'City is required.'),
  country: z.string().min(2, 'Country is required.'),
  currency: z.string().min(3, 'Currency is required.'),
  companyRegNo: z.string().regex(/^\d{8}$/, 'Company Registration No. must be an 8-digit number.'),
  
  // Step 3: Plan & Details
  subscriptionPlanId: z.string().optional(),
  foodCategories: z.array(z.string()).optional().default([]),
  locationsCount: z.coerce.number().min(1, 'Number of locations is required.'),

  status: z.enum(['active', 'suspended', 'pending', 'trialing']),

  // New optional fields
  logoUrl: z.string().url({ message: "Please enter a valid URL." }).optional().or(z.literal('')),
  supportEmail: z.string().email().optional().or(z.literal('')),
  faviconUrl: z.string().url({ message: "Please enter a valid URL." }).optional().or(z.literal('')),
  browserTitle: z.string().trim().max(70, { message: 'Højst 70 tegn.' }).optional().or(z.literal('')),
  website: z.string().url().optional().or(z.literal('')),
  termsUrl: z.string().url().optional().or(z.literal('')),
  privacyUrl: z.string().url().optional().or(z.literal('')),
  cookiesUrl: z.string().url().optional().or(z.literal('')),
  offersHeading: z.string().optional().or(z.literal('')),
  combosHeading: z.string().optional().or(z.literal('')),

  // Fees & VAT
  bagFee: z.coerce.number().min(0).optional(),
  adminFeeType: z.enum(['fixed', 'percentage']).optional(),
  adminFee: z.coerce.number().min(0).optional(),
  vatPercentage: z.coerce.number().min(0).max(100).optional(),

   // Analytics overrides
  ga4MeasurementId: z.string().regex(/^G-[A-Z0-9]+$/).optional().or(z.literal('')),
  gtmContainerId: z.string().regex(/^GTM-[A-Z0-9]+$/).optional().or(z.literal('')),
  googleAdsConversionId: z.string().regex(/^AW-\d+$/).optional().or(z.literal('')),
  googleAdsPurchaseLabel: z.string().max(100).optional().or(z.literal('')),
  metaPixelId: z.string().regex(/^\d{5,30}$/).optional().or(z.literal('')),

  // Appearances is handled by its own form
  appearances: z.any().optional(),
});

export type FormState = {
  message: string;
  error: boolean;
};

export async function createOrUpdateBrand(
  prevState: FormState | null,
  formData: FormData
): Promise<FormState> {

  if (!await hasPermission(formData.get('id') ? 'brands:edit' : 'brands:create')) {
    return { message: 'Du har ikke adgang til at gemme dette brand.', error: true };
  }

  const rawData: Record<string, any> = Object.fromEntries(formData.entries());
  rawData.foodCategories = formData.getAll('foodCategories');
  rawData.locationsCount = parseInt(rawData.locationsCount, 10);
  
  const validatedFields = brandSchema.safeParse(rawData);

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

  const { id, ownerId: requestedOwnerId, ownerName, ownerEmail, companyRegNo, slug, ...brandData } = validatedFields.data;
  
  try {
    const db = getAdminDb();
    // Check for unique company registration number
    let companyRegQuerySnapshot = await db.collection('brands').where('companyRegNo', '==', companyRegNo).get();
    
    if (!companyRegQuerySnapshot.empty) {
        const existingBrandDoc = companyRegQuerySnapshot.docs[0];
        if (existingBrandDoc.id !== id) {
            return {
                message: 'This Company Registration Number is already in use by another brand.',
                error: true
            };
        }
    }
    
    // Check for unique slug
    let slugQuerySnapshot = await db.collection('brands').where('slug', '==', slug).get();
    if (!slugQuerySnapshot.empty) {
        const existingBrandDoc = slugQuerySnapshot.docs[0];
        if (existingBrandDoc.id !== id) {
            const taken = new Set((await db.collection('brands').where('slug', '>=', slug).where('slug', '<', `${slug}.`).get()).docs.map(doc => doc.data().slug));
            const alternatives = brandSlugAlternatives(slug, candidate => taken.has(candidate));
            return {
                message: `Slug "${slug}" er allerede i brug.${alternatives.length ? ` Ledige forslag: ${alternatives.join(', ')}.` : ''}`,
                error: true
            };
        }
    }

    // Changing an existing brand's slug moves its public URL and subdomain (#12):
    // it needs explicit confirmation and is recorded in the audit log.
    const previousSlug = id ? (await db.collection('brands').doc(id).get()).data()?.slug : undefined;
    const slugChanged = !!id && typeof previousSlug === 'string' && previousSlug !== slug;
    if (slugChanged && formData.get('confirmSlugChange') !== 'on') {
        return { message: `Bekræft ændringen af slug fra "${previousSlug}" til "${slug}". Den nuværende adresse holder op med at virke.`, error: true };
    }
    const slugAudit = slugChanged ? {
        action: 'brand_slug_changed', brandId: id, oldSlug: previousSlug, newSlug: slug,
        actorId: (await orderflySession()).actorId, createdAt: getAdminFieldValue().serverTimestamp(),
    } : null;

    let ownerId: string;

    if (mpanelAdminEnabled()) {
      // Serialize reference changes with central catalog deletions.
      const brandRef = id ? db.collection('brands').doc(id) : db.collection('brands').doc();
      await db.runTransaction(async tx => {
        const lock = db.collection('platformAdminControl').doc('catalog');
        await tx.get(lock);
        const existing = id ? await tx.get(brandRef) : null;
        if (id && !existing?.exists) throw new Error('Brandet findes ikke længere.');
        let selectedOwnerId = existing?.data()?.ownerId;
        if (!id) selectedOwnerId = requestedOwnerId;
        if (!selectedOwnerId || !(await tx.get(db.collection('users').doc(selectedOwnerId))).exists) throw new Error('Ejeren findes ikke i mPanel.');
        if (brandData.subscriptionPlanId && !(await tx.get(db.collection('subscription_plans').doc(brandData.subscriptionPlanId))).exists) throw new Error('Abonnementsplanen findes ikke længere.');
        tx.set(brandRef, {...brandData, companyRegNo, slug, id:brandRef.id, ownerId:selectedOwnerId}, {merge:true});
        tx.set(lock, {lastBrandId:brandRef.id});
        if (slugAudit) tx.create(db.collection('auditLogs').doc(), slugAudit);
      });
    } else if (id) {
      // For updates, we assume the owner doesn't change via this form.
      const brandDoc = await db.collection('brands').doc(id).get();
      if (!brandDoc.exists) {
        return { message: 'Brandet findes ikke længere. Genindlæs brandoversigten.', error: true };
      }
      const existingBrand = brandDoc.data() as Brand;
      ownerId = existingBrand.ownerId;
      
      const brandRef = db.collection('brands').doc(id);
      if (slugAudit) {
        const batch = db.batch();
        batch.update(brandRef, { ...brandData, companyRegNo, slug });
        batch.create(db.collection('auditLogs').doc(), slugAudit);
        await batch.commit();
      } else {
        await brandRef.update({ ...brandData, companyRegNo, slug });
      }

    } else {
      // Create new user first
      assertLegacyAdminWrite();
      const newUserRef = db.collection('users').doc();
      await newUserRef.set({ 
        id: newUserRef.id,
        name: ownerName, 
        email: ownerEmail, 
        isSuperAdmin: false 
      });
      ownerId = newUserRef.id;

      // Then create the new brand, linking it to the new user
      const newBrandRef = db.collection('brands').doc();
      await newBrandRef.set({ ...brandData, companyRegNo, slug, id: newBrandRef.id, ownerId });
    }

  } catch (e) {
    console.error(e);
    const errorMessage = e instanceof Error ? e.message : 'An unknown error occurred.';
    return { message: `Failed to save brand: ${errorMessage}`, error: true };
  }

  revalidatePath('/superadmin/brands');
  revalidatePath('/superadmin/locations', 'layout');
  revalidatePath('/superadmin/users');
  revalidateTag('storefront');
  redirect('/superadmin/brands');
}


export async function deleteBrand(brandId: string): Promise<FormState> {
  const { actorId } = await requirePlatformSuperuser();
  try {
    const db = getAdminDb();
    const brandRef = db.collection('brands').doc(brandId);
    const error = await db.runTransaction(async tx => {
      if (!(await tx.get(brandRef)).exists) return 'Brandet findes ikke længere. Genindlæs brandoversigten.';
      const labels = await usedBy(brandReferences(db, brandId), target => tx.get(target as never));
      if (labels.length) return `Brandet kan ikke slettes, fordi det stadig har: ${labels.join(', ')}. Sæt brandets status til suspenderet i stedet.`;
      tx.delete(brandRef);
      tx.create(db.collection('auditLogs').doc(), { action: 'brand_deleted', brandId, actorId, createdAt: getAdminFieldValue().serverTimestamp() });
      return null;
    });
    if (error) return { message: error, error: true };
  } catch (e) {
    console.error(e);
    return { message: 'Brandet kunne ikke slettes. Prøv igen.', error: true };
  }
  revalidatePath('/superadmin/brands');
  revalidateTag('storefront');
  return { message: 'Brandet er slettet.', error: false };
}

export async function getBrandForAdministration(brandId:string):Promise<Brand|null> {
    await requirePlatformSuperuser();
    const saved=await getAdminDb().collection('brands').doc(brandId).get();
    return saved.exists?brandRecord(saved.id,saved.data()||{}):null;
}

export async function getBrandById(brandId: string): Promise<Brand | null> {
    const db = getAdminDb();
    const docRef = db.collection('brands').doc(brandId);
    const docSnap = await docRef.get();
    if (docSnap.exists) {
        const data = docSnap.data();
        return publicBrandRecord(docSnap.id, data || {});
    }
    return null;
}

type BrandScope = Awaited<ReturnType<typeof selectorCatalog>>;
async function brandsIn(scope: BrandScope): Promise<Brand[]> {
  if(!scope.superuser)return scope.brands.map(row=>brandRecord(row.id,row));
  const db = getAdminDb();
  // Firestore orderBy('name') omits records where name is missing entirely.
  const querySnapshot = await db.collection('brands').get();
  return querySnapshot.docs.map(doc => brandRecord(doc.id, doc.data()))
    .sort((a, b) => a.name.localeCompare(b.name, 'da'));
}

export async function getBrands(): Promise<Brand[]> {
  return brandsIn(await selectorCatalog());
}

export type BrandOverviewRow = Brand & { ownerName: string; planName: string };
/** Brand list rows. Owners and plans are platform data, read only for superusers and only the owners listed. */
export async function getBrandOverview(): Promise<{ superuser: boolean; brands: BrandOverviewRow[] }> {
  const scope = await selectorCatalog();
  const brands = await brandsIn(scope);
  if (!scope.superuser) return { superuser: false, brands: brands.map(brand => ({ ...brand, ownerName: '', planName: '' })) };
  const db = getAdminDb();
  const ownerIds = [...new Set(brands.map(brand => brand.ownerId).filter(id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id)))];
  const [owners, plans] = await Promise.all([
    ownerIds.length ? db.getAll(...ownerIds.map(id => db.collection('users').doc(id))) : Promise.resolve([]),
    db.collection('subscription_plans').get(),
  ]);
  const ownerNames = new Map(owners.filter(owner => owner.exists).map(owner => [owner.id, String(owner.data()?.name || '')]));
  const planNames = new Map(plans.docs.map(plan => [plan.id, String(plan.data().name || '')]));
  return { superuser: true, brands: brands.map(brand => ({
    ...brand,
    ownerName: ownerNames.get(brand.ownerId) || 'Ukendt',
    planName: (brand.subscriptionPlanId && planNames.get(brand.subscriptionPlanId)) || 'Ukendt',
  })) };
}

export async function updateBrandAppearances(
  prevState: FormState | null,
  formData: FormData
): Promise<FormState> {
  try {
    const brandId = formData.get('brandId') as string;
    await requireOrderflyAccess(brandId, null, 'orderfly.website:edit');
    const appearancesJSON = formData.get('appearances') as string;
    const appearances = JSON.parse(appearancesJSON) as BrandAppearances;
    const db = getAdminDb();

    if (!brandId || !appearances) {
      return { message: 'Missing brand ID or appearance data.', error: true };
    }

    const validatedFields = appearancesSchema.safeParse(appearances);

    if (!validatedFields.success) {
      return { message: 'Invalid appearance data.', error: true };
    }
    
    const brandRef = db.collection('brands').doc(brandId);
    await brandRef.update({ appearances: validatedFields.data });
    
    revalidatePath(`/superadmin/brands/edit/${brandId}`);
    revalidateTag('storefront');
    return { message: 'Appearance settings updated.', error: false };

  } catch(e) {
    const errorMessage = e instanceof Error ? e.message : 'An unknown error occurred.';
    return { message: `Failed to update appearances: ${errorMessage}`, error: true };
  }
}
