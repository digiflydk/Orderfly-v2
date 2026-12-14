import type { Metadata } from 'next';
import type { AsyncPageProps } from '@/types/next-async-props';
import { resolveParams, resolveSearchParams } from '@/lib/next/resolve-props';
import { getBrandAndLocation } from '@/lib/data/brand-location';
import { loadPublicMenuCard } from '@/lib/menu-card/public';
import { menuCardTitle } from '@/lib/menu-card/presentation';
import { MenuCardReader } from '@/components/menu-card/menu-card-reader';

type Params = { brandSlug: string; locationSlug: string };
const robots = { index: false, follow: false };

// The card is for guests at the table, not search engines; the webshop is the page to find.
export async function generateMetadata({ params }: AsyncPageProps<Params>): Promise<Metadata> {
  const { brandSlug, locationSlug } = await resolveParams(params);
  const { brand, location } = await getBrandAndLocation(brandSlug, locationSlug);
  return brand && location ? { title: menuCardTitle(brand.name, location.name), robots } : { robots };
}

export default async function MenuCardPage({ params, searchParams }: AsyncPageProps<Params>) {
  const { brandSlug, locationSlug } = await resolveParams(params);
  const query = await resolveSearchParams(searchParams);
  const card = await loadPublicMenuCard(brandSlug, locationSlug, { preview: query.preview === '1' });
  return <MenuCardReader {...card} initialLanguage={query.lang === 'en' ? 'en' : 'da'} languageInLink={query.lang === 'en' || query.lang === 'da'} />;
}
