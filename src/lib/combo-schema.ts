import { z } from 'zod';
import { comboProductAdjustmentsSchema, validComboAdjustmentKeys } from './combo-pricing-schema';
import { optionalComboImageUrl } from './optional-image-url';

const selection = (label: string) => z.coerce.number().int(`${label} skal være et helt tal.`).min(0, `${label} skal være 0 eller mere.`);

export const comboProductGroupSchema = z.object({
  id: z.string(),
  productPriceAdjustments: comboProductAdjustmentsSchema,
  groupName: z.string().min(1, 'Gruppen skal have et navn.'),
  productIds: z.array(z.string()).min(1, 'Hver gruppe skal have mindst ét produkt.'),
  minSelection: selection('Minimum'),
  maxSelection: selection('Maksimum'),
})
  .refine(validComboAdjustmentKeys, { message: 'Pristillæg skal tilhøre et valgt produkt.', path: ['productPriceAdjustments'] })
  .refine(group => group.maxSelection === 0 || group.maxSelection >= group.minSelection, {
    message: 'Maksimum skal være 0 (ubegrænset) eller mindst minimum.', path: ['maxSelection'],
  })
  // A minimum the group's products cannot meet makes the menu impossible to complete (and to price).
  .refine(group => group.minSelection <= new Set(group.productIds).size, {
    message: 'Minimum kan højst være antallet af produkter i gruppen.', path: ['minSelection'],
  });

/** The one combo-menu schema: the admin form validates with it and the server action parses with it. */
export const comboMenuSchema = z.object({
  id: z.string().optional(),
  brandId: z.string().min(1, 'Vælg et brand.'),
  locationIds: z.array(z.string()).min(1, 'Vælg mindst én lokation.'),
  comboName: z.string().min(2, 'Navnet skal være mindst 2 tegn.'),
  description: z.string().optional(),
  imageUrl: optionalComboImageUrl,
  pickupPrice: z.coerce.number().min(0, 'Prisen må ikke være negativ.').optional(),
  deliveryPrice: z.coerce.number().min(0, 'Prisen må ikke være negativ.').optional(),
  isActive: z.boolean().default(true),
  startDate: z.date().optional(),
  endDate: z.date().optional(),
  activeDays: z.array(z.string()).optional().default([]),
  activeTimeSlots: z.array(z.object({ start: z.string(), end: z.string() })).optional().default([]),
  orderTypes: z.array(z.enum(['pickup', 'delivery'])).min(1, 'Vælg mindst én ordretype.'),
  tags: z.array(z.enum(['Popular', 'Recommended', 'Campaign'])).optional().default([]),
  isTestData: z.boolean().optional(),
  dineInOnly: z.boolean().optional(),
  storefrontVersions: z.array(z.enum(['v1', 'v2'])).min(1).optional(),
  upgradeProductIds: z.array(z.string()).max(30).default([]),
  productGroups: z.array(comboProductGroupSchema).min(1, 'Opret mindst én produktgruppe.'),
})
  .refine(data => data.pickupPrice !== undefined || data.deliveryPrice !== undefined, {
    message: 'Angiv mindst én pris (afhentning eller levering).', path: ['pickupPrice'],
  })
  .refine(data => !data.orderTypes.includes('pickup') || data.pickupPrice !== undefined, {
    message: 'Afhentningsprisen skal udfyldes, når menuen kan afhentes.', path: ['pickupPrice'],
  })
  .refine(data => !data.orderTypes.includes('delivery') || data.deliveryPrice !== undefined, {
    message: 'Leveringsprisen skal udfyldes, når menuen kan leveres.', path: ['deliveryPrice'],
  })
  .refine(data => !data.startDate || !data.endDate || data.startDate <= data.endDate, {
    message: 'Slutdatoen skal ligge efter startdatoen.', path: ['endDate'],
  });
