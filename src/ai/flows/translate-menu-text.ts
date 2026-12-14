import 'server-only';
import { z } from 'zod';
import { ai } from '@/ai/genkit';
import { MENU_CARD_LIMITS } from '@/lib/menu-card/schema';

/**
 * Danish → English suggestions for customer-facing menu text. Suggestions are never saved here:
 * a person approves them by saving the product (or the menu card's translation table).
 * Callers must authorize the brand first; this module performs no access checks.
 */
export const MAX_TRANSLATION_BATCH = 40;

const item = z.object({ id: z.string().min(1).max(64), productName: z.string().max(MENU_CARD_LIMITS.productName), description: z.string().max(MENU_CARD_LIMITS.description) });
const batch = z.array(item).max(MAX_TRANSLATION_BATCH);
export type MenuTextItem = z.infer<typeof item>;
export type MenuTranslator = (items: MenuTextItem[]) => Promise<MenuTextItem[]>;

const prompt = ai.definePrompt({
  name: 'menuTextTranslationPrompt',
  input: { schema: z.object({ items: batch }) },
  output: { schema: z.object({ items: batch }) },
  prompt: `Translate these Danish restaurant menu texts into natural British English for guests reading a menu.
Rules: keep every id unchanged; keep leading menu numbers such as "18." and markers such as "(V)"; keep Italian or other
proper dish names unchanged (Margherita, Penne al Pollo, Insalata Caesar); translate Danish dish names (Husets sandwich → House sandwich);
"stk" → "pcs"; keep empty fields empty; do not add information. Return one item per input item.

{{#each items}}
id: {{id}}
productName: {{productName}}
description: {{description}}
{{/each}}`,
});

const geminiTranslator: MenuTranslator = async items => (await prompt({ items })).output?.items ?? [];

/** Returns suggestions only for the requested ids, trimmed and length-checked; unknown or missing ids are dropped. */
export async function suggestMenuTranslations(input: MenuTextItem[], translate: MenuTranslator = geminiTranslator): Promise<MenuTextItem[]> {
  const items = batch.parse(input).filter(i => i.productName.trim() || i.description.trim());
  if (!items.length) return [];
  const wanted = new Map(items.map(i => [i.id, i]));
  const result = batch.safeParse(await translate(items));
  if (!result.success) throw new Error('translation_failed');
  return result.data.flatMap(t => {
    const source = wanted.get(t.id);
    if (!source) return [];
    wanted.delete(t.id);
    return [{ id: t.id, productName: source.productName.trim() ? t.productName.trim() : '', description: source.description.trim() ? t.description.trim() : '' }];
  });
}
