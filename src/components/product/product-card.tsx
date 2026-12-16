
'use client';
import { useStorefrontV2 } from '@/context/storefront-v2-context';

import { StorefrontProductImage } from './storefront-product-image';
import { isQuantityMethod, quantityOfferLabel } from '@/lib/automatic-discounts';
import { productPriceData } from '@/lib/product-price';
import type { StandardDiscount, ProductForMenu } from '@/types';
import { memo, useState, useMemo, useRef, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { readProductOptions } from '@/lib/product-options-read';
const ProductDialog = dynamic(() => import('./product-dialog').then(module => module.ProductDialog));
import { useCart } from "@/context/cart-context";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Skeleton } from "../ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Plus } from "lucide-react";
import { Button } from "../ui/button";
import {formatPrice} from '@/lib/storefront-format';
import {useAnalytics} from '@/context/analytics-context';
import {useProductLink} from '@/context/product-link-context';
import {useStorefrontCatalog} from '@/context/storefront-catalog';

interface ProductCardProps {
  product: ProductForMenu;
  activeDiscounts: StandardDiscount[];
  upsellId?: string;
  upsellInteractionId?: string;
  compact?: boolean;
  badgeOverride?: string | null;
  onProductAdded?: (directAdd: boolean) => void;
}

export function ProductCardSkeleton() {
  return (
    <div className="flex w-full items-start gap-4 py-4 border-b">
      <Skeleton className="h-24 w-24 rounded-md shrink-0" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-5 w-3/4" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-1/2" />
        <div className="pt-2 flex items-center justify-between">
          <Skeleton className="h-5 w-12" />
          <Skeleton className="h-10 w-10 rounded-md" />
        </div>
      </div>
    </div>
  );
}


export const ProductCard = memo(function ProductCard({ product, activeDiscounts, upsellId, upsellInteractionId, compact = false, onProductAdded, badgeOverride }: ProductCardProps) {
  const isV2 = useStorefrontV2();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [allToppingGroups, setAllToppingGroups] = useState<any[]>([]);
  const [allToppings, setAllToppings] = useState<any[]>([]);
  const [isPending, setIsPending] = useState(false);
  const [optionError, setOptionError] = useState(false);
  const [loadedOptionKey, setLoadedOptionKey] = useState('');
  const pending = useRef(false);
  const upsellAdded = useRef(false);
  const generation = useRef(0);
  const { toast } = useToast();

  const { deliveryType, location, cartReady, cartItems, addToCart } = useCart();
  const optionKey = `${product.brandId}/${location?.id}/${product.id}`;
  const {trackEvent} = useAnalytics();
  // "Udsolgt i dag": listed greyed out, but it cannot be opened or added.
  const soldOut = useStorefrontCatalog().soldOut.has(product.id);
  const count = cartItems.filter(item => item.itemType === 'product' && item.id === product.id).reduce((n,item)=>n+item.quantity,0);
  const onAdded = (directAdd = false) => {if (upsellId) {upsellAdded.current=true;} if (upsellId) trackEvent('upsell_accepted',{upsellId,productId:product.id,interactionId:upsellInteractionId,locationId:location?.id}); onProductAdded?.(directAdd);};

  const priceData = useMemo(() => productPriceData(product, activeDiscounts, deliveryType), [product, activeDiscounts, deliveryType]);


  const { basePrice, finalPrice, hasOffer, applicableDiscount } = priceData;

  const productForDialog: ProductForMenu & { basePrice?: number } = useMemo(() => ({
      ...product,
      price: finalPrice,
      basePrice,
  }), [product, finalPrice, basePrice, hasOffer]);

  const getBadgeText = () => {
    if (soldOut) return "Udsolgt i dag";
    if (badgeOverride !== undefined) return badgeOverride;
    if (hasOffer) return "Tilbud";
    const quantityOffer = activeDiscounts.find(d => isQuantityMethod(d.discountMethod) &&
      ((d.discountType === 'product' && d.referenceIds.includes(product.id)) ||
       (d.discountType === 'category' && !!product.categoryId && d.referenceIds.includes(product.categoryId))));
    if (quantityOffer) return quantityOfferLabel(quantityOffer);
    if (product.isFeatured) return "Udvalgt";
    if (product.isNew) return "Nyhed";
    if (product.isPopular) return "Populær";
    return null;
  };

  const badgeText = getBadgeText();
  
  useEffect(() => {
    pending.current = false;setIsPending(false);setOptionError(false);setIsDialogOpen(false);
    return () => { generation.current++; pending.current = false; };
  }, [optionKey]);
  const handleCardClick = async () => {
    if (soldOut || !location || pending.current) return;
    const request = ++generation.current;
    pending.current = true;
    setIsPending(true); setOptionError(false);
    try {
      const options = product.toppingGroupIds?.length
        ? await readProductOptions(product.brandId, location.id)
        : {toppings: [], groups: []};
      if (request !== generation.current) return;
      if (!Array.isArray(options.toppings) || !Array.isArray(options.groups)) throw new Error('Invalid option response');
      setAllToppings(options.toppings); setAllToppingGroups(options.groups);setLoadedOptionKey(optionKey); setIsDialogOpen(true);
    } catch { if (request === generation.current) setOptionError(true); }
    finally { if (request === generation.current) {pending.current = false; setIsPending(false);} }
  };

  // Shareable product links (?produkt=): the menu opens the linked product once, and an open
  // dialog keeps the address in sync. Upsell offers never take over or change the address.
  const link = useProductLink();
  useEffect(() => {
    if (upsellId || !location || !cartReady || !link.claim(product.id)) return;
    void handleCardClick();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [upsellId, location?.id, cartReady, product.id, link]);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (upsellId) return;
    if (isDialogOpen) link.opened(product.id); else if (wasOpen.current) link.closed(product.id);
    wasOpen.current = isDialogOpen;
  }, [isDialogOpen, upsellId, product.id, link]);


  return (
    <>
      <article data-v2-product-card={isV2 || undefined} data-sold-out={soldOut || undefined} aria-disabled={soldOut || undefined}
        className={cn("group flex w-full items-start gap-4 border-b", soldOut ? "cursor-default opacity-60 grayscale" : "cursor-pointer", compact ? "py-3" : "py-4")}
        onClick={handleCardClick}
      >
        <div className={cn("relative shrink-0 overflow-hidden rounded-md", compact ? "h-16 w-16" : "h-24 w-24")}>
          <StorefrontProductImage
            product={product}
            variant="thumb"
            alt={product.productName || 'Produktbillede'}
            fill
            sizes={compact ? "64px" : "96px"}
            className="object-cover"
            data-ai-hint="delicious food"
          />
          {badgeText && (
            <Badge className={cn(
                "absolute top-2 left-2",
                hasOffer && !soldOut && "bg-destructive/80",
                soldOut && "bg-muted-foreground"
            )}>
                {badgeText}
            </Badge>
          )}
        </div>

        <div className="min-w-0 flex-1 flex flex-col h-full">
          <div className="flex-1">
            <h3 className="font-semibold"><button type="button" className="text-left" disabled={soldOut} aria-label={soldOut ? `${product.productName} er udsolgt i dag` : `Se ${product.productName}`} onClick={event=>{event.stopPropagation();void handleCardClick();}}>{product.productName}</button></h3>{count > 0 && <span className="text-xs font-medium">{count} i kurven</span>}
            <p className={cn("text-sm text-muted-foreground", compact ? "line-clamp-1" : "line-clamp-2")}>{product.description}</p>
          </div>
          <div className="flex items-center justify-between mt-2">
            <div>
              {hasOffer ? (
                <>
                  <p className="font-semibold text-sm text-destructive">{formatPrice(finalPrice)}</p>
                  <p className="text-xs text-muted-foreground line-through">{formatPrice(basePrice)}</p>
                </>
              ) : (
                <p className="font-semibold text-foreground">{formatPrice(finalPrice)}</p>
              )}
            </div>
            <Button type="button" aria-label={soldOut ? `${product.productName} er udsolgt i dag` : `Tilføj ${product.productName}`} aria-busy={isPending} disabled={soldOut || isPending || !cartReady} onClick={event => {
              event.stopPropagation();
              if(upsellId && upsellAdded.current)return;
              if (product.toppingGroupIds?.length) {void handleCardClick(); return;}
              if (addToCart(product,1,[],basePrice,finalPrice,undefined,upsellId) === false) {toast({title:'Varen kunne ikke tilføjes',description:'Prøv igen, når kurven er klar.'}); return;}
              trackEvent('add_to_cart', {productId: product.id, locationId: location?.id, itemsCount: 1, cartValue: finalPrice, deliveryType});
              onAdded(true); toast({title:'Tilføjet til kurven',description:product.productName,duration:2200});
            }} size={isV2 ? "default" : "icon"} className={cn("h-11 bg-primary hover:bg-primary/90 text-primary-foreground rounded-md shrink-0", isV2 ? "px-4" : "w-11")}>
                {isPending ? <Loader2 className="h-5 w-5 animate-spin" /> : isV2 ? "Tilføj" : <Plus className="h-5 w-5"/>}
            </Button>
          </div>
        </div>
      </article>
      {optionError && <p role="alert" className="text-sm text-destructive">Tilvalg kunne ikke indlæses. <button className="underline" onClick={handleCardClick}>Prøv igen</button></p>}
      {isDialogOpen && loadedOptionKey === optionKey && <ProductDialog
        product={productForDialog}
        allToppingGroups={allToppingGroups}
        allToppings={allToppings}
        isOpen={isDialogOpen}
        setIsOpen={setIsDialogOpen}
        applicableDiscount={applicableDiscount}
        onAdded={onAdded}
        upsellId={upsellId}
      />}
    </>
  );
});
