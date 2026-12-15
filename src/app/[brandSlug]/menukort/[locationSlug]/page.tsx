import type { Metadata } from 'next';
import { cache } from 'react';
import type { AsyncPageProps } from '@/types/next-async-props';
import { resolveParams, resolveSearchParams } from '@/lib/next/resolve-props';
import { getBrandAndLocation } from '@/lib/data/brand-location';
import { MENU_CARD_ROUTE, brandSubdomainUrl, storefrontPath } from '@/lib/brand-subdomain';
import { loadPublicMenuCard } from '@/lib/menu-card/public';
import { menuCardShareMetadata } from '@/lib/menu-card/presentation';
import { menuCardMetadata } from '@/lib/storefront-seo';
import { MenuCardReader } from '@/components/menu-card/menu-card-reader';

type Params = { brandSlug: string; locationSlug: string };
// One load per request for both the link preview and the page.
const loadCard = cache((brandSlug: string, locationSlug: string, preview: boolean) => loadPublicMenuCard(brandSlug, locationSlug, { preview }));

export async function generateMetadata({ params, searchParams }: AsyncPageProps<Params>): Promise<Metadata> {
  const { brandSlug, locationSlug } = await resolveParams(params);
  const query = await resolveSearchParams(searchParams);
  const { brand, location } = await getBrandAndLocation(brandSlug, locationSlug);
  if (!brand || !location) return { robots: { index: false, follow: false } };
  const preview = query.preview === '1';
  const meta = menuCardMetadata(brand, location, { preview });
  // Previews and invalid slugs get no link preview; a shared card shows its cover, else its first dish photo.
  if (preview || !meta.description) return meta;
  const { views } = await loadCard(brandSlug, locationSlug, false);
  const image = views.da.cover?.image ?? views.da.sections.flatMap(section => section.dishes).find(dish => dish.image)?.image;
  const url = brandSubdomainUrl(brand.slug) + storefrontPath(brand.slug, true, MENU_CARD_ROUTE, location.slug);
  return { ...meta, ...menuCardShareMetadata(String(meta.title), meta.description, url, brand.name.trim(), image?.full) };
}

export default async function MenuCardPage({ params, searchParams }: AsyncPageProps<Params>) {
  const { brandSlug, locationSlug } = await resolveParams(params);
  const query = await resolveSearchParams(searchParams);
  const card = await loadCard(brandSlug, locationSlug, query.preview === '1');
  return <MenuCardReader {...card} initialLanguage={query.lang === 'en' ? 'en' : 'da'} languageInLink={query.lang === 'en' || query.lang === 'da'} />;
}
