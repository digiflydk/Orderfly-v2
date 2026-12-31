// Light design for the product and campaign pages: /produkter, the five product pages (Kylling and
// Pepperoni frost pizza, Tiramisu, and the Sucuk and Kebab pages that website-frost-products.ts builds
// from the Pepperoni page), /ramadan and /weekendbrunch. Each product <main> is built from the page's own
// pinned HTML (texts, facts, prices, images and links); /ramadan and /weekendbrunch have their own short text. If a page no longer
// has what is read from it, it throws instead of serving a half page (see website-light-design.ts).
import type { LightGroup } from '@/lib/website-light-design';
import { sourceChanged, faqSection } from '@/lib/website-light-shared';

const PRODUCTS = ['halal-kylling-frostpizza', 'halal-pepperoni-frostpizza', 'halal-sucuk-frostpizza', 'halal-kebab-frostpizza', 'tiramisu'].map(slug => `/produkter/${slug}`);
const PATHS = new Set(['/produkter', '/ramadan', '/weekendbrunch', ...PRODUCTS]);

/** Every match of the global `re`; at least `min`, or exactly as many as `marker` occurs when given. */
function all(html: string, re: RegExp, what: string, marker?: string) {
  const found = [...html.matchAll(re)];
  if (!found.length || (marker !== undefined && found.length !== html.split(marker).length - 1)) sourceChanged(what);
  return found;
}
/** The single match of the global `re`. */
function one(html: string, re: RegExp, what: string) {
  const found = all(html, re, what);
  return found.length === 1 ? found[0] : sourceChanged(what);
}
/** The content of the <div> opened by `open` (occurring once), which must not hold another <div>. */
function inner(html: string, open: string) {
  const parts = html.split(open);
  if (parts.length !== 2) sourceChanged(open);
  const content = parts[1].slice(0, parts[1].indexOf('</div>'));
  return content.includes('<div') ? sourceChanged(open) : content;
}
const sentence = (text: string) => text.charAt(0) + text.slice(1).toLowerCase();
/** Rich text with lists of only bold items shown as chips (100 % halal, Dybfrost, weight). */
const chips = (html: string) => html.replace(/<ul>((?:<li><strong>[^<]*<\/strong><\/li>)+)<\/ul>/g, '<ul class="lh-chips">$1</ul>');

/** A product page (data-fmcg-bind template): hero, facts in cards, where to buy and the related product. */
function product(html: string) {
  const bound = (name: string, tag: string) => one(html, new RegExp(`<${tag} data-fmcg-bind="${name}"[^>]*>([^<]*)</${tag}>`, 'g'), name)[1];
  const link = (name: string) => one(html, new RegExp(`<a data-fmcg-bind="${name}" href="([^"]+)"[^>]*>([^<]*)</a>`, 'g'), name);
  const [, top, topText] = link('cta-top'), [, bottom, bottomText] = link('cta-bottom'), [, related, relatedText] = link('related-link');
  const name = bound('h1', 'h1'), promise = bound('brand-promise', 'p');
  const media = inner(html, '<div class="fmcg-hero-media">');
  const image = /^<img src="([^"]+)" loading="lazy" alt="([^"]*)" class="fmcg-hero-image"\/>$/.exec(media);
  if (!image && media !== '<p class="fmcg-image-fallback">Produktbillede ikke tilgængeligt</p>') sourceChanged('product image');
  const [lead, ...facts] = inner(html, '<div data-fmcg-bind="body-content-rich" class="fmcg-rich-text w-richtext">').split('<h2>').slice(1).map(section => section.split('</h2>'));
  if (!facts.length || [lead, ...facts].some(section => section.length !== 2)) sourceChanged('product body');
  return `<main id="lh-main">
<nav class="lh-wrap lh-crumbs" aria-label="Brødkrumme"><a href="/produkter">Produkter</a><span aria-hidden="true">/</span><span aria-current="page">${name}</span></nav>
<section class="lh-wrap lh-hero lh-hero--product">
<div class="lh-hero__text">
<p class="lh-kicker">${bound('kicker', 'p')}</p>
<h1 class="lh-serif">${name}</h1>
<h2 class="lh-sub">${bound('hero-subtitle', 'h2')}</h2>
<div class="lh-rich lh-muted">${inner(html, '<div data-fmcg-bind="hero-description-rich" class="fmcg-hero-description w-richtext">')}</div>
${image ? `<p class="lh-promise lh-serif">${promise}</p>\n` : ''}<div class="lh-actions"><a class="lh-btn lh-btn--accent lh-btn--lg" href="${top}">${topText}</a></div>
</div>
<div class="lh-hero__media">${image ? `<img src="${image[1]}" alt="${image[2]}" width="1440" height="960" fetchpriority="high">` : `<p class="lh-promise lh-promise--panel lh-serif">${promise}</p>`}</div>
</section>
<section class="lh-band lh-section"><div class="lh-wrap">
<div class="lh-rich lh-lead"><h2 class="lh-serif lh-h2">${lead[0]}</h2>${chips(lead[1])}</div>
<div class="lh-facts">${facts.map(([title, body]) => `<article class="lh-fact lh-rich"><h2 class="lh-serif">${title}</h2>${chips(body)}</article>`).join('')}</div>
</div></section>
<section id="find-forhandler" class="lh-section"><div class="lh-wrap"><div class="lh-cta">
<p class="lh-kicker">${one(html, /<p class="contact-sunset-kicker">([^<]*)<\/p>/g, 'cta kicker')[1]}</p>
<h2 class="lh-serif">${bound('cta-heading', 'h2')}</h2>
<p>${bound('cta-text', 'p')}</p>
<a class="lh-btn lh-btn--accent lh-btn--lg" href="${bottom}">${bottomText}</a>
</div>
<a class="lh-related" href="${related}">${relatedText} <span aria-hidden="true">→</span></a></div></section>
</main>`;
}

/** /produkter: hero, the product cards, the frost pizza and tiramisu texts, and the retailers. */
function overview(html: string) {
  const rich = (mark: string) => one(html, new RegExp(`<div data-wf-mark="${mark}"[^>]*><div class="text-size-regular w-richtext">([\\s\\S]*?)</div></div>`, 'g'), mark)[1];
  const text = (mark: string, tag: string) => one(html, new RegExp(`<${tag} data-wf-mark="${mark}"[^>]*>([^<]*)</${tag}>`, 'g'), mark)[1];
  const [, hero, heroAlt] = one(html, /<div data-wf-mark="overview-hero-image-slot" class="fmcg-overview-visual"><img src="([^"]+)" loading="lazy" alt="([^"]*)"/g, 'hero image');
  const [, find, findText] = one(html, /<a href="([^"]+)" data-wf-mark="retailer-cta"[^>]*>([^<]*)<\/a>/g, 'retailer cta');
  const [, kicker, heading] = one(html, /<div class="fmcg-products-intro"><div class="contact-sunset-kicker">([^<]*)<\/div><h2 class="heading-style-h2">([^<]*)<\/h2><\/div>/g, 'products intro');
  const cards = all(html, /<a href="(\/produkter\/[^"]+)" data-wf-mark="product-card-link"[^>]*><div data-wf-mark="product-card-image-slot" class="fmcg-product-card-image"><img (?:src="([^"]+)" )?loading="lazy" alt="([^"]*)"[^>]*\/><\/div><div class="fmcg-product-card-content"><h3[^>]*>([^<]*)<\/h3><p[^>]*>([^<]*)<\/p><span[^>]*>([^<]*)<\/span><\/div><\/a>/g, 'product cards', 'data-wf-mark="product-card-link"')
    .sort(([, , a], [, , b]) => Number(!a) - Number(!b));
  const retailers = all(html, /<article class="esmeralda-retailer-location"><p class="text-size-regular">([^<]*)<\/p><h3[^>]*>([^<]*)<\/h3><p class="text-size-regular">([^<]*<br\/>[^<]*)<\/p><a href="([^"]+)" aria-label="([^"]*)" rel="([^"]*)"[^>]*>([^<]*)<\/a><\/article>/g, 'retailers', '<article class="esmeralda-retailer-location">');
  const [, listOpen] = one(html, /(<div id="forhandler-lokationer" aria-label="[^"]*")/g, 'retailer list');
  const story = (mark: string) => `<div class="lh-rich lh-story"><p class="lh-kicker">${text(`${mark}-subheading`, 'div')}</p><h2 class="lh-serif lh-h2">${text(`${mark}-heading`, 'h2')}</h2>${rich(`${mark}-richtext`)}</div>`;
  return `<main id="lh-main">
<section class="lh-wrap lh-hero lh-hero--product">
<div class="lh-hero__text">
<p class="lh-kicker">${text('overview-kicker', 'div')}</p>
<h1 class="lh-serif">${text('overview-h1', 'h1')}</h1>
<div class="lh-rich lh-muted">${rich('overview-hero-richtext')}</div>
<div class="lh-actions"><a class="lh-btn lh-btn--accent lh-btn--lg" href="${find}">${findText}</a></div>
</div>
<div class="lh-hero__media"><img src="${hero}" alt="${heroAlt}" width="1100" height="1100" fetchpriority="high"></div>
</section>
<section class="lh-band lh-section" aria-labelledby="lh-products-h"><div class="lh-wrap">
<div class="lh-head"><div><p class="lh-kicker">${kicker}</p><h2 id="lh-products-h" class="lh-serif lh-h2">${sentence(heading)}</h2></div></div>
<div class="lh-products">${cards.map(([, href, src, alt, title, excerpt, action]) => `
<a class="lh-product-card${src ? '' : ' lh-product-card--text'}" href="${href}">${src ? `<img src="${src}" alt="${alt}" loading="lazy" width="1440" height="960">` : ''}<span class="lh-product-card__body"><h3 class="lh-serif">${title}</h3><p>${excerpt}</p><span class="lh-link">${sentence(action)}</span></span></a>`).join('')}
</div></div></section>
<section class="lh-section"><div class="lh-wrap lh-stories">${story('frost')}${story('tiramisu')}</div></section>
<section id="find-forhandler" class="lh-sand lh-section"><div class="lh-wrap">
<div class="lh-head"><div><h2 class="lh-serif lh-h2">${text('retailer-heading', 'h2')}</h2><div class="lh-rich lh-muted">${rich('retailer-richtext')}</div></div><a class="lh-btn lh-btn--accent" href="${find}">${findText}</a></div>
${listOpen} class="lh-retailers">${retailers.map(([, chain, city, address, href, label, rel, action]) => `
<article class="lh-retailer"><p class="lh-kicker">${chain}</p><h3 class="lh-serif">${city}</h3><p>${address}</p><a class="lh-btn" href="${href}" aria-label="${label}" rel="${rel}">${action}</a></article>`).join('')}
</div></div></section>
</main>`;
}

/** /ramadan: the 2027 menus are not decided yet, so the page says only what is settled: expected dates, sunset, opening hours, halal and the ordinary menu card; the visit card is the pinned one. */
function ramadan(html: string) {
  const [, title, lead, maps, action] = one(html, /<div class="heading-style-h3">([^<]*)<\/div><p class="paragraph-121">([^<]*)<\/p><a [^>]*href="([^"]+)"[^>]*><div>([^<]*)<\/div><\/a>/g, 'visit card');
  const [, photo, alt] = one(html, /<img src="([^"]+)" loading="lazy" alt="([^"]*)" class="card_overlay-image"\/>/g, 'visit photo');
  return `<main id="lh-main">
<section class="lh-page lh-rich lh-campaign"><h1 class="lh-serif">Ramadan 2027 på Amager</h1>
<p>Bryd fasten hos Esmeralda på Albaniensgade 6, få minutter fra Lergravsparken Metro. Alt vores kød er 100 % halal, og vi serverer ikke alkohol.</p>
<p>Ramadan 2027 forventes at begynde omkring den 8. februar og slutte omkring den 9. marts. Datoerne afhænger af månen. I København går solen ned omkring kl. 17 i begyndelsen af ramadan og omkring kl. 18 i slutningen, så der er god tid til at spise iftar hos os inden kl. 22.</p>
<h2 class="lh-serif">Iftar i restauranten</h2>
<p>Book bord til kort før solnedgang, så I sidder klar, når fasten brydes. Vælg fra vores <a href="/pages/menukort">menukort</a> med <a href="/menu/pizza">stenovnspizza</a>, <a href="/menu/pasta">pasta</a>, <a href="/menu/burger">burgere</a> og <a href="/menu/a-la-carte">steaks</a>. Er I 9 eller flere, så ring til os på <a href="tel:+4532505040">32 50 50 40</a>.</p>
<h2 class="lh-serif">Iftar derhjemme</h2>
<p>Bestil online, og hent maden selv, eller få den <a href="/takeaway-amager">leveret på Amager</a>. Bestil i god tid før solnedgang.</p>
<h2 class="lh-serif">Menuer til ramadan</h2>
<p>Vores menuer til ramadan 2027 er ikke klar endnu. De kommer her på siden, så snart de er på plads. Indtil da gælder vores almindelige menukort.</p>
<div class="lh-actions"><a class="lh-btn lh-btn--accent lh-btn--lg" href="/bordbooking">Book bord</a></div>
</section>
<section class="lh-sand lh-section" aria-labelledby="lh-visit-h"><div class="lh-wrap lh-split lh-visit">
<div class="lh-split__text"><h2 id="lh-visit-h" class="lh-kicker">${title}</h2><p class="lh-serif lh-visit__lead">${lead}</p>
<div class="lh-actions"><a class="lh-btn lh-btn--accent" href="${maps}">${sentence(action)}</a></div></div>
<img src="${photo}" alt="${alt}" loading="lazy" width="1020" height="1020">
</div></section>
${faqSection([
    ['Hvornår er det ramadan i 2027?', 'Ramadan forventes at begynde omkring den 8. februar og slutte omkring den 9. marts 2027. Datoerne afhænger af månen.'],
    ['Kan jeg spise iftar hos Esmeralda?', 'Ja. Vi har åbent alle dage kl. 11.00–22.00, og du vælger fra vores almindelige menukort.'],
    ['Er maden halal?', 'Ja, alt kød hos Esmeralda er 100 % halal-certificeret, og vi serverer ikke alkohol.'],
    ['Har I en særlig ramadan-menu?', 'Vi arbejder på menuerne til 2027. De kommer her på siden, så snart de er klar.'],
  ])}
</main>`;
}

/** /weekendbrunch: brunch is on hold (owner, 2026-12-31); the pinned page keeps the old brunch content. */
const BRUNCH_PAUSE = `<main id="lh-main">
<section class="lh-page lh-rich lh-campaign"><h1 class="lh-serif">Weekendbrunchen holder pause</h1>
<p>Vi serverer ikke weekendbrunch i øjeblikket. Når brunchen er tilbage, kan du se det her på siden.</p>
<p>Restauranten på Albaniensgade 6 har åbent alle dage kl. 11.00–22.00 med stenovnspizza, pasta, burgere og steaks.</p>
<div class="lh-actions"><a class="lh-btn lh-btn--accent lh-btn--lg" href="/pages/menukort">Se menukortet</a><a class="lh-btn lh-btn--lg" href="/bordbooking">Book bord</a></div>
</section>
</main>`;

export const LIGHT_PRODUCTS: LightGroup = {
  owns: path => PATHS.has(path),
  main: (path, html) => path === '/produkter' ? overview(html) : path === '/ramadan' ? ramadan(html) : path === '/weekendbrunch' ? BRUNCH_PAUSE : product(html),
};
