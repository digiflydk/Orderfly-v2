import type { Metadata } from 'next';
import { brandSlugError, brandSubdomainUrl, storefrontPath } from './brand-subdomain';
import { PRODUCT_LINK_PARAM } from './product-link';
import { menuCardTitle } from './menu-card/presentation';

const placeName = (brand: {name:string}, location: {name:string}) => (location.name?.trim() || brand.name?.trim() || '');

export function storefrontMenuMetadata(brand: {slug:string;name:string}, location: {slug:string;name:string}): Metadata {
  if (brandSlugError(brand.slug) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(location.slug)) return {robots:{index:false,follow:false}};
  const url = `${brandSubdomainUrl(brand.slug)}${storefrontPath(brand.slug, true, location.slug)}`;
  // Names are typed in admin; stray spaces would show as "Amager ." in search results.
  const place = placeName(brand, location);
  const title = `Menukort og takeaway | ${place}`;
  const description = `Se menukortet hos ${place}. Vælg dine retter, se priser og tilvalg, og bestil din mad direkte online.`;
  return {title:{absolute:title},description,alternates:{canonical:url},
    openGraph:{type:'website',locale:'da_DK',siteName:brand.name.trim(),title,description,url},
    twitter:{card:'summary',title,description}};
}

/**
 * The QR menu card may be indexed, but its canonical is the restaurant's webshop menu, so search
 * engines rank one page per restaurant and the card never competes with it. Previews stay out.
 */
export function menuCardMetadata(brand: {slug:string;name:string}, location: {slug:string;name:string}, options: {preview: boolean}): Metadata {
  const menu = storefrontMenuMetadata(brand, location);
  const place = placeName(brand, location);
  const title = menuCardTitle(brand.name, location.name);
  if (options.preview || !menu.alternates?.canonical) return {title, robots:{index:false,follow:false}};
  return {title, description:`Se menukortet hos ${place} på mobilen: retter, priser og allergener på dansk og engelsk.`, alternates:menu.alternates, robots:{index:true,follow:true}};
}

/**
 * A shared product link (?produkt=) previews the product itself. The canonical
 * stays the menu, so search engines index one page per restaurant.
 */
export function storefrontProductMetadata(brand: {slug:string;name:string}, location: {slug:string;name:string}, product: {productName?:string;description?:string;imageUrl?:string|null}, link: string): Metadata {
  const menu = storefrontMenuMetadata(brand, location);
  if (!menu.alternates?.canonical || !product.productName) return menu;
  const url = `${menu.alternates.canonical}?${new URLSearchParams({[PRODUCT_LINK_PARAM]: link})}`;
  const place = placeName(brand, location);
  const title = `${product.productName.trim()} | ${place}`;
  const description = (product.description?.trim() || `Bestil ${product.productName.trim()} hos ${place} til afhentning eller levering.`).slice(0, 300);
  const origin = brandSubdomainUrl(brand.slug);
  // Only an address a social network can fetch; inline data images are left out.
  const image = /^https:\/\//.test(product.imageUrl ?? '') ? product.imageUrl! : /^\/[^/]/.test(product.imageUrl ?? '') ? origin + product.imageUrl : undefined;
  return {...menu, title:{absolute:title}, description,
    openGraph:{type:'website',locale:'da_DK',siteName:brand.name.trim(),title,description,url,...(image?{images:[{url:image}]}:{})},
    twitter:{card:image?'summary_large_image':'summary',title,description,...(image?{images:[image]}:{})}};
}

export function publicSitemap(origin:string, paths:string[]) {
  const escape=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[...new Set(paths)].map(path=>`<url><loc>${escape(origin+path)}</loc></url>`).join('')}</urlset>`;
}
