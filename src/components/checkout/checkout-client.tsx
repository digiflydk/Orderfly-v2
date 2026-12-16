'use client';
import * as ReactDOM from 'react-dom';
import { useStorefrontV2 } from '@/context/storefront-v2-context';
import {NEWSLETTER_CONSENT_VERSION,newsletterConsentText} from '@/lib/marketing/consent';
import {formatPrice,itemCountLabel,localizeTime} from '@/lib/storefront-format';
import { Textarea } from '@/components/ui/textarea';
import { ManagedDeliveryQuote, managedQuoteExpired, type ManagedDeliveryQuoteView } from './managed-delivery-quote';
import { ManagedDeliveryLoading } from './managed-delivery-loading';
import { customerDeliveryEstimate } from '@/lib/delivery/customer-eta';
import {useDeliveryPricePreview} from './use-delivery-price-preview';
import { useManagedDeliveryQuote } from './use-managed-delivery-quote';
import { normalizeDeliveryPhone } from '@/lib/delivery/quotes/phone';
import { normalizeDanishDeliveryAddress, deliveryUnitFits, DELIVERY_UNIT_MAX } from '@/lib/delivery/quotes/address';
import { requestManagedDeliveryQuoteAction } from '@/app/checkout/actions';
import { useCheckoutKeyboard } from '@/hooks/use-checkout-keyboard';
import { statisticsAllowed } from '@/lib/analytics';

import { displayFulfillmentTime, managedDeliverySelection } from '@/lib/fulfillment-time';
import { managedDeliveryAsap, resolveManagedFulfillmentTime, type ManagedAsapPin } from '@/lib/delivery/public-schedule';
import { useManagedDeliverySchedule, useServerNow } from '@/context/delivery-price-context';
import { checkoutItems } from '@/lib/checkout-items';
import { requestHostedCheckout } from '@/lib/checkout-request';
import { optionalCheckoutValue } from '@/lib/optional-checkout';
import { basketTotals } from '@/lib/basket-totals';
import { lineMoney, sumMoney } from '@/lib/money';
import { newsletterAllowsStacking, isSignupDiscount } from '@/lib/promotion-rules';

import * as React from 'react';
import { useCart } from "@/context/cart-context";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { StorefrontProductImage } from '@/components/product/storefront-product-image';
import Link from "next/link";
import { useForm, FormProvider, type UseFormReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { useClubSession } from '@/hooks/use-club-session';
import { getDiscountCardCheckoutEnabledAction, getDiscountCardCheckoutOfferAction, getNewsletterSignupDiscountAction, getCheckoutSignupAction, newsletterSyncAvailableAction, validateDiscountAction } from "@/app/checkout/actions";
import type { NewsletterDiscountOffer, CheckoutSignupConfig } from "@/app/checkout/actions";
import { useToast } from "@/hooks/use-toast";
import { Loader2, X, Tag, Truck, Store, Clock, ShoppingCart, AlertTriangle, ArrowLeft } from "lucide-react";
import { Badge } from "../ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { useParams } from "next/navigation";
import { brandSlugFromHost, brandSubdomainUrl, storefrontPath as brandStorefrontPath } from '@/lib/brand-subdomain';
import { useStorefrontPath } from "@/hooks/use-storefront-path";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from "@/components/ui/alert-dialog";
import type {
  Brand,
  PaymentDetails,
  TimeSlotResponse,
  MinimalCartItem,
  Location,
  Upsell,
  ProductForMenu,
  CustomerInfo,
} from '@/types';
import { checkoutDiscount, type CheckoutDiscount } from '@/lib/discount-record';
import { TimeSlotDialog } from "./timeslot-dialog";
import { Alert, AlertTitle, AlertDescription } from "../ui/alert";
import Cookies from "js-cookie";
import { useAnalytics } from '@/context/analytics-context';
import { cn } from '@/lib/utils';
import { storefrontCheckoutMethods, type CheckoutPaymentMethod } from '@/lib/merchant-payment-methods';


import { isLockedItem } from '@/lib/cart-utils';
import { calculateTimeSlots } from '@/app/superadmin/locations/client-actions';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  FormDescription
} from '@/components/ui/form';

// Hosted payment pages the checkout can redirect to: Worldline (src/lib/payments/worldline-client.ts
// accepts only this origin) and Stripe. The page does not know a restaurant's provider, and a
// preconnect is only a connection handshake, so both are prepared.
const HOSTED_PAYMENT_ORIGINS = ['https://v1.checkout.bambora.com', 'https://checkout.stripe.com'];

const checkoutSchema = z.object({
  name: z.string().min(2, "Indtast dit navn"),
  email: z.string().email("Indtast en gyldig e-mailadresse"),
  phone: z.string().min(5, "Indtast dit telefonnummer"),
  street: z.string().optional(),
  zipCode: z.string().optional(),
  city: z.string().optional(),
  deliveryInstructions: z.string().max(400, 'Leveringsinstruktioner må højst være 400 tegn.').optional(),
  deliveryUnit: z.string().regex(/^[^\p{Cc}\p{Cf}\p{Cs}]*$/u, 'Etage/dør må kun indeholde almindelige tegn (ingen skjulte tegn eller styretegn).').refine(deliveryUnitFits, `Etage/dør må højst være ${DELIVERY_UNIT_MAX} tegn.`).optional(),
  subscribeToNewsletter: z.boolean().default(false),
  clubTermsAccepted: z.boolean().default(false),
  useClubDiscount: z.boolean().default(false),
  acceptTerms: z.boolean().refine(val => val === true, {
    message: "Du skal acceptere handelsbetingelserne."
  }),
});

// Formular-type (subscribeToNewsletter er valgfrit)
interface CheckoutFormValues {
  name: string;
  email: string;
  phone: string;
  street?: string;
  zipCode?: string;
  city?: string;
  deliveryInstructions?: string;
  deliveryUnit?: string;
  subscribeToNewsletter?: boolean;
  clubTermsAccepted?: boolean;
  useClubDiscount?: boolean;
  acceptTerms: boolean;
}

interface CheckoutClientProps {
  brand: Brand;
  location: Location;
  managedDeliveryEnabled?: boolean;
}

function BagFeeRow() {
  const isV2 = useStorefrontV2();
  const { brand, includeBagFee, toggleBagFee } = useCart();
  const [isAlertOpen, setIsAlertOpen] = useState(false);

  if (!brand?.bagFee || brand.bagFee <= 0) {
    return null;
  }

  const handleRemove = () => {
    setIsAlertOpen(true);
  };

  const handleConfirmRemove = () => {
    toggleBagFee(false);
    setIsAlertOpen(false);
  };

  if (!includeBagFee) {
    return null;
  }

  return (
    <>
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-5 w-5 text-muted-foreground"
            onClick={handleRemove}
          >
            <X className="h-4 w-4" />
          </Button>
          <span>Pose</span>
        </div>
        <span>{formatPrice(brand.bagFee)}</span>
      </div>
      <AlertDialog open={isAlertOpen} onOpenChange={setIsAlertOpen}>
        <AlertDialogContent data-storefront-version={isV2 ? '2' : undefined}>
          <AlertDialogHeader>
            <AlertDialogTitle>Er du sikker?</AlertDialogTitle>
            <AlertDialogDescription>
              Vil du fjerne posen fra din ordre?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuller</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmRemove}>Ja, fjern</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function OrderSummaryContent({discountCardOffer,managedDelivery=false,managedQuote=null,managedFailed=false}:{discountCardOffer:{name:string;percentage:number}|null;managedDelivery?:boolean;managedQuote?:Pick<ManagedDeliveryQuoteView,'customerFeeMinor'|'checkoutTotalMinor'|'currency'>|null;managedFailed?:boolean}) {
  const cart = useCart();
  const {cartItems,brand,deliveryType} = cart;
  const {subtotal,checkoutTotal,itemDiscount,automaticCartDiscount:cartDiscount,voucherDiscount,
    freeDeliveryDiscountApplied,deliveryFee,adminFee,vatAmount} = basketTotals({
      cartItems,brand,deliveryType,location:cart.location,appliedDiscount:cart.appliedDiscount,
      standardDiscounts:cart.standardDiscounts,includeBagFee:cart.includeBagFee,discountCard:discountCardOffer,
    });

  return (
    <div className="space-y-4 commerce-order-summary">
      {cartItems.map(item => {
        const toppingsPrice =
          item.toppings.reduce((sum, topping) => sum + topping.price, 0) * item.quantity;
        const originalLinePrice = item.basePrice * item.quantity + toppingsPrice;
        const discountedLinePrice = item.price * item.quantity + toppingsPrice;
        const hasDiscount = originalLinePrice > discountedLinePrice;

        return (
          <div key={item.cartItemId} className="flex items-start justify-between">
            <div className="flex items-start gap-4">
              <div className="relative h-16 w-16 shrink-0">
                <StorefrontProductImage
                  product={item}
                  variant="thumb"
                  alt={item.productName}
                  fill
                  className="rounded-md object-cover"
                  data-ai-hint="delicious food"
                />
              </div>
              <div>
                <div className="font-medium">
                  {item.productName}{" "}
                  {item.itemType === 'combo' && <Badge>Combo</Badge>}
                </div>
                <p className="text-sm">
                  {hasDiscount ? (
                    <>
                      <span className="font-bold text-foreground">
                        {formatPrice(discountedLinePrice)}
                      </span>
                      <span className="text-muted-foreground line-through ml-2">
                        {formatPrice(originalLinePrice)}
                      </span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">
                      {formatPrice(discountedLinePrice)}
                    </span>
                  )}
                </p>
                {item.toppings.length > 0 && (
                  <ul className="text-xs text-muted-foreground pl-4 mt-1 list-disc">
                    {item.toppings.map(topping => (
                      <li key={topping.name}>
                        {topping.name} (+{formatPrice(topping.price)})
                      </li>
                    ))}
                  </ul>
                )}
                {item.comboSelections && item.comboSelections.length > 0 && (
                  <ul className="text-xs text-muted-foreground pl-4 mt-1 list-disc">
                    {item.comboSelections.flatMap(sel => sel.products).map(p => (
                      <li key={p.id}>{p.name}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <div className="text-right">
              <p className="font-medium">
                {formatPrice((item.price * item.quantity + toppingsPrice))}
              </p>
            </div>
          </div>
        );
      })}
      <Separator />
      <div className="space-y-2 text-sm">
        <div className="flex justify-between">
          <span>Varer</span>
          <span>{formatPrice(subtotal)}</span>
        </div>

        {itemDiscount > 0 && (
          <div className="flex justify-between text-green-600">
            <span>Varerabat</span>
            <span>- {formatPrice(itemDiscount)}</span>
          </div>
        )}
        {cartDiscount && (
          <div className="flex justify-between text-green-600">
            <div className="flex items-center gap-1">
              <Tag className="h-4 w-4" />
              <span>{cartDiscount.name}</span>
            </div>
            <span>- {formatPrice(cartDiscount.amount)}</span>
          </div>
        )}
        {voucherDiscount && (
          <div className="flex justify-between text-green-600">
            <div className="flex items-center gap-1">
              <Tag className="h-4 w-4" />
              <span>{voucherDiscount.name.startsWith('Rabatkort:') ? voucherDiscount.name : `Code: ${voucherDiscount.name}`}</span>
            </div>
            <span>- {formatPrice(voucherDiscount.amount)}</span>
          </div>
        )}

        {deliveryType === 'delivery' && (
          <div className="flex justify-between">
            <span>Levering</span>
            {managedDelivery ? <span>{managedQuote?new Intl.NumberFormat('da-DK',{style:'currency',currency:managedQuote.currency}).format(managedQuote.customerFeeMinor/100):managedFailed?'Ikke beregnet':'Beregnes'}</span> : freeDeliveryDiscountApplied ? (
              <span className="font-semibold text-green-600">Gratis</span>
            ) : (
              <span>{formatPrice(deliveryFee)}</span>
            )}
          </div>
        )}

        <BagFeeRow />

        {adminFee > 0 && (
          <div className="flex justify-between">
            <span>Servicegebyr</span>
            <span>{formatPrice(adminFee)}</span>
          </div>
        )}

        <Separator />
        <div className="flex justify-between font-bold text-lg">
          <span>I alt</span>
          <span>{managedDelivery?(managedQuote?new Intl.NumberFormat('da-DK',{style:'currency',currency:managedQuote.currency}).format(managedQuote.checkoutTotalMinor/100):'Afventer leveringspris'):formatPrice(checkoutTotal)}</span>
        </div>

        {!managedDelivery && vatAmount > 0 && (
          <div className="flex justify-between text-xs text-muted-foreground pt-1">
            <span>Moms inkluderet ({brand?.vatPercentage ?? 25}%)</span>
            <span>{formatPrice(vatAmount)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function CheckoutForm({ location, managedDeliveryEnabled=false, form }: { location: Location;managedDeliveryEnabled?:boolean;form:UseFormReturn<CheckoutFormValues> }) {
  const isV2 = useStorefrontV2();
  const keyboardOpen = useCheckoutKeyboard();
  const { trackEvent, measurementKey, attribution: analyticsAttribution } = useAnalytics();
  const {
    cartItems,
    brand,
    applyDiscount,
    removeDiscount,
    appliedDiscount,
    standardDiscounts,
    includeBagFee,
    deliveryType,
    selectedTime,
    saveCartForCheckout,
    setSelectedTime,
    setDeliveryType
  } = useCart();

  const { toast } = useToast();
  const params = useParams();
  const storefrontPath = useStorefrontPath(params.brandSlug as string);
  const menuPath = storefrontPath(params.locationSlug as string);
  const cardHost = React.useSyncExternalStore(() => () => {}, () => window.location.hostname, () => null);
  const cardNeedsCanonicalHost = !!cardHost && !['localhost','127.0.0.1'].includes(cardHost) && brandSlugFromHost(cardHost) !== params.brandSlug;
  const canonicalCardOrderUrl = `${brandSubdomainUrl(params.brandSlug as string)}${brandStorefrontPath(params.brandSlug as string,true,params.locationSlug as string)}`;
  const club = useClubSession(brand?.slug);
  const clubSignedIn = club.signedIn;
  const clubProfileApplied = useRef(false);
  // A signed-in Club member's own details fill the empty contact fields once; typed values are never overwritten.
  // With the member's e-mail in place, an existing personal discount card applies through the usual server check.
  useEffect(() => {
    if (!club.signedIn || clubProfileApplied.current) return;
    clubProfileApplied.current = true;
    for (const [field, value] of [['name', club.name], ['email', club.email], ['phone', club.phone]] as const) {
      if (value && !String(form.getValues(field) ?? '').trim()) form.setValue(field, value, { shouldDirty: true });
    }
  }, [club, form]);
  const cardLoginPath = `${storefrontPath('club','login')}?returnTo=${encodeURIComponent(storefrontPath(params.locationSlug as string,'checkout'))}`;
  const [isProcessing, setIsProcessing] = useState(false);
  const [isValidatingDiscount, setIsValidatingDiscount] = useState(false);
  const enabledPaymentMethods = useMemo(() => storefrontCheckoutMethods(location, deliveryType || 'pickup', isV2), [location, deliveryType, isV2]);
  const [paymentMethod, setPaymentMethod] = useState<CheckoutPaymentMethod | null>(() => enabledPaymentMethods[0] || null);
  useEffect(() => {
    if (!isProcessing && (!paymentMethod || !enabledPaymentMethods.includes(paymentMethod))) setPaymentMethod(enabledPaymentMethods[0] || null);
  }, [enabledPaymentMethods, paymentMethod, isProcessing]);
  const requestInFlight = useRef(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [paymentUncertain, setPaymentUncertain] = useState(false);
  const [paymentUrl, setPaymentUrl] = useState<string | null>(null);
  const [discountCode, setDiscountCode] = useState('');
  const [isTimeDialogOpen, setIsTimeDialogOpen] = useState(false);
  const [timeSlots, setTimeSlots] = useState<TimeSlotResponse | null>(null);
  const [isLoadingTimes, setIsLoadingTimes] = useState(true);
  const [isDiscountErrorOpen, setIsDiscountErrorOpen] = useState(false);
  const [discountErrorMessage, setDiscountErrorMessage] = useState('');
  const [signupConfig, setSignupConfig] = useState<CheckoutSignupConfig>({mode:'none'});
  const signupConfigRef = useRef<CheckoutSignupConfig>({mode:'none'});
  const [newsletterOffer, setNewsletterOffer] = useState<NewsletterDiscountOffer | null>(null);
  const [newsletterSyncAvailable, setNewsletterSyncAvailable] = useState<boolean | null>(null);
  const [discountCardEnabled,setDiscountCardEnabled] = useState(false);
  const [discountCardOffer, setDiscountCardOffer] = useState<{name:string;percentage:number}|null>(null);
  const {subtotal,checkoutTotal,deliveryFee,freeDeliveryDiscountApplied,itemCount,bagFee,adminFee,vatAmount,itemDiscount,
    automaticCartDiscount:cartDiscount,voucherDiscount,discountCardApplied} = useMemo(() => basketTotals({
      cartItems,appliedDiscount,standardDiscounts,deliveryType,location,brand,includeBagFee,discountCard:discountCardOffer,
    }),[cartItems,appliedDiscount,standardDiscounts,deliveryType,location,brand,includeBagFee,discountCardOffer]);

  useEffect(() => {
    let current = true; setDiscountCardEnabled(false);
    if (brand?.id && location?.id) void getDiscountCardCheckoutEnabledAction(brand.id,location.id)
      .then(enabled=>{if(current)setDiscountCardEnabled(enabled);}).catch(()=>{if(current)setDiscountCardEnabled(false);});
    return ()=>{current=false;};
  },[brand?.id,location?.id]);

  useEffect(() => {
    let current = true;
    setNewsletterSyncAvailable(null);
    if (brand?.id) void newsletterSyncAvailableAction(brand.id)
      .then(value => { if (current) setNewsletterSyncAvailable(value); })
      .catch(() => { if (current) setNewsletterSyncAvailable(false); });
    return () => { current = false; };
  }, [brand?.id]);





  const managedActive=managedDeliveryEnabled&&deliveryType==='delivery';
  const publicDeliverySchedule = useManagedDeliverySchedule();
  const serverNow = useServerNow();
  const deliverySchedule = managedActive ? publicDeliverySchedule : null;
  const minOrderAmount = location?.minOrder ?? 0;
  const isDeliveryBelowMinOrder = !managedActive && deliveryType === 'delivery' && subtotal < minOrderAmount;

  useEffect(() => {
    if (!location?.id) return;
    const refresh = () => { setTimeSlots(calculateTimeSlots(location)); setIsLoadingTimes(false); };
    refresh();
    const interval = setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    return () => { clearInterval(interval); window.removeEventListener('focus', refresh); };
  }, [location]);

  const availableTimes = timeSlots
    ? deliveryType === 'delivery'
      ? timeSlots.delivery_times
      : timeSlots.pickup_times
    : [];

  const consentAttempt = React.useRef<{key:string;id:string}|null>(null);
  const newsletterOptIn = form.watch('subscribeToNewsletter');
  const clubTermsAccepted = form.watch('clubTermsAccepted');
  const useClubDiscount = form.watch('useClubDiscount');
  const personalClubOffer = !signupConfig.clubSignupSuppressed && newsletterOffer?.applicationType === 'club_signup' && newsletterOffer.requiresSignup === false;
  // Signed-in Club members are already members: no signup card.
  const clubSignupShown = signupConfig.mode === 'club' && !!signupConfig.clubProgram && !personalClubOffer && !clubSignedIn;
  const newsletterSelected = personalClubOffer ? useClubDiscount : clubSignupShown ? newsletterOptIn && clubTermsAccepted : signupConfig.mode === 'newsletter' && newsletterOptIn;
  useEffect(() => {
    let current = true;
    let requestVersion = 0;
    setSignupConfig({mode:'none'});
    if (!brand?.id || !location?.id) return;
    const refresh = () => { const request = ++requestVersion; void getCheckoutSignupAction(brand.id,location.id).then(config => {
      if (!current || request !== requestVersion) return;
      const previous = signupConfigRef.current;
        if (previous.clubSignupSuppressed !== config.clubSignupSuppressed || previous.mode !== config.mode || previous.clubProgram?.consentVersion !== config.clubProgram?.consentVersion || previous.clubProgram?.termsVersion !== config.clubProgram?.termsVersion || previous.clubProgram?.campaignVersion !== config.clubProgram?.campaignVersion) {
          form.setValue('subscribeToNewsletter', false); form.setValue('clubTermsAccepted', false); form.setValue('useClubDiscount', false);
          setNewsletterOffer(null);
        }
        signupConfigRef.current = config;
        setSignupConfig(config);
    }).catch(() => { if (current && request === requestVersion) setSignupConfig({mode:'none'}); }); };
    refresh(); window.addEventListener('focus', refresh);
    return () => { current = false; window.removeEventListener('focus', refresh); };
  }, [brand?.id, location?.id, form]);
  const newsletterEmail = form.watch('email');
  const discountCardLookup = useRef<Promise<{name:string;percentage:number}|null>|null>(null);
  useEffect(() => {
    let current = true, running = false, queued = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Revoke the previous contact's benefit immediately, before the debounce.
    setDiscountCardOffer(null);
    const email = newsletterEmail.trim();
    if (!brand?.id || !location?.id || !z.string().email().max(254).safeParse(email).success) return;
    const drain = async () => {
      if (running || !current) return;
      running = true;
      try {
        while (current && queued) {
          queued = false;
          // Waiting effects never enqueue obsolete Server Actions. A contact or
          // scope change can only request its latest valid lookup after this one.
          while (discountCardLookup.current) {
            await discountCardLookup.current;
            if (!current) return;
          }
          if (!current) return;
          queued = false; // Fold focus events received while waiting into this lookup.
          const pending = Promise.resolve().then(() => getDiscountCardCheckoutOfferAction(brand.id,brand.slug,location.id,email)).catch(() => null);
          discountCardLookup.current = pending;
          try { const offer = await pending; if (current) setDiscountCardOffer(offer); }
          finally { if (discountCardLookup.current === pending) discountCardLookup.current = null; }
        }
      } finally { running = false; }
    };
    const refresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { queued = true; void drain(); }, 300);
    };
    refresh(); window.addEventListener('focus',refresh);
    return () => { current = false; if (timer) clearTimeout(timer); window.removeEventListener('focus',refresh); };
  },[brand?.id,brand?.slug,location?.id,newsletterEmail]);
  useEffect(()=>{consentAttempt.current=null;},[newsletterSelected,newsletterEmail]);
  const newsletterStacking = newsletterAllowsStacking(newsletterOffer);
  const newsletterBase = newsletterStacking ? sumMoney([subtotal, -itemDiscount])
    : sumMoney(cartItems.filter(item => !isLockedItem(item))
      .map(item => lineMoney(item.basePrice, item.quantity, item.toppings.map(t => t.price))));
  const newsletterBaseLabel = newsletterStacking ? 'varer efter varerabatter' : 'varer uden anden rabat';
  const newsletterDiscount = useMemo<CheckoutDiscount | null>(() => {
    if (!newsletterOffer || !brand || !location || !deliveryType) return null;
    return checkoutDiscount({...newsletterOffer, code: newsletterOffer.applicationType === 'club_signup' ? 'Club' : 'Nyhedsbrev'});
  }, [newsletterOffer, brand, location, deliveryType]);
  // Preview with the same minimum, rounding and best-price rules as the basket.
  // Selecting a discount ID alone does not mean it saves the customer money.
  const newsletterPreview = useMemo(() => {
    if (!newsletterDiscount) return null;
    const preview = basketTotals({cartItems,appliedDiscount:newsletterDiscount,standardDiscounts,
      deliveryType,location,brand,includeBagFee,discountCard:discountCardOffer});
    return preview.discountCardApplied ? null : preview.voucherDiscount;
  }, [newsletterDiscount, cartItems, standardDiscounts, deliveryType, location, brand, includeBagFee,discountCardOffer]);
  const newsletterBenefitAvailable = !!newsletterPreview &&
    (!appliedDiscount || isSignupDiscount(appliedDiscount)) && !discountCardApplied;
  const newsletterSavingApplied = newsletterBenefitAvailable && newsletterSelected && !!voucherDiscount?.amount &&
    !discountCardApplied && isSignupDiscount(appliedDiscount) && appliedDiscount?.id === newsletterOffer?.id;
  const newsletterMinimumNotMet = !!newsletterOffer && newsletterBase < (newsletterOffer.minOrderValue || 0);
  const newsletterOfferLabel = newsletterOffer && (newsletterOffer.discountType === 'percentage'
    ? `${newsletterOffer.discountValue}%` : formatPrice(newsletterOffer.discountValue));

  useEffect(() => {
    let cancelled = false;
    setNewsletterOffer(null);
    if (signupConfig.clubSignupSuppressed || !brand || !location || !deliveryType || !z.string().email().safeParse(newsletterEmail.trim()).success) {
      setNewsletterOffer(null);
      return;
    }

    const timer = setTimeout(() => { void getNewsletterSignupDiscountAction(
      brand.id,
      location.id,
      subtotal,
      deliveryType,
      newsletterEmail,
      { undiscounted: sumMoney(cartItems.filter(item => !isLockedItem(item)).map(item => lineMoney(item.basePrice, item.quantity, item.toppings.map(t => t.price)))), charged: sumMoney([subtotal, -itemDiscount]) },
    ).then(offer => {
      if (!cancelled) setNewsletterOffer(offer);
    }).catch(() => {
      if (!cancelled) setNewsletterOffer(null);
    }); }, 500);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [brand, location, subtotal, deliveryType, newsletterEmail, standardDiscounts, cartItems, itemDiscount, signupConfig.clubSignupSuppressed, signupConfig.mode, signupConfig.clubProgram?.consentVersion, signupConfig.clubProgram?.termsVersion, signupConfig.clubProgram?.campaignVersion]);

  useEffect(() => {
    if (
      newsletterSelected &&
      newsletterDiscount && newsletterBenefitAvailable
    ) {
      applyDiscount(newsletterDiscount);
    } else if (isSignupDiscount(appliedDiscount)) {
      removeDiscount();
    }
  }, [newsletterSelected, newsletterDiscount, newsletterBenefitAvailable, appliedDiscount?.applicationType, applyDiscount, removeDiscount]);

  // One server check for a typed code and for re-checking an applied code (#972).
  // Null means the check itself failed; the code is then left to the payment check.
  const checkDiscountCode = useCallback((code: string) => {
    if (!brand || !location || !deliveryType) return Promise.resolve(null);
    const discountableSubtotal = sumMoney(cartItems
      .filter(item => !isLockedItem(item))
      .map(item => lineMoney(item.basePrice, item.quantity, item.toppings.map(topping => topping.price))));
    const chargedMerchandiseSubtotal = sumMoney(cartItems.map(item =>
      lineMoney(item.price, item.quantity, item.toppings.map(topping => topping.price))));
    return optionalCheckoutValue(() => validateDiscountAction(code.trim(), brand.id, location.id, discountableSubtotal, deliveryType,
      form.getValues('email'), cartItems.map(item => item.id), chargedMerchandiseSubtotal), null, 8000);
  }, [brand, location, deliveryType, cartItems, form]);

  const handleApplyDiscount = useCallback(async () => {
    if (!discountCode.trim() || requestInFlight.current || paymentUncertain || paymentUrl) return;
    requestInFlight.current = true;

    setIsValidatingDiscount(true);
    try {
      const result = await checkDiscountCode(discountCode) ?? { success: false, message: 'Rabatten kunne ikke kontrolleres. Prøv igen.' };
      if (result.success && result.discount) {
        applyDiscount(result.discount);
        toast({ title: 'Rabat tilføjet', description: 'Rabatkoden er tilføjet.' });
      } else {
        removeDiscount();
        setDiscountErrorMessage(result.message);
        setIsDiscountErrorOpen(true);
      }
    } finally {
      requestInFlight.current = false;
      setIsValidatingDiscount(false);
    }
  }, [paymentUncertain, paymentUrl, discountCode, checkDiscountCode, applyDiscount, removeDiscount, toast]);

  // A code that stops qualifying after the basket or the delivery type changes
  // is removed with a notice, so the shown total and the payment total agree.
  const appliedCode = appliedDiscount && !isSignupDiscount(appliedDiscount) ? appliedDiscount.code : null;
  const basketKey = JSON.stringify([deliveryType, cartItems.map(item => [item.cartItemId, item.id, item.quantity, item.price, item.basePrice, item.toppings.map(t => t.price)])]);
  // Empty at mount: a code applied before the basket was edited elsewhere is re-checked on arrival.
  const checkedBasket = useRef('');
  useEffect(() => {
    if (!appliedCode || checkedBasket.current === basketKey) { checkedBasket.current = basketKey; return; }
    checkedBasket.current = basketKey;
    let current = true;
    void checkDiscountCode(appliedCode).then(result => {
      if (!current || !result) return;
      if (result.success && result.discount) { applyDiscount(result.discount); return; }
      removeDiscount();
      setDiscountErrorMessage(`Rabatkoden ${appliedCode} er fjernet, fordi kurven er ændret. ${result.message}`);
      setIsDiscountErrorOpen(true);
    });
    return () => { current = false; };
  }, [basketKey, appliedCode, checkDiscountCode, applyDiscount, removeDiscount]);

  const checkoutTracked = useRef('');
  // The mobile CTA bar is fixed. Reserve only the part of it that the content after the form
  // (container padding, footer) does not already cover, so "I alt" sits just above the CTA.
  const checkoutFormRef = useRef<HTMLFormElement>(null);
  // Desktop: the sticky summary starts below the page heading, so a full-viewport height would push
  // the pay button below the fold. Fit the column to the space actually left in the viewport.
  const desktopSummaryRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const column = desktopSummaryRef.current;
    if (!column) return;
    let frame = 0;
    const fit = () => { frame = 0; const top = Math.max(24, column.getBoundingClientRect().top); column.style.maxHeight = `${Math.max(320, window.innerHeight - top - 24)}px`; };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(fit); };
    fit();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', schedule); window.removeEventListener('resize', schedule); column.style.removeProperty('max-height'); };
  }, [cartItems.length === 0]);
  const checkoutBarRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const form = checkoutFormRef.current, bar = checkoutBarRef.current;
    const grid = form?.querySelector<HTMLElement>(':scope > .grid');
    if (!form || !bar || !grid || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const trailing = document.documentElement.scrollHeight - (grid.getBoundingClientRect().bottom + window.scrollY);
      const overlap = Math.max(0, Math.ceil(bar.getBoundingClientRect().height - trailing));
      form.style.setProperty('--checkout-bar-overlap', `${overlap}px`);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    observer.observe(document.body);
    return () => { observer.disconnect(); form.style.removeProperty('--checkout-bar-overlap'); };
  }, [cartItems.length === 0]); // The form only mounts once the cart has items.
  useEffect(() => {
    const key = `${brand?.id}/${location?.id}/${measurementKey}`;
    if (!itemCount || checkoutTracked.current === key) return;
    if (trackEvent('start_checkout', {locationId: location?.id, cartValue: checkoutTotal, itemsCount: itemCount, deliveryType, items: cartItems.map(item => ({item_id: item.id, quantity: item.quantity, price: item.itemTotal}))})) checkoutTracked.current = key;
  }, [trackEvent, brand?.id, location?.id, checkoutTotal, itemCount, deliveryType, measurementKey]);

  useEffect(() => {
    const subscription = form.watch((_, { name, type }) => {
      if (type === 'change' && ['name', 'email', 'phone'].includes(name as string)) {
        try {
          const hasTracked = sessionStorage.getItem('customer_info_started');
          if (!hasTracked) {
            if (trackEvent('customer_info_started', {locationId: location?.id})) {
              sessionStorage.setItem('customer_info_started', 'true');
            }
          }
        } catch { /* Browser storage and analytics are optional. */ }
      }
    });
    return () => subscription.unsubscribe();
  }, [form, trackEvent, location?.id]);

  // A scheduled ASAP (kitchen not yet open) stays on the instant first shown at this location while the server still
  // accepts it, so the time and price do not step on every schedule refresh. The summary, the time dialog and the
  // quote all use this one value.
  const pinnedAsap = useRef<ManagedAsapPin | null>(null);
  const managedAsap = useMemo(() => {
    try {
      const asap = deliverySchedule ? managedDeliveryAsap(location, serverNow(), deliverySchedule, pinnedAsap.current) : null;
      pinnedAsap.current = asap && asap.selection !== 'asap' ? { locationId: location.id, at: asap.selection } : null;
      return asap;
    } catch { pinnedAsap.current = null; return null; }
  }, [location, deliverySchedule, timeSlots, serverNow]);

  const asapText = useMemo(() => {
    if (!timeSlots) return "Indlæser…";
    if (deliverySchedule) return managedAsap ? displayFulfillmentTime(managedAsap.at) : 'Ingen ledige leveringstider';
    const text = deliveryType === 'delivery' ? timeSlots.asap_delivery : timeSlots.asap_pickup;
    return text || "Currently unavailable";
  }, [timeSlots, deliveryType, deliverySchedule, managedAsap]);

  const effectiveTime = useMemo(() => {
    if (!managedActive) return selectedTime;
    if (deliverySchedule) return selectedTime === 'asap' && managedAsap ? managedAsap.selection : selectedTime;
    try { return managedDeliverySelection(location, selectedTime, serverNow()); }
    catch { return selectedTime; }
  }, [managedActive, location, selectedTime, timeSlots, deliverySchedule, managedAsap, serverNow]);
  const displayTime = effectiveTime === 'asap' ? asapText : displayFulfillmentTime(effectiveTime);

  const isOrderTimeValid = useMemo(() => {
    try { if (!deliveryType) return false; resolveManagedFulfillmentTime(location, deliveryType, selectedTime, serverNow(), deliverySchedule); return true; }
    catch { return false; }
  }, [location, selectedTime, deliveryType, timeSlots, deliverySchedule, serverNow]);

  const quoteForm=form.watch();
  const quoteJoiningClub=clubSignupShown&&!!quoteForm.subscribeToNewsletter&&!!quoteForm.clubTermsAccepted;
  const quoteCustomer:CustomerInfo & {acceptTerms:boolean;deliveryInstructions?:string}={name:quoteForm.name,email:quoteForm.email,phone:quoteForm.phone,street:quoteForm.street,zipCode:quoteForm.zipCode,city:quoteForm.city,...(managedActive&&quoteForm.deliveryUnit?.trim()?{deliveryUnit:quoteForm.deliveryUnit.trim()}:{}),...(managedActive&&quoteForm.deliveryInstructions?.trim()?{deliveryInstructions:quoteForm.deliveryInstructions.trim()}:{}),acceptTerms:quoteForm.acceptTerms,
    paymentMethod:paymentMethod||'online',subscribeToNewsletter:quoteJoiningClub||signupConfig.mode==='newsletter'&&!!quoteForm.subscribeToNewsletter,
    ...(quoteJoiningClub&&signupConfig.clubProgram?{subscribeToClub:true,clubTermsAccepted:true,clubConsentVersion:signupConfig.clubProgram.consentVersion,clubTermsVersion:signupConfig.clubProgram.termsVersion,clubCampaignVersion:signupConfig.clubProgram.campaignVersion}:{})};
  const quoteInput=brand&&location?{cartItems:checkoutItems(cartItems),customerInfo:quoteCustomer,brandId:brand.id,locationId:location.id,
    paymentDetails:{subtotal,deliveryFee:freeDeliveryDiscountApplied?0:deliveryFee,bagFee,adminFee,vatAmount,discountTotal:sumMoney([itemDiscount||0,cartDiscount?.amount||0,voucherDiscount?.amount||0]),itemDiscountTotal:itemDiscount,cartDiscountTotal:(voucherDiscount??cartDiscount)?.amount||0,cartDiscountName:(voucherDiscount??cartDiscount)?.name,tips:0,taxes:0},
    appliedDiscountId:appliedDiscount?.id||null,brandSlug:brand.slug,locationSlug:location.slug,deliveryTime:effectiveTime}:null;
  // Legal acceptance does not change price; all pricing/contact/scope inputs do.
  const quoteIdentity=JSON.stringify({...quoteInput,customerInfo:{...quoteCustomer,acceptTerms:undefined}});
  const quoteIdentityRef=useRef(quoteIdentity);quoteIdentityRef.current=quoteIdentity;
  const isFormLocked = isProcessing || isValidatingDiscount || paymentUncertain || !!paymentUrl;
  let addressReady=true;
  try { normalizeDanishDeliveryAddress({street:quoteForm.street||'',postcode:quoteForm.zipCode||'',city:quoteForm.city||'',country:location.country,unit:managedActive?quoteForm.deliveryUnit:null}); } catch { addressReady=false; }
  let contactReady=checkoutSchema.pick({name:true,email:true,phone:true}).safeParse(quoteForm).success;
  try { normalizeDeliveryPhone(quoteForm.phone); } catch { contactReady=false; }
  let quoteReady=!!quoteInput&&cartItems.length>0&&isOrderTimeValid&&checkoutSchema.omit({acceptTerms:true}).safeParse(quoteForm).success;
  try {
    normalizeDeliveryPhone(quoteForm.phone);
    normalizeDanishDeliveryAddress({street:quoteForm.street||'',postcode:quoteForm.zipCode||'',city:quoteForm.city||'',country:location.country,unit:managedActive?quoteForm.deliveryUnit:null});
  } catch { quoteReady=false; }
  const pricePreview=useDeliveryPricePreview(managedActive,{brandId:brand?.id||'',locationId:location.id,street:quoteForm.street||'',zipCode:quoteForm.zipCode||'',city:quoteForm.city||''});
  const managed=useManagedDeliveryQuote({enabled:managedActive,requestIdentity:quoteIdentity,input:quoteInput?{...quoteInput,routeReceipt:pricePreview.preview?.routeReceipt}:null,requestQuote:requestManagedDeliveryQuoteAction,autoRequestReady:quoteReady&&pricePreview.done,locked:isFormLocked});
  const managedQuote=managed.state.kind==='ready'&&managed.paymentProof?managed.state.quote:null;
  const preview=pricePreview.preview;
  const previewFee=preview?(freeDeliveryDiscountApplied||preview.freeMinimumMinor!==null&&Math.round((subtotal-(itemDiscount||0)-((voucherDiscount??cartDiscount)?.amount||0))*100)>=preview.freeMinimumMinor?0:preview.baseFeeMinor):null;
  const previewDisplay=preview&&previewFee!==null?{customerFeeMinor:previewFee,checkoutTotalMinor:Math.round((checkoutTotal-(freeDeliveryDiscountApplied?0:deliveryFee))*100)+previewFee,currency:preview.currency}:null;
  // A failed or expired confirmation invalidates the preview: never show its price or "calculated" text next to the
  // failure; the customer requests the price again.
  const managedFailed=managed.failed;
  const displayManagedPrice=managedQuote??(managedFailed?null:previewDisplay);
  const managedDeliveryTimeLabel = customerDeliveryEstimate(managedQuote?.deliveryInterval) ?? `ca. ${localizeTime(displayTime)}`;
  const managedConsent=managed.paymentProof&&managed.checkoutKey?{...managed.paymentProof,checkoutKey:managed.checkoutKey}:null;
  const managedTotal=displayManagedPrice?new Intl.NumberFormat('da-DK',{style:'currency',currency:displayManagedPrice.currency}).format(displayManagedPrice.checkoutTotalMinor/100):'Afventer leveringspris';
  const requestDeliveryPrice=()=>{setCheckoutError(null);void managed.request();};

  const proceedToStripe = async (formValues: CheckoutFormValues, deliveryConsent: typeof managedConsent) => {
      // A slow payment request is not evidence that no session exists. Keep the
      // submission locked until a definitive response; never race it with retry.
      const waiting = setTimeout(() => setCheckoutError('Det tager lidt længere tid at åbne betalingen. Hold siden åben, mens vi kontrollerer den.'), 15000);
      try {
      if (!brand || !location) {
        toast({
          variant: 'destructive',
          title: 'Error',
          description:
            'Restaurantoplysninger mangler. Genindlæs siden og prøv igen.'
        });
        setIsProcessing(false);
        return;
      }

      try { trackEvent('click_purchase', { locationId: location.id, cartValue: checkoutTotal, itemsCount: itemCount, deliveryType }); } catch { /* Optional telemetry. */ }

      const totalDiscount = sumMoney([
        itemDiscount || 0, cartDiscount?.amount || 0, voucherDiscount?.amount || 0,
      ]);

      const effectiveCartLevelDiscount = voucherDiscount ?? cartDiscount;
      const paymentDetails: Omit<PaymentDetails, 'paymentRefId'> = {
        subtotal,
        deliveryFee: freeDeliveryDiscountApplied ? 0 : deliveryFee,
        bagFee,
        adminFee,
        vatAmount,
        discountTotal: totalDiscount,
        itemDiscountTotal: itemDiscount,
        cartDiscountTotal: effectiveCartLevelDiscount?.amount ?? 0,
        cartDiscountName: effectiveCartLevelDiscount?.name,
        tips: 0,
        taxes: 0
      };

      if(managedActive){if(!deliveryConsent||!managedQuote||quoteIdentityRef.current!==quoteIdentity||managedQuoteExpired(managedQuote)){setCheckoutError('Vent på en opdateret leveringspris, og kontrollér beløbet før betaling.');return;}paymentDetails.deliveryFee=deliveryConsent.customerFeeMinor/100;}

      // Recheck even if the page or an upsell dialog has been open for a while.
      try { resolveManagedFulfillmentTime(location, deliveryType!, selectedTime, serverNow(), deliverySchedule); }
      catch { setCheckoutError('Vælg et nyt ledigt tidspunkt.'); setIsTimeDialogOpen(true); return; }
      const finalDeliveryTime = effectiveTime;
      // The server resolves consent ownership from its HttpOnly cookie.
      const anonymousId = undefined;

      const minimalCartItems = checkoutItems(cartItems);

      const joiningClub = clubSignupShown && !!formValues.subscribeToNewsletter && !!formValues.clubTermsAccepted;
      if (clubSignupShown && (formValues.subscribeToNewsletter || formValues.clubTermsAccepted) && !joiningClub) {
        if (!formValues.subscribeToNewsletter) form.setError('subscribeToNewsletter', {message:'Du skal give samtykke til nyhedsbrevet for at blive Club-medlem.'});
        if (!formValues.clubTermsAccepted) form.setError('clubTermsAccepted', {message:'Du skal acceptere Club-vilkårene for at blive medlem.'});
        return;
      }
      const newsletterConsent = joiningClub || signupConfig.mode === 'newsletter' && !!formValues.subscribeToNewsletter;
      if(newsletterConsent && !joiningClub) {
        const key=`${brand.id}/${formValues.email.trim().toLowerCase()}`;
        if(consentAttempt.current?.key!==key)consentAttempt.current={key,id:crypto.randomUUID()};
      }
      // The server receives an explicit consent boolean and stable retry identity.
      const currentAnalyticsSession = statisticsAllowed() ? Cookies.get(`orderfly_session_id_${brand.id}`) : undefined;
      // Hidden Club fields must never survive a previous opt-in or refetch.
      const {clubTermsAccepted: _clubTerms, useClubDiscount: _clubDiscount, deliveryInstructions: _deliveryInstructions, deliveryUnit: _deliveryUnit, ...contactValues} = formValues;
      const customerInfo: CustomerInfo = {
        ...contactValues,
        ...(managedActive&&formValues.deliveryUnit?.trim()?{deliveryUnit:formValues.deliveryUnit.trim()}:{}),
        ...(managedActive&&formValues.deliveryInstructions?.trim()?{deliveryInstructions:formValues.deliveryInstructions.trim()}:{}),
        paymentMethod: paymentMethod || 'online',
        subscribeToNewsletter: newsletterConsent,
        ...(joiningClub && signupConfig.clubProgram ? {subscribeToClub:true,clubTermsAccepted:true,clubConsentVersion:signupConfig.clubProgram.consentVersion,clubTermsVersion:signupConfig.clubProgram.termsVersion,clubCampaignVersion:signupConfig.clubProgram.campaignVersion} : signupConfig.clubSignupSuppressed ? {} : {subscribeToClub:false}),
        ...(newsletterConsent && !joiningClub && consentAttempt.current ? {newsletterConsentId:consentAttempt.current.id,newsletterConsentVersion:NEWSLETTER_CONSENT_VERSION}:{}),
        ...(statisticsAllowed() && currentAnalyticsSession ? {analyticsSessionId: currentAnalyticsSession, analyticsConsent: true, analyticsDevice: window.innerWidth < 768 ? 'mobile' as const : 'desktop' as const, ...(analyticsAttribution ? { analyticsAttribution } : {})} : {})
      };

      const result = await requestHostedCheckout(
        minimalCartItems,
        customerInfo,
        deliveryType!,
        brand!.id,
        location!.id,
        paymentDetails,
        appliedDiscount?.id || null,
        brand!.slug,
        location!.slug,
        finalDeliveryTime,
        anonymousId,
        ...(managedActive&&deliveryConsent?[deliveryConsent]:[])
      );

      setCheckoutError(null);
      if (result.success && result.url) {
        // Keep the URL if navigation is interrupted, so continuing never creates
        // a second order. Storage failure must not prevent hosted payment.
        setPaymentUrl(result.url);
        try { if (result.orderId) saveCartForCheckout(result.orderId); } catch { /* Best-effort browser persistence. */ }
        window.location.assign(result.url);
      } else {
        setPaymentUncertain(result.retryable === false);
        setCheckoutError(result.error || 'Betalingen kunne ikke åbnes. Prøv igen.');
      }
      } catch {
        setPaymentUncertain(true);
        setCheckoutError('Vi kunne ikke bekræfte, om betalingen blev oprettet. Kontakt restauranten, før du starter en ny betaling.');
      } finally {
        clearTimeout(waiting);
      }
  };

  const submitCheckout = async (formValues: CheckoutFormValues) => {
    if (requestInFlight.current || paymentUncertain || paymentUrl) return;
    setCheckoutError(null);
    if (!brand || !location || !deliveryType || !cartItems.length || isDeliveryBelowMinOrder || !isOrderTimeValid || !paymentMethod || !enabledPaymentMethods.includes(paymentMethod)) {
      setCheckoutError('Kontrollér kurven, leveringsmetoden og tidspunktet.');
      return;
    }
    if (deliveryType === 'delivery' && (!formValues.street?.trim() || !formValues.zipCode?.trim() || !formValues.city?.trim())) {
      if (!formValues.street?.trim()) form.setError('street', { message: 'Indtast din adresse.' });
      if (!formValues.zipCode?.trim()) form.setError('zipCode', { message: 'Indtast postnummer.' });
      if (!formValues.city?.trim()) form.setError('city', { message: 'Indtast by.' });
      setCheckoutError('Udfyld leveringsadressen.');
      return;
    }
    const quotedFields=(values:CheckoutFormValues)=>JSON.stringify([values.name,values.email,values.phone,values.street||'',values.zipCode||'',values.city||'',values.deliveryUnit||'',values.deliveryInstructions||'',!!values.subscribeToNewsletter,!!values.clubTermsAccepted,!!values.useClubDiscount]);
    if(managedActive&&(!managedConsent||isValidatingDiscount||quoteIdentityRef.current!==quoteIdentity||quotedFields(formValues)!==quotedFields(quoteForm))){setCheckoutError('Vent på leveringsprisen, før du går til betaling.');return;}
    // This click accepts the displayed immutable price. Never refresh and pay silently.
    const deliveryConsent=managedConsent?{...managedConsent}:null;
    requestInFlight.current = true;
    setIsProcessing(true);
    try {
      await proceedToStripe(formValues,deliveryConsent);
    } finally {
      requestInFlight.current = false;
      setIsProcessing(false);
    }
  };

  const showValidationError = () => setCheckoutError('Kontrollér de markerede felter, før du går til betaling.');
  const handleFormSubmit: React.FormEventHandler<HTMLFormElement> = event => {
    if (paymentUrl) {
      event.preventDefault();
      // Retry navigation to the existing session, never a new checkout request.
      if (!isProcessing) window.location.assign(paymentUrl);
      return;
    }
    void form.handleSubmit(values => submitCheckout(values), showValidationError)(event);
  };
  const handleRemoveDiscount = () => {
    removeDiscount();
    setDiscountCode('');
  };

  if (cartItems.length === 0 && !isProcessing) {
    return (
      <div className="text-center">
        <h1 className="text-2xl font-bold">Din kurv er tom</h1>
        <p className="text-muted-foreground">Tilføj varer, før du går til kassen.</p>
        <Button asChild className="mt-4">
          <Link href={menuPath}>Tilbage til menuen</Link>
        </Button>
      </div>
    );
  }

  const isTermsAccepted = form.watch('acceptTerms');


  // Called as a function, not rendered as <Component/>: a component defined inside render is a new
  // type on every render, so React would remount the checkbox and drop taps landing mid-update.
  const acceptTermsAndCompleteOrder = (isSticky?: boolean) => (
    <div className={cn(isSticky && "container mx-auto max-w-[1140px] px-0")}>
      {isDeliveryBelowMinOrder && (
        <Alert variant="warning" className="mb-4">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>
            Minimumsbestillingen til levering er ikke nået ({formatPrice(minOrderAmount)})
          </AlertTitle>
        </Alert>
      )}
      <div className={cn("mb-4 bg-background", isSticky ? 'px-4' : 'px-0')}>
        <FormField
          control={form.control}
          name="acceptTerms"
          render={({ field }) => (
            <FormItem className="commerce-terms flex flex-row items-center gap-3 space-y-0">
              <FormControl>
                <Checkbox
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  disabled={isFormLocked}
                  className="h-5 w-5"
                />
              </FormControl>
              <div className="space-y-1 leading-none">
                <FormLabel className="text-sm">
                  Jeg accepterer{" "}
                  <Link
                    href={brand?.termsUrl || '/terms'}
                    target="_blank"
                    className="underline"
                  >
                    handelsbetingelserne
                  </Link>
                  .
                </FormLabel>
                <FormMessage />
              </div>
            </FormItem>
          )}
        />
      </div>
      <Button
        type="submit"
        className={cn(
          "w-full font-bold",
          isSticky ? "h-[73.6px] rounded-none text-base" : "h-[55.2px] text-lg"
        )}
        disabled={
          isProcessing || isValidatingDiscount || (!paymentUrl && (
            paymentUncertain || !isTermsAccepted || (managedActive&&!managedConsent) ||
            isDeliveryBelowMinOrder || !isOrderTimeValid || !paymentMethod
          ))
        }
      >
        <div className="flex w-full justify-between items-center px-4">
          <span>{isProcessing ? <><Loader2 className="inline animate-spin mr-2" />{paymentMethod === 'pay_at_pickup' ? 'Sender bestilling…' : 'Åbner betaling…'}</> : paymentMethod === 'pay_at_pickup' ? 'Bestil og betal ved afhentning' : 'Gå til betaling'}</span>
          <span>{managedActive?managedTotal:formatPrice(checkoutTotal)}</span>
        </div>
      </Button>
      {managedActive&&managedQuote&&<p className="mt-2 text-sm text-muted-foreground">Når du går til betaling, accepterer du leveringsprisen og det viste samlede beløb.</p>}
      {paymentMethod === 'pay_at_pickup' && <p className="mt-2 text-sm">Betales ved afhentning. Din ordre sendes til restauranten, når du bestiller.</p>}
      {checkoutError && <p role="alert" className="mt-3 text-sm text-destructive">{checkoutError}</p>}
    </div>
  );

  return (
    <>
      <ManagedDeliveryLoading pending={pricePreview.pending||!previewDisplay&&managed.loadingPending} requestIdentity={quoteIdentity} />
      <div className={isV2 ? "v2-checkout-heading" : "mb-6"}>
        {isProcessing || paymentUncertain || paymentUrl ? (
          <Button type="button" variant="outline" disabled><ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />Tilbage til menuen</Button>
        ) : (
          <Button type="button" variant="outline" asChild>
            <Link href={`${menuPath}?deliveryMethod=${deliveryType || 'pickup'}`}>
              <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" />Tilbage til menuen
            </Link>
          </Button>
        )}
        {isV2 && <h1>Checkout</h1>}
      </div>
      <FormProvider {...form}>
        <form ref={checkoutFormRef} data-storefront-version={isV2 ? '2' : undefined} data-commerce-root data-keyboard-open={keyboardOpen} onSubmit={handleFormSubmit} noValidate>
          <div className="grid grid-cols-1 gap-x-12 lg:grid-cols-2 lg:gap-y-12 pb-44 lg:pb-0">
            {/* Left column */}
            <fieldset className="min-w-0 space-y-10" disabled={isFormLocked}>
              {!isV2 && <section aria-labelledby="payment-method-heading">
                <h2 id="payment-method-heading" className="text-2xl font-bold mb-4">Betalingsmetode</h2>
                <div className="space-y-3">
                  {enabledPaymentMethods.map(method => <label key={method} className="flex cursor-pointer items-start gap-3 rounded-lg border p-4">
                    <input type="radio" name="paymentMethod" value={method} checked={paymentMethod === method} onChange={() => setPaymentMethod(method)} className="mt-1 h-5 w-5" />
                    <span><span className="block font-semibold">{method === 'online' ? 'Online betaling' : 'Betal ved afhentning'}</span>
                      <span className="block text-sm text-muted-foreground">{method === 'online' ? 'Betal med kort online.' : 'Betales ved afhentning med kontant eller kort i restauranten.'}</span>
                    </span>
                  </label>)}
                  {!enabledPaymentMethods.length && <p role="alert" className="text-destructive">Restauranten tilbyder ikke en betalingsmetode til levering. Vælg afhentning eller kontakt restauranten.</p>}
                </div>
              </section>}
              {isV2 && !enabledPaymentMethods.length && <p role="alert" className="text-destructive">Online betaling er ikke tilgængelig hos restauranten lige nu. Kontakt restauranten for at bestille.</p>}
              <section className={isV2 ? "v2-fulfillment" : undefined}>
                <h2 className={isV2 ? "sr-only" : "text-2xl font-bold mb-4"}>Levering og tidspunkt</h2>
                <div className="space-y-4">
                  <div className="flex items-center justify-between rounded-lg border bg-muted p-4">
                    <div className="flex items-center gap-3">
                      {deliveryType === 'delivery' ? (
                        <Truck className="h-6 w-6 text-muted-foreground" />
                      ) : (
                        <Store className="h-6 w-6 text-muted-foreground" />
                      )}
                      <div>
                        <p className="font-semibold capitalize">{deliveryType==='delivery'?'Levering':'Afhentning'}</p>
                        {deliveryType === 'pickup' && location && (
                          <p className="text-sm text-muted-foreground">
                            {location.address}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border bg-muted p-4">
                    <div className="flex items-center gap-3">
                      <Clock className="h-6 w-6 text-muted-foreground" />
                      <div>
                        {isLoadingTimes ? (
                          <Loader2 className="h-5 w-5 animate-spin" />
                        ) : (
                          <><p className="font-semibold">{managedActive ? `Forventet levering ${managedDeliveryTimeLabel}` : localizeTime(displayTime)}</p>
                          {managedActive && !isOrderTimeValid && <p role="alert" className="mt-1 text-sm text-destructive">{selectedTime === 'asap' ? 'Der er ingen ledige leveringstider. Vælg en anden dato.' : 'Det valgte tidspunkt er ikke tilgængeligt for levering. Vælg et nyt tidspunkt.'}</p>}</>
                        )}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="link"
                      onClick={() => setIsTimeDialogOpen(true)}
                      disabled={isLoadingTimes}
                    >
                      Ændre tidspunkt
                    </Button>
                  </div>
                </div>
              </section>

              <section>
                <h2 className="text-2xl font-bold mb-4">Dine oplysninger</h2>
                <div className="space-y-4">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{isV2 ? "Navn" : "Fulde navn"}</FormLabel>
                        <FormControl>
                          <Input autoComplete="name" enterKeyHint="next" placeholder={isV2 ? "Indtast dit navn" : "John Doe"} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>E-mail</FormLabel>
                        <FormControl>
                          <Input autoComplete="email" inputMode="email" autoCapitalize="none" autoCorrect="off" enterKeyHint="next" type="email" placeholder={isV2 ? "Indtast e-mail" : "john@example.com"} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="phone"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{isV2 ? "Mobilnummer" : "Telefonnummer"}</FormLabel>
                        <FormControl>
                          <Input autoComplete="tel" inputMode="tel" enterKeyHint="next" type="tel" placeholder={isV2 ? "Indtast mobilnummer" : "+123456789"} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  {deliveryType === 'delivery' && (
                    <>
                      <FormField
                        control={form.control}
                        name="street"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Adresse</FormLabel>
                            <FormControl>
                              <Input autoComplete="address-line1" enterKeyHint="next" placeholder="Vejnavn og husnummer" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      {managedActive && (
                        <FormField
                          control={form.control}
                          name="deliveryUnit"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Etage/dør (valgfrit)</FormLabel>
                              <FormControl>
                                <Input autoComplete="address-line2" enterKeyHint="next" maxLength={DELIVERY_UNIT_MAX} placeholder="Fx 2. th." {...field} onBlur={() => { field.onBlur(); void form.trigger("deliveryUnit"); }} onChange={(event) => { field.onChange(event); if (form.getFieldState("deliveryUnit").error) void form.trigger("deliveryUnit"); }} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      )}
                      <div className="grid grid-cols-2 gap-4">
                        <FormField
                          control={form.control}
                          name="zipCode"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>Postnummer</FormLabel>
                              <FormControl>
                                <Input autoComplete="postal-code" inputMode="numeric" enterKeyHint="next" placeholder="Postnummer" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="city"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>By</FormLabel>
                              <FormControl>
                                <Input autoComplete="address-level2" enterKeyHint="done" placeholder="By" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </>
                  )}
                  {managedActive&&<FormField control={form.control} name="deliveryInstructions" render={({field})=><FormItem><FormLabel>Leveringsinstruktioner (valgfrit)</FormLabel><FormControl><Textarea maxLength={400} placeholder="Fx dørtelefon eller hvor kuréren skal ringe på" {...field}/></FormControl><FormDescription>Højst 400 tegn. Del kun oplysninger, som kuréren behøver for at levere ordren.</FormDescription><FormMessage/></FormItem>}/>}
                  {managedActive&&addressReady&&!contactReady&&<p role="status" className="text-sm text-muted-foreground">Udfyld navn, e-mail og mobilnummer for at bekræfte leveringen.</p>}
                  {previewDisplay&&!managedQuote&&!managedFailed&&<p role="status">Leveringsprisen er beregnet. Vi bekræfter nu leveringen, før du kan betale.</p>}
                  {managedQuote&&previewFee!==null&&managedQuote.customerFeeMinor!==previewFee&&<p role="status">Leveringsprisen er ændret efter bekræftelse af levering. Kontrollér det samlede beløb før betaling.</p>}
                  <ManagedDeliveryQuote previewRoutingSource={preview?.routingSource} priceShown={!!displayManagedPrice} showDeliveryTime={false} showPrices={!isV2} enabled={managedActive} state={managed.state} checkoutFingerprint={managedQuote?.checkoutFingerprint||''} previousFeeMinor={managed.previousFeeMinor} onRequest={requestDeliveryPrice} locked={isFormLocked}/>
                  {isV2 && <p className="v2-guest-note">Du kan bestille uden at oprette en konto.</p>}
                  <Separator className="!mt-6" />
                  {signupConfig.mode === 'newsletter' && <FormField
                    control={form.control}
                    name="subscribeToNewsletter"
                    render={({ field }) => (
                      <FormItem data-newsletter-offer={newsletterBenefitAvailable && newsletterOffer?.applicationType === 'newsletter_signup'} className="commerce-newsletter flex flex-row items-start gap-3 space-y-0 rounded-xl border p-5">
                        <FormControl>
                          <Checkbox
                            checked={!!field.value}
                            onCheckedChange={checked=>{field.onChange(checked);trackEvent('newsletter_opt_in_selected',{value:checked===true?1:0});}}
                          />
                        </FormControl>
                        <div className="commerce-consent-copy space-y-1 leading-none">
                          <FormLabel className="text-base font-semibold leading-relaxed">{newsletterBenefitAvailable && newsletterOffer?.applicationType === 'newsletter_signup' ? `Få ${newsletterOfferLabel} ved tilmelding` : 'Få nyheder og tilbud'}</FormLabel>
                          <FormDescription>
                            {newsletterConsentText(brand?.name || 'restauranten')}
                            {newsletterSyncAvailable === false && <span role="status" className="block mt-2 text-amber-800">Nyhedsbrevstjenesten afventer opsætning. Samtykket gemmes først, når du fortsætter med bestillingen. Tilmelding hos udbyderen afventer opsætning.</span>}
                            {newsletterOffer?.applicationType === 'newsletter_signup' && <span className="block mt-2">
                              {newsletterStacking
                                ? `Nyhedsbrevsrabatten giver ${newsletterOfferLabel} på alle varer efter varerabatter, inklusive tilvalg og menuer. Pose, levering og gebyrer er ikke med.`
                                : `Nyhedsbrevsrabatten giver ${newsletterOfferLabel} på varer uden anden rabat. Gælder ikke menuer eller gebyrer.`}
                              {!!newsletterOffer.minOrderValue && ` Kræver mindst ${formatPrice(newsletterOffer.minOrderValue)} i ${newsletterBaseLabel}.`}
                            </span>}
                            <span role="status" aria-live="polite" className="block mt-2">
                              {newsletterSavingApplied && newsletterOffer?.applicationType === 'newsletter_signup'
                                ? <span className="font-semibold text-green-700">Nyhedsbrevsrabat: {formatPrice(voucherDiscount!.amount)} trukket fra denne ordre.</span>
                                : newsletterBenefitAvailable && newsletterOffer?.applicationType === 'newsletter_signup'
                                  ? `Vælg tilmelding for at få ${formatPrice(newsletterPreview!.amount)} i nyhedsbrevsrabat på denne ordre.`
                                  : newsletterOffer?.applicationType === 'newsletter_signup' && (newsletterMinimumNotMet
                                    ? `Du mangler ${formatPrice(sumMoney([newsletterOffer.minOrderValue || 0, -newsletterBase]))} i ${newsletterBaseLabel} for at bruge nyhedsbrevsrabatten.`
                                    : 'Dine nuværende rabatter eller menupriser bevares. Tilmelding giver ingen ekstra rabat på denne ordre.')}
                            </span>
                          </FormDescription>
                        </div>
                      </FormItem>
                    )}
                  />}
                  {discountCardEnabled && !discountCardOffer && cardNeedsCanonicalHost && <p className="text-sm">
                    Rabatkort bruges på brandets egen bestillingsside. Din kurv bliver på denne side og overføres ikke. Start en ny bestilling på brandets side for at bruge kortet.{' '}
                    <a className="underline" href={canonicalCardOrderUrl} target="_blank" rel="noopener noreferrer">Åbn brandets bestillingsside</a>
                  </p>}
                  {club.signedIn
                    ? <p className="text-sm" data-club-signed-in>Logget ind som <strong>{club.name || club.email}</strong> · <Link className="underline" href={storefrontPath('club')}>Min Club</Link></p>
                    : discountCardEnabled && !discountCardOffer && !cardNeedsCanonicalHost && <p className="text-sm">
                      Er du medlem af {signupConfig.clubProgram?.name || `${brand?.name ?? ''} Club`.trim()}? <Link className="underline" href={cardLoginPath}>Log ind i Club</Link>
                    </p>}
                  {discountCardOffer && <div role="status" className="rounded-xl border p-4" data-discount-card-offer>
                    <p className="font-semibold">{discountCardOffer.name} · {discountCardOffer.percentage}% rabat</p>
                    <p>{discountCardApplied ? 'Dit personlige rabatkort er anvendt på varer uden andet tilbud.' : 'Du får den bedste tilgængelige rabat. Rabatkortet lægges ikke oven i andre tilbud.'}</p>
                  </div>}
                  {clubSignupShown && signupConfig.clubProgram && <div className="commerce-newsletter flex flex-col gap-4 rounded-xl border p-5" data-club-signup-offer={newsletterBenefitAvailable && newsletterOffer?.applicationType === 'club_signup'}>
                    <h3 className="text-base font-semibold">Bliv medlem af {signupConfig.clubProgram.name}{newsletterBenefitAvailable && newsletterOffer?.applicationType === 'club_signup' ? ` og få ${newsletterOfferLabel}` : ''}</h3>
                    {!!signupConfig.clubProgram.welcomeStamps && <p>Du får {signupConfig.clubProgram.welcomeStamps} {signupConfig.clubProgram.welcomeStamps === 1 ? 'velkomststempel' : 'velkomststempler'} ved tilmelding.</p>}
                    <FormField control={form.control} name="subscribeToNewsletter" render={({field}) => <FormItem className="flex items-start gap-3 space-y-0">
                      <FormControl><Checkbox checked={!!field.value} onCheckedChange={field.onChange} /></FormControl>
                      <div className="commerce-consent-copy"><FormLabel className="font-normal leading-relaxed whitespace-pre-line">{signupConfig.clubProgram!.consentText}</FormLabel><FormDescription className="whitespace-pre-line">{signupConfig.clubProgram!.consentHelp}</FormDescription><FormMessage /></div>
                    </FormItem>} />
                    <FormField control={form.control} name="clubTermsAccepted" render={({field}) => <FormItem className="flex items-start gap-3 space-y-0">
                      <FormControl><Checkbox checked={!!field.value} onCheckedChange={field.onChange} /></FormControl>
                      <div className="commerce-consent-copy"><FormLabel className="font-normal leading-relaxed">{signupConfig.clubProgram!.termsAccept}</FormLabel> <a className="underline" href={signupConfig.clubProgram!.termsUrl} target="_blank" rel="noopener noreferrer">Læs Club-vilkårene</a><FormMessage /></div>
                    </FormItem>} />
                    <p role="status" aria-live="polite" className="text-sm leading-relaxed">{newsletterOffer?.applicationType === 'club_signup' && (newsletterSavingApplied
                      ? `Club-rabat: ${formatPrice(voucherDiscount!.amount)} trukket fra denne ordre.`
                      : newsletterBenefitAvailable ? `Vælg begge felter for at få ${formatPrice(newsletterPreview!.amount)} i Club-rabat på denne ordre.`
                      : 'Dine nuværende rabatter eller menupriser bevares. Club-tilmelding giver ingen ekstra rabat på denne ordre.')}</p>
                  </div>}
                  {personalClubOffer && <FormField control={form.control} name="useClubDiscount" render={({field}) => <FormItem className="commerce-newsletter flex items-start gap-3 space-y-0 rounded-xl border p-5" data-club-personal-offer={newsletterBenefitAvailable}>
                    <FormControl><Checkbox checked={!!field.value} onCheckedChange={field.onChange} /></FormControl>
                    <div className="commerce-consent-copy"><FormLabel>Brug din personlige Club-rabat</FormLabel><FormDescription>{newsletterSavingApplied ? `Club-rabat: ${formatPrice(voucherDiscount!.amount)} trukket fra denne ordre.` : newsletterBenefitAvailable ? `Du har ${formatPrice(newsletterPreview!.amount)} i Club-rabat til denne ordre. Du skal ikke tilmelde dig igen.` : 'Din personlige rabat giver ingen ekstra besparelse på den aktuelle kurv.'}</FormDescription></div>
                  </FormItem>} />}
                </div>
              </section>

              <details open={appliedDiscount && !isSignupDiscount(appliedDiscount) ? true : undefined} className="rounded-lg border p-4">
                <summary className="cursor-pointer font-semibold min-h-11 flex items-center">Har du en rabatkode?</summary>
                {appliedDiscount && !isSignupDiscount(appliedDiscount) ? (
                  <div className="flex justify-between items-center text-green-600">
                    <div className="flex items-center gap-2">
                      <Tag className="h-4 w-4" />
                      <span>
                        Rabatkode:{" "}
                        <span className="font-mono">{appliedDiscount.code}</span>
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-destructive"
                      aria-label="Fjern rabatkode"
                      onClick={handleRemoveDiscount}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <Input
                      placeholder="Indtast rabatkode"
                      className="h-9"
                      value={discountCode}
                      onChange={e => setDiscountCode(e.target.value)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleApplyDiscount}
                      disabled={isProcessing || isValidatingDiscount || !discountCode.trim()}
                    >
                      {isValidatingDiscount ? <><Loader2 className="animate-spin mr-2" />Kontrollerer rabatkode…</> : 'Anvend'}
                    </Button>
                  </div>
                )}
              </details>

              <div className="lg:hidden">
                <Accordion
                  type="single"
                  collapsible
                  defaultValue={'item-1'}
                  className="w-full"
                >
                  <AccordionItem value="item-1">
                    <AccordionTrigger>
                      <div className="flex items-center gap-2">
                        <ShoppingCart className="h-5 w-5" />
                        <h2 className="text-lg font-bold">
                          Ordreoversigt ({itemCountLabel(itemCount)})
                        </h2>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent>
                      <OrderSummaryContent discountCardOffer={discountCardOffer} managedDelivery={managedActive} managedQuote={displayManagedPrice} managedFailed={managedFailed} />
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>
              </div>
            </fieldset>

            {/* Right column (desktop) */}
            <div className="hidden lg:block">
              {/* Terms and the pay button stay in view; only the order lines scroll (see desktopSummaryRef). */}
              <div ref={desktopSummaryRef} data-checkout-summary-column className="flex flex-col sticky top-6 max-h-[calc(100vh-3rem)]">
                <Card className="flex min-h-0 flex-col">
                  <CardHeader>
                    <CardTitle>Ordreoversigt</CardTitle>
                    <CardDescription>Kontrollér varerne i din kurv.</CardDescription>
                  </CardHeader>
                  <CardContent className="min-h-0 flex-1 overflow-y-auto pr-4">
                    <fieldset className="min-w-0" disabled={isFormLocked}>
                      <OrderSummaryContent discountCardOffer={discountCardOffer} managedDelivery={managedActive} managedQuote={displayManagedPrice} managedFailed={managedFailed} />
                    </fieldset>
                  </CardContent>
                </Card>
                <div className="shrink-0 p-4 bg-background border border-t-0 rounded-b-lg">
                  {acceptTermsAndCompleteOrder()}
                </div>
              </div>
            </div>
          </div>

          <div ref={checkoutBarRef} className="commerce-checkout-bar fixed bottom-0 left-0 right-0 bg-background border-t p-0 z-50 lg:hidden">
            {acceptTermsAndCompleteOrder(true)}
          </div>
        </form>
      </FormProvider>

      {location && (
        <TimeSlotDialog
          isOpen={isTimeDialogOpen}
          setIsOpen={setIsTimeDialogOpen}
          locationId={location.id}
          asapInstant={deliverySchedule ? managedAsap?.at ?? null : undefined}
        />
      )}

      <AlertDialog open={isDiscountErrorOpen} onOpenChange={setIsDiscountErrorOpen}>
        <AlertDialogContent data-storefront-version={isV2 ? '2' : undefined}>
          <AlertDialogHeader>
            <AlertDialogTitle>Rabatkoden kunne ikke bruges</AlertDialogTitle>
            <AlertDialogDescription>{discountErrorMessage}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setIsDiscountErrorOpen(false)}>
              OK
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>


    </>
  );
}

export function CheckoutClient({ brand, location, managedDeliveryEnabled=false }: CheckoutClientProps) {
  const { setCartContext, cartReady } = useCart();
  const form = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      street: '',
      zipCode: '',
      city: '',
      deliveryInstructions: '',
      deliveryUnit: '',
      subscribeToNewsletter: false,
      clubTermsAccepted: false,
      useClubDiscount: false,
      acceptTerms: false
    }
  });
  // Keep form state across cart re-pricing (e.g. delivery -> pickup), in memory only.
  React.useEffect(() => { form.reset(); }, [brand.id,location.id,form]);
  React.useEffect(() => { setCartContext(brand, location); }, [brand, location, setCartContext]);
  // Hosted Checkout needs only the server-created URL, not Stripe.js or Elements. Open the connection
  // to the payment page while the customer fills in the form, so it appears sooner after the click.
  React.useEffect(() => { for (const origin of HOSTED_PAYMENT_ORIGINS) (ReactDOM as { preconnect?: (href: string) => void }).preconnect?.(origin); }, []);
  if (!cartReady) {
    return <div className="flex items-center justify-center p-8"><Loader2 className="animate-spin h-8 w-8" /></div>;
  }
  return <CheckoutForm location={location} managedDeliveryEnabled={managedDeliveryEnabled} form={form} />;
}
