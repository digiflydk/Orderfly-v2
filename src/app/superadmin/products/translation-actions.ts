'use server';

import 'server-only';

import { z } from 'zod';
import { requireOrderflyAccess } from '@/lib/access/orderfly-session';
import { productTranslationSchema, type ProductTranslation } from '@/lib/menu-card/schema';
import { suggestMenuTranslations } from '@/ai/flows/translate-menu-text';

const inputSchema = z.object({
  brandId: z.string().min(1),
  locationIds: z.array(z.string().min(1)).max(100),
  productName: productTranslationSchema.shape.productName,
  description: productTranslationSchema.shape.description,
}).strict();

export type ProductTranslationSuggestion = { ok: true; suggestion: ProductTranslation } | { ok: false; error: string };

/**
 * English suggestion for the product sheet's current Danish text. Nothing is saved here:
 * the editor approves the suggestion by saving the product.
 */
export async function suggestProductTranslation(input: z.input<typeof inputSchema>): Promise<ProductTranslationSuggestion> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: 'Teksten er for lang eller ugyldig.' };
  const { brandId, locationIds, productName, description } = parsed.data;
  if (!productName && !description) return { ok: false, error: 'Udfyld dansk navn eller beskrivelse først.' };
  try {
    await requireOrderflyAccess(brandId, locationIds.length ? locationIds : null, 'orderfly.catalog:edit');
  } catch {
    return { ok: false, error: 'Du har ikke adgang til at redigere produkter i dette brand.' };
  }
  try {
    const [suggestion] = await suggestMenuTranslations([{ id: 'product', productName, description }]);
    if (!suggestion) throw new Error('translation_failed');
    return { ok: true, suggestion: { productName: suggestion.productName, description: suggestion.description } };
  } catch (error) {
    console.error('[products.suggestTranslation] Failed', error instanceof Error ? error.message : error);
    return { ok: false, error: 'Oversættelsen kunne ikke laves. Prøv igen.' };
  }
}
