import type { LightGroup } from '@/lib/website-light-design';
import { sourceChanged } from '@/lib/website-light-shared';

// Light `/bordbooking` (all three step URLs are served from it). The server inserts the booking flow
// first (website-booking-page.ts); this moves its mount, with every attribute, form field and status
// region byte for byte, into the light <main>. The tag changes (<main> → <div>, one main landmark).
// Weekend brunch is on hold (owner, 2026-12-31), so its box beside the form is left out.
// The booking styles in the pinned head and /_booking/flow.js in the kept closing scripts stay as they
// are; site.css restyles the flow under .lh-root ("Booking page").
const MOUNT = '<main id="esmeralda-direct-booking" ';
const BRUNCH = /<section class="eb-aside-section"><h2 class="heading-style-h4">Weekendbrunch<\/h2>(?:(?!<\/section>)[\s\S])*<\/section>/;
const FLOW = '<script src="/_booking/flow.js" defer></script>';

export const lightBooking: LightGroup = {
  owns: path => path === '/bordbooking',
  main(_path, html) {
    const start = html.indexOf(MOUNT);
    const end = html.indexOf('</main>', start);
    if (start < 0 || end < 0 || html.split('<main').length !== 2 || html.split(FLOW).length !== 2) sourceChanged('booking flow');
    const mount = html.slice(start + '<main'.length, end);
    if (!BRUNCH.test(mount)) sourceChanged('booking brunch box');
    return `<main id="lh-main" class="lh-book">\n<div${mount.replace(BRUNCH, '')}</div>\n</main>`;
  },
};
