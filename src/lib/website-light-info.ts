// Light design for the information pages (LIGHT_GROUPS in website-light-design.ts). Each <main> is
// built from the pinned page's own markup, so every text and link stays as published: legal texts,
// the newsletter text and Spin og vind are the pinned rich text; /faq becomes an accordion of its
// questions; /om-esmeralda-pizza and /kontakt keep their pinned sections with the Webflow classes
// swapped for light ones. The newsletter sign-up keeps its pinned Omnisend mount and consent
// fallback byte for byte (website-consent.js finds them by id and attribute). Anything missing
// from a pinned page throws, so a changed source never serves half a page.
import type { LightGroup } from '@/lib/website-light-design';

const PROSE = new Set(['/nyhedsbrev', '/handelsbetingelser', '/privatlivspolitik', '/pages/spin-og-vind-med-esmeralda']);
const PATHS = new Set([...PROSE, '/om-esmeralda-pizza', '/kontakt', '/faq']);

const changed = (what: string): never => { throw new Error(`Light design source changed: ${what}`); };
/** The pinned markup from `from` (which must occur once) up to the first `to` after it. */
function part(html: string, from: string, to: string) {
  const start = html.indexOf(from), end = html.indexOf(to, start + from.length);
  if (start < 0 || end < 0 || html.lastIndexOf(from) !== start) changed(from.slice(0, 60));
  return html.slice(start, end);
}
/** The inner markup of the page's only rich-text block, which holds no nested <div>. */
function richText(html: string) {
  const open = html.match(/<div class="[^"]*\bw-richtext">/g);
  if (open?.length !== 1) changed('rich text');
  const inner = part(html, open![0], '</div>').slice(open![0].length);
  if (inner.includes('<div')) changed('rich text');
  // Webflow classes and <code> only styled the old design; spacer paragraphs hold a lone zero-width joiner.
  return inner.replace(/ class="[^"]*"/g, '').replace(/<\/?code>/g, '').replace(/<p>(?:<strong>)?\u200d(?:<\/strong>)?<\/p>/g, '');
}

// Every Webflow class in the pinned about and contact sections and its light replacement ('' drops it).
const CLASSES: Readonly<Record<string, string>> = {
  'about-hero': 'lh-info-sec', 'about-story': 'lh-band lh-section', 'about-values': 'lh-section', 'about-visit': 'lh-sand lh-section',
  'about-container': 'lh-wrap', 'about-hero-grid': 'lh-split', 'about-split': 'lh-split', 'about-visit-grid': 'lh-split',
  'about-hero-copy': 'lh-split__text', 'about-split-copy': 'lh-split__text', 'about-visit-copy': 'lh-split__text',
  'about-hero-image-wrap': 'lh-info-media', 'about-split-image': 'lh-info-media', 'about-visit-image': 'lh-info-media', 'about-image': '',
  'about-intro': 'lh-info-intro', 'about-section-heading': 'lh-info-intro', 'about-eyebrow': 'lh-kicker',
  'heading-style-h1 about-h1': 'lh-serif lh-info-h1', 'about-h2': 'lh-serif lh-h2', 'about-h3': 'lh-serif lh-card__title',
  'about-lead': 'lh-muted', 'about-body': 'lh-muted', 'about-actions': 'lh-actions',
  'about-button': 'lh-btn lh-btn--accent lh-btn--lg', 'about-text-link': 'lh-btn lh-btn--lg',
  'about-card-grid': 'lh-grid', 'about-card': 'lh-card lh-card__body', 'about-card-text': 'lh-muted',
  'about-details': 'lh-info-details', 'about-detail': '', 'about-detail-label': 'lh-kicker', 'about-detail-text': 'lh-info-value',
  'contact-sunset-section': 'lh-info-sec', 'contact-sunset-container': 'lh-wrap', 'contact-sunset-intro': 'lh-info-intro',
  'contact-sunset-kicker': 'lh-kicker', 'heading-style-h1': 'lh-serif lh-info-h1', 'contact-sunset-lead': 'lh-muted',
  'contact-sunset-grid': 'lh-grid', 'contact-sunset-card': 'lh-card lh-card__body', 'contact-sunset-number': 'lh-info-num lh-serif',
  'heading-2': 'lh-serif lh-card__title', 'contact-sunset-card-text': 'lh-muted', 'contact-sunset-button': 'lh-btn lh-btn--accent',
  'contact-sunset-details': 'lh-info-details lh-info-details--row', 'contact-sunset-detail-label': 'lh-kicker', 'contact-sunset-detail-value': 'lh-info-value',
  'contact-integrated-section': 'lh-info-sec lh-info-sec--end', 'contact-integrated-container': 'lh-wrap', 'contact-integrated-grid': 'lh-split lh-info-reach',
  'contact-form-section-dark': 'lh-info-dark', 'contact-form-shell': '', 'form_section contact-form-card': 'lh-split__text', 'contact-form-intro': 'lh-info-intro',
  'contact-form-kicker': 'lh-kicker', 'contact-form-title': 'lh-serif lh-h2', 'contact-form-lead': '',
  'form_block contact-direct': 'lh-actions', 'contact-form-submit': 'lh-btn lh-btn--accent lh-btn--lg', 'contact-map-card w-embed w-iframe': 'lh-info-map',
};
const reclass = (html: string) => html.replace(/ class="([^"]*)"/g, (_, name: string) =>
  Object.hasOwn(CLASSES, name) ? (CLASSES[name] ? ` class="${CLASSES[name]}"` : '') : changed(`class ${name}`));

function faq(html: string) {
  const text = richText(html), at = text.indexOf('<h2>'), contactAt = text.lastIndexOf('<p><strong>Esmeralda Pizza ');
  const items = text.slice(at, contactAt).split('<h2>').slice(1).map(item => item.split('</h2>'));
  if (at < 0 || contactAt < at || items.length < 20 || items.some(item => item.length !== 2)) changed('FAQ');
  return `<main id="lh-main" class="lh-page lh-info">
<div class="lh-info-intro">${text.slice(0, at)}</div>
<div class="lh-faq">${items.map(([question, answer]) => `
<details class="lh-faq__item"><summary><h2>${question.replace(/<[^>]+>/g, '')}</h2></summary><div class="lh-faq__a">${answer}</div></details>`).join('')}
</div>
<div class="lh-card lh-card__body">${text.slice(contactAt)}</div>
</main>`;
}

export const infoPages: LightGroup = {
  owns: path => PATHS.has(path),
  main(path, html) {
    if (path === '/faq') return faq(html);
    if (path === '/om-esmeralda-pizza') return `<main id="lh-main" class="lh-info">${reclass(part(html, '<main class="about-esmeralda-page">', '</main>').slice('<main class="about-esmeralda-page">'.length))}</main>`;
    if (path === '/kontakt') return `<main id="lh-main" class="lh-info">${reclass(part(html, '<section class="contact-sunset-section">', '<section class="section_policy contact-old-hidden">')
      + part(html, '<section class="contact-integrated-section">', '<section class="section_footer">'))}</main>`;
    if (!PROSE.has(path)) changed(path);
    const signup = path === '/nyhedsbrev' ? `<div class="lh-card lh-card__body lh-info-signup">${part(html, '<div class="w-embed"><div id="omnisend-embedded-v2-', '</p></div>')}</p></div></div>` : '';
    return `<main id="lh-main" class="lh-page lh-info"><article class="lh-prose">${richText(html)}</article>${signup}</main>`;
  },
};
