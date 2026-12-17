// Light design for the product and campaign pages: /produkter, the five product pages (Kylling and
// Pepperoni frost pizza, Tiramisu, and the Sucuk and Kebab pages that website-frost-products.ts builds
// from the Pepperoni page), /ramadan and /weekendbrunch. Each <main> is built from the page's own
// pinned HTML (texts, facts, prices, images and links), so nothing is copied here. If a page no longer
// has what is read from it, it throws instead of serving a half page (see website-light-design.ts).
import type { LightGroup } from '@/lib/website-light-design';
import { sourceChanged } from '@/lib/website-light-shared';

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

/** /ramadan: the campaign text, booking and the visit card. The menu lists are empty in the pinned page. */
function ramadan(html: string) {
  if (all(html, /<div class="dish-collection w-dyn-list"><div class="w-dyn-empty">/g, 'menus', 'class="dish-collection').length !== 2) sourceChanged('menus');
  const text = inner(html, '<div class="faq-text w-richtext">').replace('<h1>', '<h1 class="lh-serif">').replace('<p>\u200d</p>', '');
  const [, bookingText, booking] = one(html, /<h3 class="faq-text">([^<]*)<\/h3><div class="code-embed-2 w-embed w-script"><!-- resOS Booking widget v3 script START -->\s*<a class="resos-booking-widget" href="([^"]+)"/g, 'booking');
  const [, title, lead, maps, action] = one(html, /<div class="heading-style-h3">([^<]*)<\/div><p class="paragraph-121">([^<]*)<\/p><a [^>]*href="([^"]+)"[^>]*><div>([^<]*)<\/div><\/a>/g, 'visit card');
  const [, photo, alt] = one(html, /<img src="([^"]+)" loading="lazy" alt="([^"]*)" class="card_overlay-image"\/>/g, 'visit photo');
  return `<main id="lh-main">
<section class="lh-page lh-rich lh-campaign">${text}
<div class="lh-actions"><a class="lh-btn lh-btn--accent lh-btn--lg" href="${booking}">${sentence(bookingText)}</a></div>
</section>
<section class="lh-sand lh-section" aria-labelledby="lh-visit-h"><div class="lh-wrap lh-split lh-visit">
<div class="lh-split__text"><h2 id="lh-visit-h" class="lh-kicker">${title}</h2><p class="lh-serif lh-visit__lead">${lead}</p>
<div class="lh-actions"><a class="lh-btn lh-btn--accent" href="${maps}">${sentence(action)}</a></div></div>
<img src="${photo}" alt="${alt}" loading="lazy" width="1020" height="1020">
</div></section>
</main>`;
}

/** /weekendbrunch: hero with the offer, the plate in three cards, booking and the practical details. */
function brunch(html: string) {
  const field = (cls: string, tag = 'p') => one(html, new RegExp(`<${tag} class="${cls}">([\\s\\S]*?)</${tag}>`, 'g'), cls)[1];
  const [, label, dates] = one(html, /<p class="text-size-regular weekendbrunch-offer-label">([^<]*)<span class="weekendbrunch-offer-dates">([^<]*)<\/span><\/p>/g, 'offer');
  const [, photo, alt] = one(html, /<figure class="weekendbrunch-photo"><img src="([^"]+)" loading="lazy" alt="([^"]*)"/g, 'photo');
  const [, menuTitle, menuText] = one(html, /<div class="weekendbrunch-menu-intro"><h2[^>]*>([^<]*)<\/h2><p[^>]*>([^<]*)<\/p><\/div>/g, 'menu intro');
  const [, bookTitle, bookText, book, bookLabel] = one(html, /<div class="weekendbrunch-booking"><h2[^>]*>([^<]*)<\/h2><p[^>]*>([^<]*)<\/p><div class="weekendbrunch-actions"><a href="([^"]+)" class="contact-sunset-button">([^<]*)<\/a><\/div><\/div>/g, 'booking');
  const [[, heroBook, heroLabel]] = all(html, /<div class="weekendbrunch-actions"><a href="([^"]+)" class="contact-sunset-button">([^<]*)<\/a><\/div>/g, 'actions', 'class="weekendbrunch-actions"');
  // The gallery repeats the hero photo; new photos there would need a place on this page.
  if (all(html, /<figure class="weekendbrunch-gallery-photo"><img src="([^"]+)"/g, 'gallery', 'weekendbrunch-gallery-photo').some(([, src]) => src !== photo)) sourceChanged('gallery');
  const cards = all(html, /<article class="contact-sunset-card"><p class="contact-sunset-number">([^<]*)<\/p><h3[^>]*>([^<]*)<\/h3><p[^>]*>([^<]*)<\/p><ul[^>]*>((?:<li class="weekendbrunch-menu-item">[^<]*<\/li>)+)<\/ul><\/article>/g, 'plate', '<article class="contact-sunset-card">');
  const details = all(html, /<div><p class="contact-sunset-detail-label">([^<]*)<\/p>(<(p|a)[^>]*>[\s\S]*?<\/\3>)<\/div>/g, 'details', 'contact-sunset-detail-label');
  return `<main id="lh-main">
<section class="lh-wrap lh-hero">
<div class="lh-hero__text">
<p class="lh-kicker">${field('contact-sunset-kicker')}</p>
<h1 class="lh-serif">${field('heading-style-h1', 'h1')}</h1>
<p class="lh-hero__lead">${field('contact-sunset-lead')}</p>
<p class="lh-muted">${field('text-size-regular weekendbrunch-description')}</p>
<div class="lh-offer"><p class="lh-kicker">${label} <span>${dates}</span></p><p class="lh-offer__price lh-serif">${field('heading-style-h2 weekendbrunch-price')}</p><p class="lh-muted">${field('text-size-regular weekendbrunch-offer-note')}</p></div>
<div class="lh-actions"><a class="lh-btn lh-btn--accent lh-btn--lg" href="${heroBook}">${heroLabel}</a></div>
</div>
<div class="lh-hero__media lh-hero__media--right"><img src="${photo}" alt="${alt}" width="1536" height="435" fetchpriority="high"></div>
</section>
<section class="lh-band lh-section" aria-labelledby="lh-plate-h"><div class="lh-wrap">
<div class="lh-head"><div><h2 id="lh-plate-h" class="lh-serif lh-h2">${menuTitle}</h2><p class="lh-muted">${menuText}</p></div></div>
<div class="lh-facts">${cards.map(([, number, title, text, items]) => `
<article class="lh-fact lh-rich"><p class="lh-fact__no">${number}</p><h3 class="lh-serif">${title}</h3><p class="lh-muted">${text}</p><ul>${items.replace(/ class="weekendbrunch-menu-item"/g, '')}</ul></article>`).join('')}
</div></div></section>
<section class="lh-sand lh-section" aria-labelledby="lh-book-h"><div class="lh-wrap lh-split">
<div class="lh-split__text"><h2 id="lh-book-h" class="lh-serif lh-h2">${bookTitle}</h2><p class="lh-muted">${bookText}</p>
<div class="lh-actions"><a class="lh-btn lh-btn--accent lh-btn--lg" href="${book}">${bookLabel}</a></div></div>
<dl class="lh-details">${details.map(([, label, value]) => `<div><dt class="lh-kicker">${label}</dt><dd>${value.replace(/ class="contact-sunset-detail-value"/, '')}</dd></div>`).join('')}</dl>
</div></section>
</main>`;
}

export const LIGHT_PRODUCTS: LightGroup = {
  owns: path => PATHS.has(path),
  main: (path, html) => path === '/produkter' ? overview(html) : path === '/ramadan' ? ramadan(html) : path === '/weekendbrunch' ? brunch(html) : product(html),
};
