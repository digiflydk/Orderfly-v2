
'use client';

import { usePathname } from 'next/navigation';
import type { Brand, Location } from '@/types';
import { CookieConsent } from '@/components/cookie-consent';
import { useState } from 'react';
import { Header } from '@/components/layout/header';
import { Footer } from '@/components/layout/footer';
import { MenuHeader } from '@/components/layout/menu-header';
import { useStorefrontV2 } from '@/context/storefront-v2-context';
import { isClubPath } from '@/lib/loyalty/portal-path';
import { MENU_CARD_ROUTE, storefrontSegments } from '@/lib/brand-subdomain';
import { EsmeraldaClubFooter } from './club/portal-frame';
import type { PublicCookieTexts } from '@/lib/cookie-texts';

/**
 * Route content arrives as a streamed React Server Components reference. While its
 * client chunks (e.g. `error.tsx`) are still loading, React suspends on it. If it
 * suspends directly under a host element, the vendored React 19.2 canary replays that
 * element without resetting its hydration cursor and throws #418 ("server rendered HTML
 * didn't match the client"). A component boundary is replayed safely, so the route
 * content is always rendered through one.
 */
export function RouteContent({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

export function BrandLayoutClient({
  children,
  brand,
  location,
  cookieBanner,
}: {
  children: React.ReactNode;
  brand: Brand | null;
  location?: Location | null;
  cookieBanner?: { texts: PublicCookieTexts; show: boolean };
}) {
  const pathname = usePathname();
  const isV2 = useStorefrontV2();
  const [isCookieModalOpen, setIsCookieModalOpen] = useState(false);
  
  if (!brand) {
    return (
        <div className="flex flex-col min-h-screen items-center justify-center">
            <p>Loading brand information...</p>
        </div>
    );
  }
  
  // The same page reads /{brand}/x on orderfly.dk and /x on the brand subdomain.
  const segments = storefrontSegments(pathname, brand.slug);
  const isOrderPage = segments.length >= 1 && !['about','contact','privacy','terms','order'].includes(segments[0]);
  // The stamp card portal renders its own header and <main>.
  const isClub = isClubPath(pathname, brand.slug);
  const showGlobalHeader = !isOrderPage && !isClub;
  // Location routes render their header with server-fetched location data.
  const showMenuHeader = isOrderPage && !isClub && segments[0] === 'checkout';
  const Content = isClub || (isOrderPage && !showMenuHeader) ? 'div' : 'main';
  // The QR menu card (/menukort/{location}, MENU_CARD_ROUTE) is a full-screen reader without the storefront footer
  // and with the cookie banner as one slim line at the top, so its bottom controls stay visible.
  const isMenuCard = segments[0] === MENU_CARD_ROUTE;

  return (
      <div
        className="flex flex-col min-h-screen"
      >
        {/* V2: the landing page shares the menu's header (logo, account, info). */}
        {showGlobalHeader && (isV2 && segments.length === 0 ? <MenuHeader brand={brand} /> : <Header brand={brand} />)}
        {showMenuHeader && <MenuHeader brand={brand} />}
        <Content className="flex-1 w-full">
            <RouteContent>{children}</RouteContent>
        </Content>
        {isClub && brand.slug === 'esmeralda' ? <EsmeraldaClubFooter onOpenCookieSettings={() => setIsCookieModalOpen(true)} /> : !isMenuCard && (
          <Footer
            brand={brand}
            location={location ?? undefined}
            version="1.0.243 • OF-513"
            onOpenCookieSettings={() => setIsCookieModalOpen(true)}
          />
        )}
        <CookieConsent brandId={brand.id} isModalOpen={isCookieModalOpen} setIsModalOpen={setIsCookieModalOpen}
          compact={isV2} bar={isMenuCard} initialTexts={cookieBanner?.texts} initialShowBanner={cookieBanner?.show} />
      </div>
  );
}
