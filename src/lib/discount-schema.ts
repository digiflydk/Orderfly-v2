import { z } from 'zod';

const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Angiv tidspunktet som TT:MM.');

// Checkout reads slots with the shared `scheduledNow` rule: a slot that ends
// before it starts runs past midnight (22:00–02:00). Equal times are ambiguous.
export const promotionTimeSlotsSchema = z.array(z.object({ start: clockTime, end: clockTime })
  .refine(slot => slot.end !== slot.start, { path: ['end'], message: 'Start og slut kan ikke være det samme tidspunkt. Et tidsrum, der slutter før det starter, løber over midnat.' }))
  .max(20).optional().default([]);

/** One schema for the discount-code form and its server action. */
export const discountSchema = z.object({
  id: z.string().optional(),
  brandId: z.string().min(1, 'A brand must be selected.'),
  locationIds: z.array(z.string()).min(1, 'At least one location must be selected.'),
  applicationType: z.enum(['code', 'newsletter_signup', 'club_signup']).default('code'),
  code: z.string().transform(v => v.trim().toUpperCase()),
  description: z.string().optional(),
  discountType: z.enum(['percentage', 'fixed_amount']),
  discountValue: z.coerce.number({ invalid_type_error: 'Indtast et gyldigt tal.' }).finite('Indtast et endeligt tal.').positive('Rabatten skal være større end 0.'),
  minOrderValue: z.coerce.number().min(0).optional(),
  isActive: z.boolean().default(true),
  orderTypes: z.array(z.enum(['pickup', 'delivery'])).min(1, 'At least one order type must be selected.'),
  activeDays: z.array(z.string()).optional().default([]),
  activeTimeSlots: promotionTimeSlotsSchema,
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  usageLimit: z.coerce.number().min(0, 'Usage limit must be 0 or more.'),
  perCustomerLimit: z.coerce.number().min(0, 'Per customer limit must be 0 or more.'),
  assignedToCustomerId: z.string().optional(),
  firstTimeCustomerOnly: z.boolean().default(false),
  allowStacking: z.boolean().default(false),
}).superRefine((data, ctx) => {
  if (data.discountType === 'percentage' && data.discountValue > 100) ctx.addIssue({ code: 'custom', path: ['discountValue'], message: 'Procentrabatten må højst være 100 %.' });
  if (data.applicationType === 'code' && ['NEWSLETTER_SIGNUP', 'CLUB_SIGNUP'].includes(data.code)) {
    ctx.addIssue({ code: 'custom', path: ['code'], message: 'Indtast en rabatkode. NEWSLETTER_SIGNUP og CLUB_SIGNUP er reserveret til tilmeldingskampagner.' });
  }
  if (data.applicationType === 'code' && data.code.length < 3) ctx.addIssue({ code: 'custom', path: ['code'], message: 'Code must be at least 3 characters.' });
  if (data.startDate && data.endDate && data.endDate < data.startDate) ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'Slutdatoen skal være på eller efter startdatoen.' });
});
