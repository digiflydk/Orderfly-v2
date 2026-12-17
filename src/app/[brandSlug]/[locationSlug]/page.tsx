import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { storefrontInstallHostAllowed } from '@/lib/storefront-home-screen';
import { storefrontMenuMetadata, storefrontProductMetadata } from '@/lib/storefront-seo';
import { PRODUCT_LINK_PARAM, productIdForLink, productLinkSlugs } from '@/lib/product-link';
import { flattenMenu } from '@/lib/menu-display';
import EmptyState from "@/components/ui/empty-state";
import { getBrandAndLocation } from "@/lib/data/brand-location";
import { getMenuForRender } from "@/lib/server/catalog";
import { locationOpen } from '@/lib/catalog/read-model';
import { logDiag } from "@/lib/log";
import BrandPageClient from "./BrandPageClient";
import { getStorefrontCombos } from '@/app/storefront-actions';
import { getStorefrontDiscounts as getActiveStandardDiscounts } from '@/app/storefront-actions';
import type { AsyncPageProps } from "@/types/next-async-props";
import { resolveParams } from "@/lib/next/resolve-props";
import { createMenuPayload, menuCombo, offMenuReferences } from '@/lib/server/menu-payload';
import { storefrontRows } from '@/lib/storefront-cache';
import { readSoldOutProductIds } from '@/lib/server/sold-out';

type BrandLocationParams = {
  brandSlug: string;
  locationSlug: string;
};

export async function generateMetadata({params, searchParams}: AsyncPageProps<BrandLocationParams>) {
  const {brandSlug,locationSlug} = await resolveParams(params);
  const h = await headers();
  if (!storefrontInstallHostAllowed(brandSlug,h.get('x-forwarded-host') ?? h.get('host'))) return {robots:{index:false,follow:false}};
  const {brand,location,ok} = await getBrandAndLocation(brandSlug,locationSlug);
  if (!ok || !brand || !location || brand.status === 'suspended' || !locationOpen(location)) return {robots:{index:false,follow:false}};
  const requested = (await searchParams)?.[PRODUCT_LINK_PARAM];
  if (typeof requested === 'string' && requested) {
    try {
      // Same catalog and link rules as the menu, so the preview matches the product the link opens.
      const menu = await getMenuForRender({brandId: brand.id, locationId: location.id});
      const products = flattenMenu(menu.productsByCategory);
      const links = productLinkSlugs(products);
      const id = productIdForLink(links, requested);
      const product = id ? products.find(item => item.id === id) : undefined;
      if (product && id) return storefrontProductMetadata(brand, location, product, links.get(id)!);
    } catch { /* The menu preview is a safe fallback. */ }
  }
  return storefrontMenuMetadata(brand,location);
}

export default async function Page({
  params,
  searchParams,
}: AsyncPageProps<BrandLocationParams>) {
  const { brandSlug, locationSlug } = await resolveParams(params);
  const query = await searchParams;
  const initialDeliveryType = query?.deliveryMethod === 'delivery' ? 'delivery' : 'pickup';

  // The layout already turns these away (cached lookup); the page never renders a menu without them.
  const { brand, location, brandMatchesLocation } = await getBrandAndLocation(brandSlug, locationSlug);
  if (!brand || !location || !brandMatchesLocation || !locationOpen(location)) notFound();

  try {
    const [menu, activeCombos, options, activeStandardDiscounts, soldOutProductIds] = await Promise.all([
      getMenuForRender({
        brandId: brand.id,
        locationId: location.id,
      }),
      getStorefrontCombos(brand.id, location.id),
      storefrontRows('toppings', '', location.id),
      getActiveStandardDiscounts({
        brandId: brand.id,
        locationId: location.id,
        deliveryType: initialDeliveryType,
      }),
      // "Udsolgt i dag" is read fresh per request, outside the shared menu cache.
      readSoldOutProductIds(brand.id, location.id),
    ]);

    return (
      <>
      {brand.slug === 'esmeralda' && <link rel="preload" href="/fonts/inter/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />}
      <BrandPageClient
        initialNow={Date.now()}
        initialDeliveryType={initialDeliveryType}
        brand={brand}
        location={location}
        menu={createMenuPayload(menu, offMenuReferences(activeCombos, options))}
        activeCombos={activeCombos.map(menuCombo)}
        activeStandardDiscounts={activeStandardDiscounts}
        soldOutProductIds={soldOutProductIds}
      />
      </>
    );
  } catch (e: any) {
    await logDiag
      ?.({
        scope: "brand-page",
        message: "Top-level render failure (wrapper)",
        details: {
          brandSlug,
          locationSlug,
          error: String(e?.message ?? e),
          stack: e?.stack ?? null,
        },
      })
      .catch(() => {});

    return (
      <EmptyState
        title="Noget gik galt på brand-siden"
        hint="Der opstod en fejl under renderingen."
        details={
          process.env.NEXT_PUBLIC_ENABLE_ENV_DEBUG
            ? String(e?.stack ?? e)
            : undefined
        }
      />
    );
  }
}
