

//
// ========================================
// Orderfly - Data Models & Type Definitions
// ========================================
//
// This file defines the core TypeScript types for all Firestore collections.
//
// ----------------------------------------
// SECTION 4.1: Datamodel & Database Struktur (Firestore)
// ----------------------------------------
//

import { z } from 'zod';
import type * as FirebaseFirestore from 'firebase-admin/firestore';

/**
 * @description Contains master data for each brand/company on the platform.
 * @collection brands
 */
export type Brand = {
  id: string;
  name: string;
  slug: string;
  companyName: string;
  ownerId: string;
  subscriptionPlanId?: string;
  status: 'active' | 'suspended' | 'pending' | 'trialing';
  street: string;
  zipCode: string; // "PO Box" is often used for Zip/Postal code
  city: string;
  country: string; // ISO 3166-1 alpha-2 code
  currency: string; // ISO 4217 currency code
  companyRegNo: string;
  foodCategories: string[]; // Storing as an array of food category IDs
  locationsCount: number;
  logoUrl?: string;
  supportEmail?: string;
  /** Storefront browser-tab icon. Falls back to the generated logo icon. */
  faviconUrl?: string;
  /** Storefront browser-tab title. Falls back to the brand name. */
  browserTitle?: string;
  website?: string;
  termsUrl?: string;
  privacyUrl?: string;
  cookiesUrl?: string;
  offersHeading?: string;
  combosHeading?: string;
  bagFee?: number;
  adminFee?: number;
  adminFeeType?: 'fixed' | 'percentage';
  vatPercentage?: number;
  appearances?: BrandAppearances;
  // Analytics overrides
  ga4MeasurementId?: string;
  gtmContainerId?: string;
  googleAdsConversionId?: string;
  googleAdsPurchaseLabel?: string;
  metaPixelId?: string;
};

/**
 * @description Represents the visual styling for a brand.
 */
export type BrandAppearances = {
  colors: {
    primary: string;
    secondary: string;
    background: string;
    text: string;
    border: string;
    buttonText: string;
  };
  typography: {
    fontFamily: string;
  };
};

/**
 * @description Stores user profiles, synced with Firebase Authentication.
 * @collection users
 */
export type User = {
  id: string; // Corresponds to Firebase Auth UID
  name: string;
  email: string;
  roleIds: string[];
};

/**
 * @description Defines groups of permissions that can be assigned to users.
 * @collection roles
 */
export type Role = {
  id: string;
  name: string;
  description?: string;
  permissions: string[]; // e.g., ['orders:view', 'products:edit']
};

/**
 * @description Customer information provided during checkout.
 */
export interface CustomerInfo {
    deliveryInstructions?: string;
    /** Managed delivery floor/door ("Etage/dør"); becomes the courier dropoff unit. */
    deliveryUnit?: string;
  paymentMethod?: 'online' | 'pay_at_pickup';
    newsletterConsentId?: string;
    newsletterConsentVersion?: string;
    analyticsSessionId?: string;
    analyticsDevice?: 'mobile' | 'desktop';
    analyticsConsent?: boolean;
    analyticsAttribution?: AnalyticsAttribution;
    name: string;
    email: string;
    phone: string;
    street?: string;
    zipCode?: string;
    city?: string;
    subscribeToNewsletter: boolean;
    subscribeToClub?: boolean;
    clubTermsAccepted?: boolean;
    clubConsentVersion?: string;
    clubTermsVersion?: string;
    clubCampaignVersion?: string;
}

export type AnalyticsAttribution = {
  source?: string;
  medium?: string;
  campaign?: string;
  campaignId?: string;
  term?: string;
  content?: string;
  gclid?: string;
  gbraid?: string;
  wbraid?: string;
  fbclid?: string;
  landingPath?: string;
  referrerHost?: string;
};

/**
 * @description End-customer who places orders.
 * @collection customers
 */
export type Customer = {
    id: string;
    brandId: string;
    fullName: string;
    email: string;
    normalizedEmail?: string;
    emailAliases?: string[];
    phone: string;
    normalizedPhone?: string | null;
    phoneAliases?: string[];
    street?: string;
    zipCode?: string;
    city?: string;
    country?: string;
    marketingConsent?: boolean;
    discountUsage?: Record<string, number>;
    pendingNewsletterDiscountId?: string;
    pendingClubDiscountId?: string;
    tags?: string[];
    notes?: string;
    status: 'active' | 'inactive';
    createdAt: Date;
    // Aggregated fields, updated via triggers or batch jobs
    totalOrders: number;
    totalSpend: number;
    lastOrderDate?: Date;
    locationIds: string[];
    loyaltyScore: number;
    loyaltyClassification: string;
    cookie_consent?: {
        marketing: boolean;
        statistics: boolean;
        functional: boolean;
        timestamp: Date;
        consent_version: string;
        linked_anon_id?: string;
        origin_brand?: string;
    };
};


/**
 * @description Defines the different subscription packages available.
 * @collection subscription_plans
 */
export type SubscriptionPlan = {
  id:string;
  name: string;
  priceMonthly: number;
  priceYearly: number;
  serviceFee: number;
  isActive: boolean;
  isMostPopular: boolean;
  featureIds?: string[];
};



/**
 * @description Contains all information about a physical location/restaurant.
 * @collection locations
 */
export type Location = {
  id: string;
  name: string;
  slug: string;
  brandId: string;
  address: string;
  street: string;
  zipCode: string;
  city: string;
  country: string;
  isActive: boolean;
  openingHours: Record<string, { isOpen: boolean; open: string; close: string }>;
  deliveryFee: number;
  minOrder: number;
  deliveryTypes: ('delivery' | 'pickup')[];
  imageUrl?: string;
  smileyUrl?: string;
  allowPreOrder?: boolean;
  prep_time: number;
  delivery_time: number;
  travlhed_factor: 'normal' | 'medium' | 'høj';
  manual_override?: number;
  /** Legacy pickup saving value; used only when pickupLabel is unset. */
  pickupSaveTag?: string;
  pickupLabel?: string;
  /** Public contact details shown in the storefront info popup. */
  contactPhone?: string;
  contactEmail?: string;
  deliveryLabel?: string;
  paymentMethods?: { online: boolean; payAtPickup: boolean };

  // Calculated fields, added in actions
  supportsDelivery?: boolean;
  supportsPickup?: boolean;
};

export interface TimeSlotResponse {
  tidsinterval: number;
  pickup_times: string[];
  delivery_times: string[];
  asap_pickup: string;
  asap_delivery: string;
  nextAvailableDate?: string;
}

/**
 * @description The central collection for all menu items.
 * @collection products
 */
export type Product = {
  /** Component of a combo only; never sold as a standalone product. */
  comboOnly?: boolean;
  /** Restaurant-only: shown on the QR menu card, never sold in the webshop (orderableOnline). */
  dineInOnly?: boolean;
  isTestData?: boolean;
  id: string;
  brandId: string;
  locationIds: string[];
  categoryId: string;
  productName: string;
  description?: string;
  price: number;
  priceDelivery?: number;
  /** QR menu card (dine-in) price; absent = `price`. Never used by ordering or checkout. */
  priceMenuCard?: number;
  /** Approved translations of customer-facing text; absent fields fall back to Danish. */
  translations?: { en?: { productName?: string; description?: string } };
  imageUrl?: string;
  isActive: boolean;
  allergenIds?: string[];
  toppingGroupIds?: string[];
  /** Group ID -> any selected option ID from an unconditional group on this product. */
  toppingGroupConditions?: Record<string, string[]>;
  toppingOverrides?: Record<string, ToppingOverride>;
  isFeatured?: boolean;
  isNew?: boolean;
  isPopular?: boolean;
  sortOrder?: number;
};

/**
 * @description Lightweight product type for menu display to reduce payload size.
 */
export type ProductForMenu = Pick<Product, 
    'id' | 'productName' | 'description' | 'price' | 'priceDelivery' | 'comboOnly' | 'dineInOnly' |
    'imageUrl' | 'isFeatured' | 'isNew' | 'isPopular' | 'allergenIds' | 
    'toppingGroupIds' | 'toppingGroupConditions' | 'toppingOverrides' | 'categoryId' | 'brandId' | 'sortOrder' | 'isActive' | 'locationIds'
>;


/**
 * @description Location-specific product categories.
 * @collection categories
 */
export type Category = {
  id: string;
  brandId: string; // The primary brand this category is associated with
  locationIds: string[];
  categoryName: string;
  description?: string;
  isActive: boolean;
  sortOrder?: number;
  icon?: string;
};

/**
 * @description A global list of allergens that can be assigned to products.
 * @collection allergens
 */
export type Allergen = {
  id: string;
  allergenName: string;
  icon?: string;
  isActive: boolean;
  translations?: { en?: { allergenName?: string } };
};

/**
 * @description A group of toppings that can be added to a product.
 * @collection topping_groups
 */
export type ToppingOverride = {
  price?: number;
  isDefault?: boolean;
  defaultQuantity?: number;
  isAvailable?: boolean;
};

export type ToppingGroup = {
  kind?: 'addition' | 'removal';
  displayName?: string;
  selectionMode?: 'single' | 'multiple';
  sortOrder?: number;
  id: string;
  groupName: string;
  locationIds: string[];
  minSelection: number;
  maxSelection: number;
};

/**
 * @description A single topping option within a group.
 * @collection toppings
 */
export type Topping = {
  /** Defaults to one for existing catalog entries. */
  maxQuantity?: number;
  /** Optional native product used for the current name, price and availability. */
  productId?: string;
  id: string;
  toppingName: string;
  price: number;
  isActive: boolean;
  isDefault?: boolean;
  groupId: string;
  locationIds: string[];
  sortOrder?: number;
};

/**
 * @description A selected topping for a specific item in the cart.
 */
export type CartItemTopping = {
    quantity?: number;
    unitPrice?: number;
    // price below remains the extended amount for one parent product.
    id?: string; // Stable catalog identity; optional for legacy saved baskets.
    name: string;
    price: number;
};

/**
 * @description A summarized version of an order for list views.
 * @collection orders
 */
export type OrderStatus = 'Pending' | 'Received' | 'In Progress' | 'Ready' | 'Completed' | 'Delivered' | 'Canceled' | 'Error';

export type OrderSummary = {
  paymentCollection?: { receivedAt: string; employeeId: string; employeeName: string; method: 'cash' | 'card' };
    id: string;
    createdAt: Date;
    paidAt?: Date;
    refundedAmountOre?: number;
    cancellationComment?: string;
    customerName: string;
    customerContact: string;
    brandId: string;
    brandName: string;
    locationId: string;
    locationName: string;
    deliveryType: 'Pickup' | 'Delivery';
    deliveryTime?: string;
    status: OrderStatus;
    totalAmount: number;
    paymentStatus: 'Paid' | 'Pending' | 'Failed';
    paymentMethod: 'Free' | 'Stripe' | 'Worldline' | 'PayAtPickup' | 'Cash' | 'Other';
    paymentDetails: PaymentDetails;
};

export type PaymentDetails = {
    subtotal: number;
    taxes: number;
    deliveryFee: number;
    bagFee?: number;
    adminFee?: number;
    vatAmount?: number;
    discountTotal: number;
    itemDiscountTotal?: number;
    cartDiscountTotal?: number;
    cartDiscountName?: string;
    upsellAmount?: number;
    tips: number;
    paymentRefId: string;
}

/**
 * @description A detailed view of a single order.
 */
export type OrderDetail = OrderSummary & {
    paymentAgreement?: unknown;
  /** Immutable personal-card calculation; absent on ordinary orders. */
  discountCard?: import('./lib/loyalty/discount-card/checkout').AppliedDiscountCard;
    refundedAmountOre?: number;
  brandLogoUrl?: string | null;
  productItems: MinimalCartItem[];
  customerDetails: {
    id: string;
    address: string;
    /** Checkout phone snapshot; older orders may not contain it. */
    phone?: string;
    deliveryInstructions?: string;
  };
  deliveryTime?: string;
  fulfillmentAt?: Date | string | { toDate(): Date };
  paidAt?: Date;
  analytics?: {
      sessionId?: string;
      deviceType?: 'mobile' | 'desktop';
      attribution?: AnalyticsAttribution;
  };
  invoice?: OrderInvoice;
  psp?: {
      provider: 'stripe' | 'worldline';
      transactionId?: string;
      checkoutSessionId?: string;
      paymentIntentId?: string;
      descriptorPrefix?: string;
      descriptorSuffix?: string;
  }
};

export type OrderInvoiceLine = {
  description: string;
  quantity: number;
  unitAmount: number;
  totalAmount: number;
};

/** Immutable fiscal snapshot created exactly once on verified/recorded payment. */
export type OrderInvoice = {
  number: string;
  issuedAt: string;
  supplyDate: string;
  currency: string;
  seller: {
    legalName: string;
    tradingName: string;
    registrationNumber: string;
    address: string;
    email?: string;
  };
  fulfillmentLocation: {
    name: string;
    address: string;
  };
  customer: {
    name: string;
    email: string;
    address?: string;
  };
  lines: OrderInvoiceLine[];
  subtotal: number;
  itemDiscount: number;
  orderDiscount: number;
  deliveryFee: number;
  bagFee: number;
  adminFee: number;
  taxableAmount: number;
  vatRate: number;
  vatAmount: number;
  totalAmount: number;
  paymentMethod: 'Free' | 'Stripe' | 'Worldline' | 'Cash' | 'CardInRestaurant';
  paymentReference?: string;
};


/**
 * @description Staging collection for raw order data before processing.
 * @collection raw_orders
 */
export type RawOrder = {
  id: string;
  payload: Record<string, any>; // Full, unstructured payload from checkout/webhook
  processingStatus: 'pending' | 'completed' | 'failed';
  error?: string;
  createdAt: Date;
};

/**
 * @description Defines all discount codes and automatic offers.
 * @collection discounts
 */
export type Discount = {
  id: string;
  brandId: string;
  locationIds: string[];
  code: string;
  applicationType?: 'code' | 'newsletter_signup' | 'club_signup';
  description?: string;
  discountType: 'percentage' | 'fixed_amount';
  discountValue: number;
  /** Game prize: one base unit of this catalog product is free. */
  gameProductId?: string;
  minOrderValue?: number;
  isActive: boolean;
  orderTypes: ('pickup' | 'delivery')[];
  activeDays: string[];
  activeTimeSlots: { start: string, end: string }[];
  startDate?: Date;
  endDate?: Date;
  usageLimit: number;
  usedCount: number;
  perCustomerLimit: number;
  assignedToCustomerId?: string;
  firstTimeCustomerOnly: boolean;
  allowStacking: boolean;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * @description Defines an automatic standard discount.
 * @collection standard_discounts
 */
export type StandardDiscount = {
  id: string;
  brandId: string;
  locationIds: string[];
  discountName: string;
  discountType: 'product' | 'category' | 'cart' | 'free_delivery';
  referenceIds: string[]; // Product or Category IDs
discountMethod: 'percentage' | 'fixed_amount' | 'buy_x_pay_y' | 'bundle_price' | 'quantity_tiers';
  buyQuantity?: number;
  payQuantity?: number;
  bundlePrice?: number;
  quantityTiers?: { minQuantity: number; method: 'percentage' | 'fixed_amount'; value: number }[];
  discountValue?: number;
  minOrderValue?: number;
  isActive: boolean;
  startDate?: Date;
  endDate?: Date;
  orderTypes: ('pickup' | 'delivery')[];
  activeDays: string[];
  activeTimeSlots: { start: string, end: string }[];
  timeSlotValidationType: 'orderTime' | 'pickupTime';
  allowStacking: boolean;
  // New marketing fields for frontend display
  discountHeading?: string;
  discountDescription?: string;
  discountImageUrl?: string | null;
  assignToOfferCategory?: boolean;
  createdAt: Date;
  updatedAt: Date;
};


/**
 * @description Defines a group of products within a combo menu.
 */
export type ProductGroup = {
  /** DKK supplement per selected product, shared across fulfillment modes. */
  productPriceAdjustments?: Record<string, number>;
  id: string;
  groupName: string;
  productIds: string[];
  minSelection: number;
  maxSelection: number;
};

/**
 * @description Defines the selected products for a combo item in the cart.
 */
export type ComboSelection = {
    groupId?: string; // Native ID; missing only in legacy baskets.
    groupName: string;
    products: {
        id: string;
        name: string;
        modifiers?: { id: string; quantity: number }[];
    }[];
}

/**
 * @description Defines a combo menu or meal deal.
 * @collection comboMenus
 */
export type ComboMenu = {
  /** Merchandising visibility only; absent means both storefront versions. */
  storefrontVersions?: ('v1' | 'v2')[];
  /** Restaurant only: shown on the QR menu card, never offered or accepted online (overrides orderTypes). */
  dineInOnly?: boolean;
  isTestData?: boolean;
  upgradeProductIds?: string[];
  id: string;
  brandId: string;
  locationIds: string[];
  comboName: string;
  description?: string;
  pickupPrice?: number;
  deliveryPrice?: number;
  calculatedNormalPricePickup: number;
  calculatedNormalPriceDelivery: number;
  priceDifferencePickup?: number;
  priceDifferenceDelivery?: number;
  
  imageUrl?: string | null;
  activeDays: string[];
  activeTimeSlots: { start: string, end: string }[];
  orderTypes: ('pickup' | 'delivery')[];
  tags: ('Popular' | 'Recommended' | 'Campaign')[];
  productGroups: ProductGroup[];

  startDate?: string;
  endDate?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * @description A fully detailed item in the shopping cart.
 */
export interface CartItem {
  upsellId?: string; // Untrusted selection; validated at checkout.
  id: string; // Original product ID
  cartItemId: string; // Unique ID for this specific item instance in the cart
  itemType: 'product' | 'combo';
  productName: string;
  description?: string;
  imageUrl?: string;
  basePrice: number; // The product's original price, BEFORE any discounts.
  price: number; // The product's price AFTER any standard discounts are applied.
  quantity: number;
  toppings: CartItemTopping[]; // Only for itemType 'product'
  itemTotal: number; // The final price for one item (price + toppings)
  categoryId?: string; // Crucial for upsell logic
  tags?: string[];
  brandId: string;
  comboSelections?: ComboSelection[]; // Only for itemType 'combo'
}

/**
 * @description A minimal representation of a cart item sent to the server.
 */
export type MinimalCartItem = {
    upsellId?: string;
    itemType?: 'product' | 'combo';
    toppingIds?: string[];
    toppingQuantities?: number[];
    comboSelections?: ComboSelection[];
    id?: string;
    name: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    listUnitPrice?: number;
    listTotalPrice?: number;
    toppings?: string[];
}


export type TriggerCondition = {
  id: string; // Unique ID for the condition in the array
  type: 'product_in_cart' | 'category_in_cart' | 'cart_value_over' | 'combo_in_cart' | 'product_tag_in_cart';
  minQuantity?: number;
  maxQuantity?: number;
  referenceId: string; // Product ID, Category ID, or cart value
};

/**
 * @description Defines an upsell or cross-sell promotion.
 * @collection upsells
 */
export type Upsell = {
  afterUpsellId?: string;
  automaticBadges?: boolean;
  badgeOverrides?: Record<string, 'popular' | 'recommended' | 'none'>;
  controlPercent?: number;
  id: string;
  brandId: string;
  locationIds: string[];
  upsellName: string;
  headingSingular?: string;
  headingPlural?: string;
  displayHeading?: string;
  priority?: number;
  description?: string | null;
  imageUrl?: string | null;

  // Offer Details
  offerType: 'product' | 'category';
  offerProductIds: string[];
  offerCategoryIds: string[];

  // Discount Details
  discountType: 'none' | 'percentage' | 'fixed_amount';
  discountValue?: number;
  tags: ('Popular' | 'Recommended' | 'Campaign')[];

  // Trigger Logic
  triggerConditions: TriggerCondition[];
  excludeProductIds?: string[];
  excludeCategoryIds?: string[];
  excludeComboIds?: string[];

  // Availability
  orderTypes: ('pickup' | 'delivery')[];
  activeDays: string[];
  activeTimeSlots: { start: string; end: string }[];
  startDate?: Date | null;
  endDate?: Date | null;
  isActive: boolean;

  // Tracking
  views: number;
  conversions: number;
  
  // FirebaseFirestore.Timestamps
  createdAt: Date;
  updatedAt: Date;
};


/**
 * @description Platform-wide Google Analytics settings.
 * @collection platform_settings/analytics
 */

/**
 * @description Platform-wide payment gateway (Stripe) settings.
 * @collection platform_settings/payment_gateway
 */
export type PaymentGatewaySettings = {
  activeMode: 'test' | 'live';
  test: {
    publishableKey: string;
    secretKey: string;
    webhookSecret?: string;
  };
  live: {
    publishableKey: string;
    secretKey: string;
    webhookSecret?: string;
  };
};

/**
 * @description Platform-wide language settings.
 */
export type LanguageSetting = {
  code: string; // e.g., 'en', 'da'
  name: string; // e.g., 'English', 'Dansk'
};

export type LanguageSettings = {
  supportedLanguages: LanguageSetting[];
};

/**
 * @description Platform-wide branding settings.
 * @collection platform_settings/branding
 */
export type PlatformBrandingSettings = {
  platformLogoUrl?: string | null;
};


/**
 * @description Platform-wide loyalty score settings.
 * @collection platform_settings/loyalty
 */
export type LoyaltySettings = {
  weights: {
    totalOrders: number;
    averageOrderValue: number;
    recency: number;
    frequency: number;
    deliveryMethodBonus: number;
  };
  thresholds: {
    totalOrders: { points: number; value: number }[];
    averageOrderValue: { points: number; value: number }[];
    recency: { points: number; value: number }[];
    frequency: { points: number; value: number }[];
  };
  deliveryMethodBonus: number;
  classifications: {
    loyal: { min: number; max: number };
    occasional: { min: number; max: number };
    atRisk: { min: number; max: number };
  };
};

/**
 * @description A global list of food categories that can be assigned to brands for classification.
 * @collection food_categories
 */
export type FoodCategory = {
  id: string;
  name: string;
  description?: string;
};

export type Country = {
    code: string;
    name: string;
    currency: string;
}

/**
 * @description Represents a record of a code change review.
 */
export type CodeReview = {
  id: string;
  title: string;
  description: string;
  status: 'approved' | 'rejected' | 'pending';
  reviewedBy: string;
  reviewedAt: Date;
  featureRef: string; // e.g., 'brand-appearances'
  relatedPath: string; // e.g., '/src/components/superadmin/brand-appearances-form.tsx'
  version: string;
  files: {
    name: string;
    diff: string;
  }[];
};

/**
 * @description Stores customer feedback tied to an order.
 * @collection feedback
 */
export type Feedback = {
  id: string;
  sourceType?: 'commerce_order' | 'booking' | 'dine_in' | 'dully_order';
  sourceId?: string;
  orderId: string;
  customerId: string;
  locationId: string;
  brandId: string;
  receivedAt: Date;
  rating: number; // 1-5 stars
  npsScore?: number; // 0-10
  comment?: string;
  tags?: string[];
  questionVersionId: string;
  language: string; // "da", "en", etc.
  showPublicly: boolean;
  maskCustomerName: boolean;
  answeredVia?: 'email' | 'webshop' | 'app' | 'qr';
  internalNote?: string;
  publicComment?: string;
  publication?: { approvedBy: string; approvedAt: Date } | null;
  autoResponseSent: boolean;
  responses: any;
};

/**
 * @description A single option for a multiple choice question.
 */
export type FeedbackQuestionOption = {
  id: string;
  label: string;
};

/**
 * @description Represents a single question within a feedback form version.
 */
export type FeedbackQuestion = {
  questionId: string;
  label: string;
  type: 'stars' | 'nps' | 'text' | 'tags' | 'multiple_options';
  isRequired: boolean;
  options?: FeedbackQuestionOption[]; // For 'multiple_options' and 'tags'
  minSelection?: number; // For 'multiple_options'
  maxSelection?: number; // For 'multiple_options'
};

/**
 * @description Defines a versioned set of questions for feedback forms.
 * @collection feedbackQuestionsVersion
 */
export type FeedbackQuestionsVersion = {
  id: string;
  versionLabel: string; // e.g., "v1.0", "2025Q3"
  isActive: boolean;
  scope?: 'default' | 'brand';
  brandId?: string | null;
  language: string;
  orderTypes: ('pickup' | 'delivery' | 'booking')[];
  questions: FeedbackQuestion[];
};

/**
 * @description Stores cookie consent from anonymous users.
 * @collection anonymous_cookie_consents
 */
export type AnonymousCookieConsent = {
  id: string; // primary key
  anon_user_id: string; // UUID
  marketing: boolean;
  statistics: boolean;
  functional: boolean;
  necessary: true;
  consent_version: string;
  first_seen: Date;
  last_seen: Date;
  origin_brand: string;
  brand_id: string;
  shared_scope: 'orderfly';
  linked_to_customer: boolean;
};

/**
 * @description Stores dynamic texts for the cookie consent UI.
 * @collection cookie_texts
 */
export type CookieTexts = {
  id: string;
  consent_version: string;
  language: string;
  brand_id?: string;
  shared_scope: 'orderfly';
  banner_title: string;
  banner_description: string;
  accept_all_button: string;
  customize_button: string;
  modal_title: string;
  modal_description: string;
  save_preferences_button: string;
  modal_accept_all_button: string;
  categories: {
    necessary: { title: string; description: string };
    functional: { title: string; description: string };
    analytics: { title: string; description: string };
    statistics: { title: string; description: string };
    performance?: { title: string; description: string };
    marketing: { title: string; description: string };
  };
  last_updated: Date;
};

// Analytics Event Types
export type AnalyticsEventName =
  | 'option_dialog_opened' | 'option_selection_changed' | 'option_product_added'
  | 'view_menu' 
  | 'view_product' 
  | 'add_to_cart' 
  | 'start_checkout' 
  | 'customer_info_started' 
  | 'delivery_method_selected' 
  | 'click_purchase'
  | 'payment_session_created' 
  | 'payment_succeeded' 
  | 'order_confirmed_view' 
  | 'upsell_eligible'
  | 'upsell_product_shown'
  | 'upsell_offer_shown' 
  | 'upsell_accepted' 
  | 'upsell_rejected'
  | 'newsletter_opt_in_selected'
  | 'combo_upgrade_accepted';

export type AnalyticsEvent = {
  id: string;
  ts: FirebaseFirestore.Timestamp;
  name: AnalyticsEventName;
  brandId: string;
  brandSlug: string;
  locationId: string;
  locationSlug: string;
  sessionId: string;
  deviceType?: "desktop" | "mobile";
  source?: string;
  medium?: string;
  campaign?: string;
  referrer?: string;
  landingPage?: string;
  cartValue?: number;
  deliveryFee?: number;
  discountTotal?: number;
  props?: Record<string, any>;
};

export type FunnelCounting = 'events' | 'unique';
export type FunnelDeviceFilter = 'all' | 'desktop' | 'mobile';

export type FunnelFilters = {
  dateFrom: string;
  dateTo: string;
  brandId?: string;
  locationId?: string;
  device?: FunnelDeviceFilter;
  utmSource?: string;
  counting?: FunnelCounting;
};

/**
 * @description Aggregated daily analytics data.
 * @collection analytics_daily
 */
export type AnalyticsDaily = {
  id: string; // Format: YYYY-MM-DD_brandId_locationId
  date: string; // YYYY-MM-DD
  brandId: string;
  locationId: string;
  
  // Counts
  sessions: number;
  unique_sessions: number; // Add this field
  view_menu: number;
  view_product: number;
  add_to_cart: number;
  start_checkout: number;
  click_purchase: number;
  payment_succeeded: number;
  payment_session_created: number;
  upsell_offer_shown: number;
  upsell_accepted: number;
  upsell_rejected: number;

  // Sums
  revenue_paid: number;
  delivery_fees_total: number;
  discounts_total: number;
  items_qty_total: number;
  
  // Rates
  cr_view_product_from_menu: number;
  cr_add_to_cart_from_view_product: number;
  cr_start_checkout_from_add_to_cart: number;
  cr_purchase_from_click_purchase: number;
  cr_purchase_from_start_checkout: number;
  cr_purchase_from_sessions: number; // Total CR
  cr_upsell: number;

  // KPIs
  aov: number;

  // Meta
  agg_version: number;
  updated_at: FirebaseFirestore.Timestamp;
};

export type FunnelOutput = {
  optionExperience?: { editedOpened: number; savedEdits: number; opened: number; changed: number; added: number; withoutAdd: number; offers: number; accepted: number; rejected: number };
  totals: {
    sessions: number;
    measuredPurchasingSessions?: number;
    paidOrders?: number;
    measuredPaidOrders?: number;
    view_menu: number;
    view_product: number;
    add_to_cart: number;
    start_checkout: number;
    click_purchase: number;
    payment_succeeded: number;
    payment_session_created: number;
    upsell_offer_shown: number;
    upsell_accepted: number;
    upsell_rejected: number;
    revenue_paid: number;
    delivery_fees_total: number;
    discounts_total: number;
  };
  daily: Array<{ date: string; sessions: number; purchases: number; revenue: number }>;
  byLocation: Array<{
    locationId: string;
    locationName: string;
    sessions: number;
    purchases: number;
    convSessionsToPurchase: number;
    aov?: number;
    revenue?: number;
  }>;
  attribution: Array<{
    source: string;
    medium: string;
    campaign: string;
    purchases: number;
    revenue: number;
  }>;
  dataQualityWarnings: string[];
};


// Mock Types - Used for demo/prototyping before full backend integration
export type MockProduct = {
  id: string;
  name: string;
  description: string;
  price: number;
  deliveryPrice: number;
  imageUrl: string;
  categoryId: string;
  allergens: string[];
  defaultToppings: string[];
  removableIngredients: string[];
  priority: number;
  status: 'Active' | 'Draft';
};


// AI Flow Types
export const MenuImportInputSchema = z.object({
  menuImageUri: z
    .string()
    .describe(
      "A photo of a menu, as a data URI that must include a MIME type and use Base64 encoding. Expected format: 'data:<mimetype>;base64,<encoded_data>'."
    ),
});
export type MenuImportInput = z.infer<typeof MenuImportInputSchema>;

const MenuItemSchema = z.object({
  name: z.string().describe('The name of the menu item.'),
  description: z.string().describe('A short description of the menu item.'),
  price: z.number().describe('The price of the menu item.'),
});
export const MenuImportOutputSchema = z.array(MenuItemSchema).describe('An array of menu items extracted from the image.');
export type MenuImportOutput = z.infer<typeof MenuImportOutputSchema>;
