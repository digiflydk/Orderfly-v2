
'use server';

import { getAdminDb } from "@/lib/firebase-admin";
import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { publicBrandRecord, publicLocationRecord } from '@/lib/public-native-records';
import { storefrontMedia } from '@/lib/storefront-media';
import { locationSlugCandidates } from '@/lib/brand-subdomain';
import type { Brand, Location } from "@/types";

export type BrandDoc = Brand | null;
export type LocationDoc = Location | null;

export async function getBrandBySlug(slug: string): Promise<BrandDoc> {
  return cachedBrand(slug);
}
const cachedBrand = cache(unstable_cache(async (slug: string): Promise<BrandDoc> => {
  if (!slug) return null;
  const db = getAdminDb();
  try {
    const q = db.collection("brands").where("slug", "==", slug).limit(1);
    const snap = await q.get();
    if (snap.empty) return null;
    const doc = snap.docs[0];
    return storefrontMedia(publicBrandRecord(doc.id, doc.data()), 'brands', doc.id);
  } catch (err) {
      console.error(`[data.getBrandBySlug] Failed to fetch brand by slug '${slug}':`, err);
      throw err;
  }
}, ['storefront-brand-public-v2'], {revalidate:60,tags:['storefront']}));

export async function getLocationsForBrand(brandId: string): Promise<Location[]> {
    const db = getAdminDb();
    const q = db.collection('locations').where('brandId', '==', brandId);
    const querySnapshot = await q.get();
    // The image endpoint serves only active records, so an inactive location keeps its inline picture.
    return querySnapshot.docs.map(doc => {
      const location = publicLocationRecord(doc.id, doc.data());
      return location.isActive === false ? location : storefrontMedia(location, 'locations', doc.id);
    });
}


export async function getLocationBySlug(brandId: string, locationSlug: string): Promise<LocationDoc> {
  return cachedLocation(brandId, locationSlug);
}
const cachedLocation = cache(unstable_cache(async (brandId: string, locationSlug: string): Promise<LocationDoc> => {
  const db = getAdminDb();
  const q = db.collection("locations").where("brandId", "==", brandId).where("slug", "in", locationSlugCandidates(locationSlug)).limit(1);
  const querySnapshot = await q.get();
  if (querySnapshot.empty) {
      return null;
  }
  
  const locationDoc = querySnapshot.docs[0];
  const data = locationDoc.data();
  return storefrontMedia(publicLocationRecord(locationDoc.id, data), 'locations', locationDoc.id);
}, ['storefront-location-public-v2'], {revalidate: 60, tags: ['storefront']}));


export async function getBrandAndLocation(brandSlug: string, locationSlug: string) {
  const brand = await getBrandBySlug(brandSlug);
  if (!brand) {
      return { brand: null, location: null, ok: false, brandMatchesLocation: false };
  }
  const location = await getLocationBySlug(brand.id, locationSlug);

  return {
    brand,
    location,
    ok: !!location,
    brandMatchesLocation: !!location && location.brandId === brand.id,
  };
}
