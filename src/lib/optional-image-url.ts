import { z } from 'zod';
import { BUNDLED_COMBO_IMAGE_PATH } from './brand-subdomain';

// HTML inputs submit an empty string when an optional image is not supplied.
export const optionalImageUrl = z.string().trim().pipe(
  z.union([z.literal(''), z.string().url({ message: 'Please enter a valid URL.' })]),
).optional().nullable();

// Bundled combo assets (public/images/esmeralda-v2/…) are served locally and do not need a remote image host.
export const optionalComboImageUrl = z.union([
  optionalImageUrl,
  z.literal('/images/esmeralda-v2/menu/combo-pizzamenu.webp'),
  z.string().regex(BUNDLED_COMBO_IMAGE_PATH),
]);
