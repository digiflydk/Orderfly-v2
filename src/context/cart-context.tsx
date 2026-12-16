
'use client';

import { createContext, useContext, useState, ReactNode, useCallback, useEffect, useRef, useMemo } from 'react';
import type { Product, CartItemTopping, Brand, Location, ComboMenu, ComboSelection, StandardDiscount, CartItem, ProductForMenu } from '@/types';
import type { CheckoutDiscount } from '@/lib/discount-record';
import { restoreCartAction } from '@/app/cart-actions';
import { CART_STORAGE_KEY, cartChoices, cartSnapshotSchema, readCartSnapshot, requestedDelivery, type CartSnapshot, restorableSelectedTime } from '@/lib/cart-snapshot';
import Cookies from 'js-cookie';
import { putCartItem } from '@/lib/cart-edit';
import { useSearchParams } from 'next/navigation';
import { syncDeliveryUrl } from '@/lib/delivery-url';
import { money, sumMoney, lineMoney } from '@/lib/money';
import { basketTotals } from '@/lib/basket-totals';
import { cartPriceSignature, isLockedItem } from '@/lib/cart-utils';

interface CartContextType {
  cartReady: boolean;
  editingItem: CartItem | null;
  setEditingItem: (item: CartItem | null) => void;
  saveCartForCheckout: (orderId: string) => void;
  completeCheckout: (orderId: string, brandId: string, locationId: string) => void;
  cartItems: CartItem[];
  brand: Brand | null;
  location: Location | null;
  deliveryType: 'delivery' | 'pickup' | null;
  selectedTime: string;
  setSelectedTime: (time: string) => void;
  deliveryFee: number;
  bagFee: number;
  adminFee: number;
  vatAmount: number;
  includeBagFee: boolean;
  toggleBagFee: (include: boolean) => void;
  setDeliveryType: (type: 'delivery' | 'pickup') => void;
  addToCart: (product: ProductForMenu, quantity: number, toppings: CartItemTopping[], basePrice: number, finalPrice: number, expected?: CartItem, upsellId?: string) => boolean;
  addComboToCart: (combo: ComboMenu, quantity: number, selections: ComboSelection[], price: number, expected?: CartItem, modifiers?: CartItemTopping[]) => boolean;
  removeFromCart: (cartItemId: string) => void;
  updateQuantity: (cartItemId: string, newQuantity: number) => void;
  clearCart: () => void;
  setCartContext: (brand: Brand, location: Location, seed?: {deliveryType: 'pickup' | 'delivery'; discounts: StandardDiscount[]}) => void;
  recalculateAndValidateDiscount: () => void;
  cartTotal: number;
  checkoutTotal: number;
  itemCount: number;
  subtotal: number;
  appliedDiscount: CheckoutDiscount | null;
  standardDiscounts: StandardDiscount[];
  itemDiscount: number;
  cartDiscount: { name: string, amount: number } | null;
  voucherDiscount: { name: string, amount: number } | null;
  freeDeliveryDiscountApplied: boolean;
  applyDiscount: (discount: CheckoutDiscount) => void;
  removeDiscount: () => void;
  finalDiscount: { name: string; amount: number } | null; // For payment submission
}

const CartContext = createContext<CartContextType | undefined>(undefined);
const CART_RESTORE_TIMEOUT_MS = 15000;


export function CartProvider({ children }: { children: ReactNode }) {
  const searchParams = useSearchParams();
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [editingItem, setEditingItem] = useState<CartItem | null>(null);
  const [brand, setBrand] = useState<Brand | null>(null);
  const [location, setLocation] = useState<Location | null>(null);
  const [deliveryType, setDeliveryTypeState] = useState<'delivery' | 'pickup' | null>(null);
  const [selectedTime, setSelectedTime] = useState('asap');
  const [appliedDiscount, setAppliedDiscount] = useState<CheckoutDiscount | null>(null);
  const [standardDiscounts, setStandardDiscounts] = useState<StandardDiscount[]>([]);
  const [isInitialized, setIsInitialized] = useState(false);
  const [includeBagFee, setIncludeBagFee] = useState(true);
  const snapshotRef = useRef<CartSnapshot | null>(null);
  const checkoutOrderId = useRef<string>();
  const scopeRef = useRef('');
  const seedRef = useRef<{key: string; discounts: StandardDiscount[]} | null>(null);
  const readyRef = useRef(false);
  const generation = useRef(0);
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState(false);
  const [cartNotice, setCartNotice] = useState('');
  const [retry, setRetry] = useState(0);
  const contextKey = brand && location && deliveryType ? `${brand.id}/${location.id}/${deliveryType}` : '';
  const cartReady = !!contextKey && readyKey === contextKey;
  const current = useRef({ cartItems, brand, location, deliveryType, includeBagFee, selectedTime });
  current.current = { cartItems, brand, location, deliveryType, includeBagFee, selectedTime };

  const persist = useCallback(() => {
    if (!readyRef.current) return;
    const state = current.current;
    if (!state.brand || !state.location || !state.deliveryType) return;
    const snapshot: CartSnapshot = {
      version: 1, brandId: state.brand.id, locationId: state.location.id,
      deliveryType: state.deliveryType, includeBagFee: state.includeBagFee,
      choices: cartChoices(state.cartItems), savedAt: Date.now(),
      ...(checkoutOrderId.current ? { checkoutOrderId: checkoutOrderId.current } : {}),
      ...(state.selectedTime !== 'asap' && cartSnapshotSchema.shape.selectedTime.safeParse(state.selectedTime).success ? { selectedTime: state.selectedTime } : {}),
    };
    snapshotRef.current = snapshot;
    try {
      if (snapshot.choices.length) localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(snapshot));
      else localStorage.removeItem(CART_STORAGE_KEY);
    } catch {
      setCartNotice('Browseren kan ikke gemme kurven. Den kan derfor gå tabt, hvis du forlader siden.');
    }
  }, []);

  useEffect(() => {
    const deliveryMethodFromUrl = requestedDelivery(window.location.search);

    let savedDeliveryMethod: 'delivery' | 'pickup' | null = null;
    try {
      snapshotRef.current = readCartSnapshot(localStorage);
      const savedValue = localStorage.getItem('deliveryMethod');
      if (savedValue === 'delivery' || savedValue === 'pickup') {
        savedDeliveryMethod = savedValue;
      }
    } catch {
      // Browser storage can be unavailable. The URL remains authoritative.
    }

    const initialDeliveryMethod = deliveryMethodFromUrl ?? snapshotRef.current?.deliveryType ?? savedDeliveryMethod ?? 'pickup';
    if (initialDeliveryMethod) {
      setDeliveryTypeState(initialDeliveryMethod);
    }

    if (deliveryMethodFromUrl) {
      try {
        localStorage.setItem('deliveryMethod', deliveryMethodFromUrl);
      } catch {
        // State still keeps the URL selection for this session.
      }
    }
    setIsInitialized(true);
  }, []);

  useEffect(() => {
    const onNavigation = () => { const requested = requestedDelivery(window.location.search); if (requested) setDeliveryType(requested); };
    window.addEventListener('popstate', onNavigation);
    return () => window.removeEventListener('popstate', onNavigation);
  });

  const requestedMode = requestedDelivery(`?${searchParams.toString()}`);
  useEffect(() => {
    if (isInitialized && requestedMode) setDeliveryType(requestedMode);
  }, [requestedMode, isInitialized]);

  const toggleBagFee = (include: boolean) => {
    if (current.current.includeBagFee === include) return;
    checkoutOrderId.current = undefined;
    persist(); // Invalidate the old payment in shared storage before the state update.
    setIncludeBagFee(include);
  };

  const setDeliveryType = (type: 'delivery' | 'pickup') => {
    syncDeliveryUrl(type);
    if (current.current.deliveryType === type) return;
    setEditingItem(null);
    checkoutOrderId.current = undefined;
    persist();
    generation.current++;
    readyRef.current = false;
    setReadyKey(null);
    try {
      localStorage.setItem('deliveryMethod', type);
    } catch {
      // Keep the in-memory selection when browser storage is unavailable.
    }
    setDeliveryTypeState(type);
    setAppliedDiscount(null);
    setSelectedTime('asap');
  };
  
  const setCartContext = useCallback((newBrand: Brand, newLocation: Location, seed?: {deliveryType: 'pickup' | 'delivery'; discounts: StandardDiscount[]}) => {
    const key = `${newBrand.id}/${newLocation.id}`;
    if (scopeRef.current === key) return;
    scopeRef.current = key;
    setEditingItem(null);
    seedRef.current = seed ? {key: `${key}/${seed.deliveryType}`, discounts: seed.discounts} : null;
    generation.current++;
    readyRef.current = false;
    setReadyKey(null);
    setAppliedDiscount(null);
    setCartItems([]);
    setStandardDiscounts([]);
    setIncludeBagFee(true);
    setSelectedTime('asap');
    setBrand(newBrand);
    setLocation(newLocation);
    try { Cookies.set('of_location', newLocation.slug, { expires: 1/48, path: '/', sameSite: 'Lax' }); } catch { /* Context remains in memory. */ }
  }, []);

  const recalculateAndValidateDiscount = useCallback(() => {
    // Totals are derived synchronously below.
    // The function is kept for API compatibility but can be removed later if unused.
  }, []);


  useEffect(() => {
    if (!isInitialized || !brand || !location || !deliveryType) return;
    const request = ++generation.current;
    readyRef.current = false;
    setReadyKey(null);
    setRestoreError(false);
    const saved = snapshotRef.current;
    const matching = saved?.brandId === brand.id && saved.locationId === location.id ? saved : null;
    const seed = seedRef.current;
    const restoration = !matching?.choices.length && seed?.key === contextKey
      ? Promise.resolve({items: [], removed: 0, discounts: seed.discounts})
      : Promise.resolve().then(() => restoreCartAction({ brandId: brand.id, locationId: location.id, deliveryType, choices: matching?.choices || [] }));
    // Server Actions cannot be aborted by this client. Bound the wait and
    // invalidate the generation so a late reply cannot overwrite a retry/cart.
    const deadline = window.setTimeout(() => {
      if (generation.current !== request) return;
      generation.current++;
      setRestoreError(true);
    }, CART_RESTORE_TIMEOUT_MS);
    restoration
      .then(result => {
        if (generation.current !== request) return;
        if (!result || !Array.isArray(result.items) || !Array.isArray(result.discounts)
          || !Number.isSafeInteger(result.removed) || result.removed < 0
          || result.items.some(item => !item || item.brandId !== brand.id)) throw new Error('Invalid cart response');
        window.clearTimeout(deadline);
        seedRef.current = null;
        setCartItems(result.items);
        setStandardDiscounts(result.discounts);
        setIncludeBagFee(matching?.includeBagFee ?? true);
        const savedTime = restorableSelectedTime(matching, deliveryType);
        if (savedTime) setSelectedTime(savedTime);
        checkoutOrderId.current = matching?.checkoutOrderId;
        setCartNotice(result.removed ? 'Nogle varer eller tilvalg er ikke længere tilgængelige og er fjernet. Kontrollér kurven før betaling.' : '');
        readyRef.current = true;
        setReadyKey(contextKey);
      }).catch(() => {
        window.clearTimeout(deadline);
        if (generation.current === request) setRestoreError(true);
      });
    return () => { window.clearTimeout(deadline); generation.current++; };
  }, [brand?.id, location?.id, deliveryType, isInitialized, retry]);

  useEffect(() => {
    if (cartReady) persist();
  }, [cartItems, includeBagFee, selectedTime, cartReady, persist]);

  // An upsell price covers at most the units that trigger it (PO decision 2026-12-16): with an offer in
  // the basket, every quantity change is repriced at once, so extra units show at the normal price.
  const offerKey = cartItems.some(item => item.upsellId) ? JSON.stringify(cartItems.map(item => [item.cartItemId, item.quantity])) : '';
  // Reprice an open basket on focus and periodically without resetting checkout fields.
  // Discard replies if the user edits/switches restaurant while the read is in flight.
  useEffect(() => {
    if (!cartReady) return;
    let disposed = false, busy = false;
    const refresh = async () => {
      const state = current.current;
      if (busy || document.visibilityState === 'hidden' || checkoutOrderId.current || !readyRef.current || !state.brand || !state.location || !state.deliveryType) return;
      const choices = cartChoices(state.cartItems), fingerprint = JSON.stringify(choices);
      const request = generation.current;
      busy = true;
      try {
        const result = await restoreCartAction({ brandId: state.brand.id, locationId: state.location.id, deliveryType: state.deliveryType, choices });
        if (disposed || generation.current !== request || checkoutOrderId.current || fingerprint !== JSON.stringify(cartChoices(current.current.cartItems))) return;
        // Server and client build the same line with different property order, so
        // compare what is paid for; otherwise every refresh would report a change.
        if (cartPriceSignature(result.items) !== cartPriceSignature(current.current.cartItems)) {
          current.current = { ...current.current, cartItems: result.items };
          setCartItems(result.items);
          setCartNotice('Priser eller tilbud er opdateret. Kontrollér kurven før betaling.');
        }
        setStandardDiscounts(result.discounts);
      } catch {
        // Checkout independently fails closed on stale prices before any write.
        if (!disposed) setCartNotice('Priserne kunne ikke opdateres. De kontrolleres igen før betaling.');
      } finally { busy = false; }
    };
    if (offerKey) void refresh();
    window.addEventListener('focus', refresh);
    const interval = window.setInterval(refresh, 30000);
    return () => { disposed = true; window.removeEventListener('focus', refresh); window.clearInterval(interval); };
  }, [cartReady, contextKey, offerKey]);

  const saveCartForCheckout = useCallback((orderId: string) => {
    checkoutOrderId.current = orderId;
    persist(); // Flush before leaving the application for Stripe.
  }, [persist]);

  const completeCheckout = useCallback((orderId: string, brandId: string, locationId: string) => {
    let saved = snapshotRef.current;
    try { saved = readCartSnapshot(localStorage); } catch { /* In-memory fallback. */ }
    if (saved?.checkoutOrderId !== orderId || saved.brandId !== brandId || saved.locationId !== locationId) return;
    generation.current++;
    snapshotRef.current = null;
    checkoutOrderId.current = undefined;
    try { localStorage.removeItem(CART_STORAGE_KEY); } catch { /* Browser storage is unavailable. */ }
    setCartItems([]);
    setAppliedDiscount(null);
    setIncludeBagFee(true);
    // A verified receipt can clear its saved basket before hydration finishes.
    // The superseded read must not keep that context permanently unready.
    if (!readyRef.current) setRetry(value => value + 1);
  }, []);

  const { subtotal, itemCount, itemDiscount, automaticCartDiscount, voucherDiscount, deliveryFee, freeDeliveryDiscountApplied, bagFee, adminFee, cartTotal, checkoutTotal, vatAmount, finalDiscount } = useMemo(() => {
    return basketTotals({cartItems, appliedDiscount, standardDiscounts, deliveryType, location, brand, includeBagFee});

  }, [cartItems, appliedDiscount, standardDiscounts, deliveryType, location, isInitialized, brand, includeBagFee]);


  const commitItem = useCallback((next: CartItem, expected?: CartItem) => {
    const state = current.current;
    if (!readyRef.current || !state.brand || next.brandId !== state.brand.id ||
        !Number.isSafeInteger(next.quantity) || next.quantity < 1 || next.quantity > 100) return false;
    const items = putCartItem(state.cartItems, next, expected);
    if (!items) return false;
    checkoutOrderId.current = undefined;
    current.current = { ...state, cartItems: items };
    persist(); // Invalidate old payment proof in shared storage before exposing the edit.
    setCartItems(items);
    return true;
  }, [persist]);

  const addToCart = useCallback((product: ProductForMenu, quantity: number, toppings: CartItemTopping[], basePrice: number, finalPrice: number, expected?: CartItem, upsellId?: string) => {
    const sorted = [...toppings].map(t => ({...t, price: money(t.price)})).sort((a,b) => (a.id || a.name).localeCompare(b.id || b.name));
    return commitItem({
      id: product.id, cartItemId: crypto.randomUUID(), itemType: 'product',
      ...((upsellId || expected?.upsellId) ? {upsellId:upsellId || expected?.upsellId} : {}),
      productName: product.productName, description: product.description, imageUrl: product.imageUrl,
      basePrice: money(basePrice), price: money(finalPrice), quantity, toppings: sorted,
      itemTotal: sumMoney([finalPrice, ...sorted.map(t => t.price)]), categoryId: product.categoryId,
      tags: [...(product.isPopular ? ['Popular'] : []), ...(product.isFeatured ? ['Recommended'] : []), ...(product.isNew ? ['Campaign'] : [])],
      brandId: product.brandId,
    }, expected);
  }, [commitItem]);

  const addComboToCart = useCallback((combo: ComboMenu, quantity: number, selections: ComboSelection[], price: number, expected?: CartItem, modifiers: CartItemTopping[] = []) => {
    return commitItem({
      id: combo.id, cartItemId: crypto.randomUUID(), itemType: 'combo', productName: combo.comboName,
      description: combo.description, imageUrl: combo.imageUrl || undefined, basePrice: money(price),
      price: money(price), quantity, itemTotal: sumMoney([price, ...modifiers.map(t => t.price)]), toppings: modifiers, brandId: combo.brandId,
      comboSelections: selections,
    }, expected);
  }, [commitItem]);

  const removeFromCart = useCallback((cartItemId: string) => {
    if (!readyRef.current) return;
    checkoutOrderId.current = undefined;
    const items = current.current.cartItems.filter(item=>item.cartItemId!==cartItemId);
    current.current = {...current.current,cartItems:items}; persist(); setCartItems(items);
  }, [persist]);

  const updateQuantity = useCallback((cartItemId: string, newQuantity: number) => {
    if (!readyRef.current || !Number.isSafeInteger(newQuantity) || newQuantity>100) return;
    if (newQuantity<=0) {removeFromCart(cartItemId);return;}
    const expected = current.current.cartItems.find(item=>item.cartItemId===cartItemId);
    if(expected) commitItem({...expected,quantity:newQuantity},expected);
  }, [removeFromCart,commitItem]);

  const clearCart = useCallback(() => {
    if (!readyRef.current) return;
    generation.current++;
    snapshotRef.current = null;
    checkoutOrderId.current = undefined;
    try { localStorage.removeItem(CART_STORAGE_KEY); } catch { /* In-memory cart still clears. */ }
    setCartItems([]);
    setAppliedDiscount(null);
    setIncludeBagFee(true);
  }, []);

  const applyDiscount = useCallback((discount: CheckoutDiscount) => {
    setAppliedDiscount(discount);
  }, []);

  // A different slot is a different order: drop any earlier hosted-checkout
  // reference first, as item, bag and order-type changes already do.
  const chooseSelectedTime = useCallback((time: string) => {
    if (current.current.selectedTime === time) return;
    checkoutOrderId.current = undefined;
    setSelectedTime(time);
  }, []);

  const removeDiscount = useCallback(() => {
    setAppliedDiscount(null);
  }, []);

  const value = {
    cartReady,
    editingItem, setEditingItem,
    saveCartForCheckout,
    completeCheckout,
    cartItems,
    brand,
    location,
    deliveryType,
    selectedTime,
    setSelectedTime: chooseSelectedTime,
    deliveryFee,
    bagFee,
    adminFee,
    vatAmount,
    includeBagFee,
    toggleBagFee,
    setDeliveryType,
    setCartContext,
    recalculateAndValidateDiscount,
    addToCart,
    addComboToCart,
    removeFromCart,
    updateQuantity,
    clearCart,
    subtotal,
    cartTotal,
    checkoutTotal,
    itemCount,
    appliedDiscount,
    standardDiscounts,
    itemDiscount,
    cartDiscount: automaticCartDiscount,
    voucherDiscount,
    freeDeliveryDiscountApplied,
    applyDiscount,
    removeDiscount,
    finalDiscount,
  };

  return <CartContext.Provider value={value}>
    {children}
    {contextKey && !cartReady && <div className="fixed left-4 right-4 top-20 z-40 mx-auto max-w-lg rounded border bg-background p-4 shadow-lg" role={restoreError ? 'alert' : 'status'} aria-live="polite">
      {restoreError ? <div className="text-center">
        <p>Kurven kunne ikke indlæses. Prøv igen for at hente aktuelle priser.</p>
        <button className="mt-4 rounded bg-primary px-4 py-2 text-primary-foreground" onClick={() => setRetry(value => value + 1)}>Prøv igen</button>
      </div> : <div className="flex items-center gap-3"><span aria-hidden="true" className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-muted border-t-primary" /><p>Indlæser kurven og kontrollerer aktuelle priser…</p></div>}
    </div>}
    {cartReady && cartNotice && <div role="status" className="fixed left-4 right-4 top-4 z-[90] rounded border bg-background p-4 shadow-lg">
      {cartNotice}<button className="ml-4 underline" onClick={() => setCartNotice('')}>Luk</button>
    </div>}
  </CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}
