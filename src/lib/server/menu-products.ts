import 'server-only';
import { z } from 'zod';
import { FieldPath } from 'firebase-admin/firestore';
import { getAdminDb } from '@/lib/firebase-admin';
import type { Product, ProductForMenu } from '@/types';
import { inMenuCategory, locationOpen, menuCategoryIds, productAvailableAt } from '@/lib/catalog/read-model';
import { storefrontMedia } from '@/lib/storefront-media';
import { menuProduct } from './menu-payload';

const identifier = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);

export async function publicMenuProducts(locationId: string, productIds?: string[], brandId?: string): Promise<ProductForMenu[]> {
  identifier.parse(locationId);
  if (brandId !== undefined) identifier.parse(brandId);
  const ids = productIds === undefined ? null : [...new Set(z.array(identifier).max(500).parse(productIds))];
  const db = getAdminDb(), location = await db.collection('locations').doc(locationId).get();
  const tenant = location.data()?.brandId;
  if (!location.exists || !locationOpen(location.data()) || !identifier.safeParse(tenant).success || (brandId && tenant !== brandId)) return [];
  const brand = await db.collection('brands').doc(tenant).get();
  if (!brand.exists || brand.data()?.status === 'suspended') return [];
  const scope = {brandId: tenant, locationId};
  const categories = await db.collection('categories').where('locationIds','array-contains',locationId).get();
  const shownCategories = menuCategoryIds(categories.docs.map(doc => ({...doc.data(), id: doc.id})), scope);
  const chunks = ids === null ? [null] : Array.from({length:Math.ceil(ids.length/30)},(_,i)=>ids.slice(i*30,i*30+30));
  const products: Product[] = [];
  for (const chunk of chunks) {
    let query = db.collection('products').where('brandId','==',tenant).where('isActive','==',true);
    if (chunk) query = query.where(FieldPath.documentId(),'in',chunk);
    const result = await query.get();
    for (const doc of result.docs) {
      const value = {...doc.data(), id: doc.id} as Product;
      if (productAvailableAt(value, scope) && inMenuCategory(value, shownCategories)) products.push(value);
    }
  }
  // Same rules as the menu (shown category included), same projection and image URLs as the menu: no raw inline pictures reach the browser.
  return products.sort((a,b)=>(a.sortOrder ?? 999)-(b.sortOrder ?? 999)).map(product => storefrontMedia(menuProduct(product), 'products', product.id));
}
