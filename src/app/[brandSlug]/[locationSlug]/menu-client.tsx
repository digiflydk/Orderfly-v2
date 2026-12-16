'use client';

import { createPortal } from 'react-dom';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  Brand,
  Category,
  ComboMenu,
  Location,
  StandardDiscount,
  ProductForMenu,
  TimeSlotResponse,
} from '@/types';
import { useCart } from '@/context/cart-context';
import { useStorefrontV2 } from '@/context/storefront-v2-context';
import { availableCombo, comboEligible } from '@/lib/combo-eligibility';
import { searchMenu, type DisplayProduct } from '@/lib/menu-display';
import { DesktopCart } from '@/components/cart/desktop-cart';
import { CategoryNav } from '@/components/layout/category-nav';
import { MobileFloatingCart } from '@/components/cart/mobile-floating-cart';
import {PromotionStrip} from '@/components/product/promotion-strip';
import { OffersSection } from '@/components/product/offers-section';
import { ComboSection } from '@/components/product/combo-section';
import { CategorySection } from '@/components/product/category-section';
import { TimeSelector } from '@/components/checkout/time-selector';
import { Skeleton } from '@/components/ui/skeleton';
import { useAnalytics } from '@/context/analytics-context';
import { openDeliveryModal } from '@/lib/delivery-modal-state';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Info } from 'lucide-react';
import {StorefrontCatalog} from '@/context/storefront-catalog';
import {ProductLinkProvider, requestedProductId} from '@/context/product-link-context';
import {CartEditor} from '@/components/cart/cart-editor';
import {formatPrice} from '@/lib/storefront-format';
import { calculateTimeSlots } from '@/lib/time-slots';
import { useMenuToolbarSlots } from '@/components/layout/menu-toolbar-slots';

interface MenuClientProps {
  initialNow?: number;
  initialDeliveryType?: 'pickup' | 'delivery';
  brand: Brand;
  location: Location;
  initialCategories: Category[];
  initialProducts: DisplayProduct[]; // All products passed from server
  /** Hidden-category combo components and linked option products: data for combos and options, never listed. */
  initialOffMenuProducts?: ProductForMenu[];
  initialActiveCombos: ComboMenu[];
  initialActiveStandardDiscounts: StandardDiscount[];
  /** "Udsolgt i dag" at this location: listed greyed out, never orderable, combo choice, option or upsell. */
  soldOutProductIds?: string[];
}

export function MenuClient({
  initialNow,
  initialDeliveryType = 'pickup',
  brand,
  location,
  initialCategories,
  initialProducts,
  initialOffMenuProducts = [],
  initialActiveCombos,
  initialActiveStandardDiscounts,
  soldOutProductIds = [],
}: MenuClientProps) {
  const isV2 = useStorefrontV2();
  const { setCartContext, deliveryType, itemCount, standardDiscounts, cartReady } = useCart();
  const { trackEvent, measurementKey } = useAnalytics();
  const toolbarSlots = useMenuToolbarSlots(brand.slug, location.id);
  const categoryRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const categoryCallbacks = useMemo(() => Object.fromEntries(initialCategories.map(category => [category.id, (element: HTMLDivElement | null) => { categoryRefs.current[category.id] = element; }])), [initialCategories]);
  const [activeCategory, setActiveCategory] = useState<string>('offers');
  const [search, setSearch] = useState('');
  const viewKey = `orderfly.menu-view.${brand.id}.${location.id}`;
  useEffect(() => {
    try {
      const view = JSON.parse(sessionStorage.getItem(viewKey) || 'null');
      // A product link must find its card, so a saved search is not restored over it.
      if (view && typeof view.search === 'string' && !requestedProductId(initialProducts)) setSearch(view.search.slice(0,200));
      if (view && typeof view.scroll === 'number') requestAnimationFrame(() => window.scrollTo(0,view.scroll));
    } catch { /* Browsing still works without storage. */ }
    const save = () => {try {const view = JSON.parse(sessionStorage.getItem(viewKey)||'{}'); sessionStorage.setItem(viewKey,JSON.stringify({...view,scroll:window.scrollY}));} catch {}};
    window.addEventListener('pagehide',save);
    return () => {save(); window.removeEventListener('pagehide',save);};
  }, [viewKey]);
  const changeSearch = (value: string) => {setSearch(value); try {sessionStorage.setItem(viewKey,JSON.stringify({search:value,scroll:window.scrollY}));} catch {}};
  const [now, setNow] = useState(() => new Date(initialNow ?? Date.now()));
  const activeStandardDiscounts = cartReady ? standardDiscounts : deliveryType === initialDeliveryType || !deliveryType ? initialActiveStandardDiscounts : [];
  const mode = deliveryType || initialDeliveryType;
  const soldOut = useMemo(() => new Set(soldOutProductIds), [soldOutProductIds]);
  // What combos, options and upsells may refer to; only initialProducts are listed. A sold-out product is left out,
  // so combo choices, linked options and upsell offers drop it and a combo stays only while it can be completed.
  const catalogProducts = useMemo(() => [...initialProducts, ...initialOffMenuProducts].filter(product => !soldOut.has(product.id)),
    [initialProducts, initialOffMenuProducts, soldOut]);
  const activeCombos = useMemo(() => {
    // A restaurant-only component is unavailable online (like an inactive one); its option is left out.
    const orderable = catalogProducts.filter(product => product.dineInOnly !== true);
    return initialActiveCombos.flatMap(combo => {
      if ((combo.storefrontVersions?.length && !combo.storefrontVersions.includes(isV2 ? 'v2' : 'v1')) ||
        !comboEligible(combo, {brandId: brand.id, locationId: location.id, deliveryType: mode, now})) return [];
      const offered = availableCombo(combo, orderable);
      return offered ? [offered] : [];
    });
  }, [initialActiveCombos, catalogProducts, brand.id, location.id, mode, now, isV2]);
  const visibleProducts = useMemo(() => searchMenu(initialProducts, search), [initialProducts, search]);
  const visibleCombos = useMemo(() => searchMenu(activeCombos, search), [activeCombos, search]);
  const productsByCategory = useMemo(() => {
    const groups = new Map<string, DisplayProduct[]>();
    for (const product of visibleProducts) {
      const id = product.displayCategoryId || product.categoryId;
      if (!id) continue;
      const group = groups.get(id);
      if (group) group.push(product); else groups.set(id, [product]);
    }
    return groups;
  }, [visibleProducts]);
  const visibleCategories = useMemo(() => initialCategories.filter(c => c.id === 'offers' || productsByCategory.has(c.id)), [initialCategories, productsByCategory]);
  // V2 only displays the fulfillment method here. Slot generation belongs to checkout.
  const timeSlots = useMemo(() => isV2 ? null : calculateTimeSlots(location, undefined, now), [isV2, location, now]);

  useEffect(() => {
    setCartContext(brand, location, {deliveryType: initialDeliveryType, discounts: initialActiveStandardDiscounts});
  }, [brand, location, setCartContext, initialDeliveryType, initialActiveStandardDiscounts]);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const timer = setInterval(tick, 30000);
    window.addEventListener('focus', tick);
    return () => { clearInterval(timer); window.removeEventListener('focus', tick); };
  }, []);
  const trackedMenu = useRef('');
  useEffect(() => {
    const key = `${brand.id}/${location.id}/${measurementKey}`;
    if (trackedMenu.current === key) return;
    if (trackEvent('view_menu', {locationId: location.id, items: initialProducts.map(product => ({ item_id: product.id, quantity: 1 }))})) trackedMenu.current = key;
  }, [brand.id, location.id, trackEvent, measurementKey]);

  useEffect(() => {
    // OF-399: Show delivery modal only if a delivery method has not been previously selected in this session.
    if (typeof window !== 'undefined') {
      const requestedDeliveryMethod = new URLSearchParams(window.location.search).get('deliveryMethod');
      let savedDeliveryMethod: string | null = null;
      try {
        savedDeliveryMethod = localStorage.getItem('deliveryMethod');
      } catch {
        // The query parameter can still provide a valid selection.
      }
      const hasRequestedDeliveryMethod =
        requestedDeliveryMethod === 'delivery' || requestedDeliveryMethod === 'pickup' || requestedDeliveryMethod === 'takeaway';
      if (!hasRequestedDeliveryMethod && !savedDeliveryMethod) {
        openDeliveryModal({ brandSlug: brand.slug, locationSlug: location.slug, location });
      }
    }
  }, [brand.slug, location.slug]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const categoryId = entry.target.id.replace('category-', '');
            setActiveCategory(categoryId);
          }
        });
      },
      { rootMargin: '-100px 0px -50% 0px', threshold: 0 },
    );

    const currentRefs = categoryRefs.current;
    Object.values(currentRefs).forEach((el) => {
      if (el) observer.observe(el);
    });

    return () => {
      Object.values(currentRefs).forEach((el) => {
        if (el) observer.unobserve(el);
      });
    };
  }, [initialCategories, visibleCombos.length, search]);

  const hasPromotionalDiscounts = activeStandardDiscounts.some(
    (d) => d.assignToOfferCategory,
  );

  return (
    <ProductLinkProvider products={initialProducts}>
    <StorefrontCatalog products={catalogProducts} combos={activeCombos} soldOut={soldOut}>
      {toolbarSlots && createPortal(<TimeSelector timeSlots={timeSlots} compact modeOnly={isV2} />, toolbarSlots.controls)}
      {toolbarSlots && createPortal(<MobileFloatingCart floating={false} compact />, toolbarSlots.cart)}
      <div data-commerce-root className="bg-[var(--storefront-menu-background,#FFF8F0)]">
      <div className={brand.slug === 'esmeralda' ? "storefront-frame" : "container mx-auto max-w-[1140px] px-4"}>
        {brand.slug !== 'esmeralda' && <div className="py-4">
          <TimeSelector timeSlots={timeSlots} />
          {mode === 'delivery' && location.minOrder > 0 && <p className="mt-2 text-sm text-muted-foreground">Minimumsbestilling til levering: {formatPrice(location.minOrder)} før rabatter.</p>}
        </div>}

        <div data-storefront-categories className="sticky top-16 z-30 bg-[var(--storefront-nav-background,#fff8f0e6)] backdrop-blur-sm -mx-4 px-4 py-2 border-t border-b">
          <CategoryNav categories={visibleCategories} hasCombos={visibleCombos.length > 0}
            hasPromotionalDiscounts={hasPromotionalDiscounts} brand={brand} activeCategory={activeCategory}
            search={search} onSearchChange={changeSearch} />
        </div>

        <div data-menu-grid className="grid grid-cols-1 lg:grid-cols-3 lg:gap-6">
          <div className="lg:col-span-2 min-w-0">
            {!search && <PromotionStrip discounts={activeStandardDiscounts} products={initialProducts} />}
            <div className="space-y-12 py-6">
              {!visibleProducts.length && !visibleCombos.length && <p role="status">Ingen varer matcher søgningen.</p>}
              {hasPromotionalDiscounts && (
                <OffersSection
                  brand={brand}
                  location={location}
                  activeDiscounts={activeStandardDiscounts}
                  allProducts={visibleProducts}
                  categoryRef={(el) => (categoryRefs.current['offers'] = el)}
                />
              )}

              {visibleCombos.length > 0 && (
                <ComboSection
                  brand={brand}
                  location={location}
                  combos={visibleCombos}
                  comboProducts={catalogProducts}
                  categoryRef={(el) => (categoryRefs.current['combos'] = el)}
                />
              )}

              {visibleCategories
                .filter((c) => c.id !== 'offers')
                .map((category) => (
                  <CategorySection
                    key={`cat-section-${category.id}`}
                    brandId={brand.id}
                    locationId={location.id}
                    category={category}
                    products={productsByCategory.get(category.id)!}
                    activeDiscounts={activeStandardDiscounts}
                    categoryRef={categoryCallbacks[category.id]}
                  />
                ))}
            </div>
          </div>

          <div className="hidden lg:block lg:col-span-1 py-6">
            <div data-menu-cart className="sticky top-32 h-auto">
              <DesktopCart />
            </div>
          </div>
        </div>
      </div>

      {itemCount > 0 && <MobileFloatingCart />}
      <CartEditor />
    </div></StorefrontCatalog>
    </ProductLinkProvider>
  );
}
