import { z } from 'zod';
import { catalogIdentifier, toppingOverridesSchema } from '@/lib/superadmin/topping-catalog-schema';
import { toppingConditionsSchema } from '@/lib/topping-condition-validation';
import { productTranslationSchema } from '@/lib/menu-card/schema';

/**
 * The product form schema, shared by the admin form (field errors before submitting)
 * and the server action (the authoritative check). It accepts both typed form values
 * and the strings of a submitted FormData.
 */
const asBool = (value: unknown) => {
  if (value === true || value === false) return value;
  if (value == null) return undefined;
  return ['1', 'true', 'on', 'yes', 'checked'].includes(String(value).toLowerCase().trim());
};
const flag = z.preprocess(asBool, z.boolean()).optional();
const optionalPrice = (message: string) => z.preprocess(
  value => value === '' || value == null ? undefined : value,
  z.coerce.number().min(0, message).optional(),
);
const json = <T extends z.ZodTypeAny>(schema: T) => z.preprocess(value => {
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); } catch { return null; }
}, schema.optional());

const fields = {
  id: z.preprocess(value => value === '' ? undefined : value, z.string().regex(/^[A-Za-z0-9_-]{1,128}$/).optional().nullable()),
  creationKey: z.string().uuid().optional(),
  originalBrandId: z.string().min(1).optional(),
  brandId: z.string().min(1, 'A brand must be selected.'),
  locationIds: z.array(z.string()).optional().default([]),
  categoryId: z.string().min(1, 'A category must be selected.'),
  productName: z.string().min(2, 'Product name must be at least 2 characters.'),
  description: z.string().optional(),
  price: z.coerce.number().min(0, 'Price must be a non-negative number.'),
  priceDelivery: optionalPrice('Delivery price must be a non-negative number.'),
  priceMenuCard: optionalPrice('Menukort-prisen skal være 0 eller mere.'),
  enProductName: productTranslationSchema.shape.productName.optional(),
  enDescription: productTranslationSchema.shape.description.optional(),
  allergenIds: z.array(z.string()).optional().default([]),
  toppingGroupIds: z.array(catalogIdentifier).max(100).optional().default([]),
  toppingOverrides: json(toppingOverridesSchema),
  toppingGroupConditions: json(toppingConditionsSchema),
  isTestData: flag,
  comboOnly: flag,
  dineInOnly: flag,
  imageUrl: z.any().optional(),
};

/** Featured, new and popular are mutually exclusive badges. */
const oneBadge = (product: { isFeatured?: boolean; isNew?: boolean; isPopular?: boolean }, ctx: z.RefinementCtx) => {
  if ([product.isFeatured, product.isNew, product.isPopular].filter(Boolean).length > 1) {
    ctx.addIssue({ code: 'custom', path: ['isFeatured'], message: 'Vælg højst én af Featured, New Product og Popular Product.' });
  }
};

export const productCreateSchema = z.object({
  ...fields,
  isActive: flag.default(false),
  isFeatured: flag.default(false),
  isNew: flag.default(false),
  isPopular: flag.default(false),
}).superRefine(oneBadge);

export const productUpdateSchema = z.object({
  ...fields,
  isActive: flag,
  isFeatured: flag,
  isNew: flag,
  isPopular: flag,
}).superRefine(oneBadge);

export type ProductFormValues = z.output<typeof productCreateSchema>;
