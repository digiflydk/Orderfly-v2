import { z } from 'zod';
import { catalogIdentifier } from './topping-catalog-schema';

/** Shared by the food category dialog and its server action. */
export const foodCategorySchema = z.object({
  id: catalogIdentifier.optional(),
  name: z.string().trim().min(2, { message: 'Navnet skal være mindst 2 tegn.' }).max(200),
  description: z.string().trim().max(1000).optional(),
});
export type FoodCategoryValues = z.infer<typeof foodCategorySchema>;
