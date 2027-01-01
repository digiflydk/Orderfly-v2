// Light design for the menu pages (website-light-design.ts): /pages/menukort, /menu, the category
// pages /menu/* and the dish pages /dishes/*. Each <main> is built from the pinned page's own markup
// (names, descriptions, prices, tags, images and links are taken over as they are); a pinned page
// that no longer has what is read here throws, so the server answers 503 instead of a half page.
// /menu keeps the Finsweet CMS filter that the pinned closing scripts load: the form (in a .w-form), the clear
// button (.all-text-wrapper, which the pinned inline script marks .is-active) and the list items
// carry the fs-cmsfilter attributes and Webflow classes the filter looks for.
import type { LightGroup } from '@/lib/website-light-design';
import { sourceChanged, backLink } from '@/lib/website-light-shared';
import { CATEGORY_SEO, DISH_PRICES } from '@/lib/website-light-seo';

/** The first capture of `re` in `html`; throws when it is missing. */
function first(html: string, re: RegExp, what: string) {
  const match = re.exec(html);
  return match ? match[1] : sourceChanged(what);
}
/** The first capture of every match of the global `re`; throws when there is none. */
function every(html: string, re: RegExp, what: string) {
  const found = [...html.matchAll(re)].map(match => match[1]);
  return found.length ? found : sourceChanged(what);
}
/** The pinned page between its old header and its old footer. */
function content(html: string, start: string) {
  const from = html.indexOf(start), to = html.indexOf('<section class="section_footer">');
  return from >= 0 && to > from ? html.slice(from, to) : sourceChanged('menu page structure');
}
/** The old 360 kr. menu, replaced by /3-retters-menu (149 and 199 kr.); its dish page redirects there. */
const RETIRED = />3 Retters Menu</;
/** The list items after `opener`, each as its own string, without the retired dish. */
const items = (html: string, opener: string) => {
  const parts = html.split(opener).slice(1);
  return parts.length ? parts.filter(item => !RETIRED.test(item)) : sourceChanged(opener);
};
const attr = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? '';
/** A lazy image rebuilt from a pinned <img> tag; a CMS item without an image gets an empty frame. */
function image(tag: string) {
  const src = attr(tag, 'src');
  if (!src) return '<span class="lh-mimg lh-mimg--none" aria-hidden="true"></span>';
  const srcset = attr(tag, 'srcset'), sizes = attr(tag, 'sizes');
  return `<span class="lh-mimg"><img src="${src}"${srcset ? ` srcset="${srcset}" sizes="${sizes}"` : ''} alt="${attr(tag, 'alt')}" loading="lazy"></span>`;
}
const imgTag = (html: string, cls: string) => first(html, new RegExp(`(<img [^>]*class="${cls}[^"]*"/>)`), cls);
const tidy = (text: string) => text.trim().replace(/\s+/g, ' ');
const tag = (text: string) => text ? `<span class="lh-mtag">${text}</span>` : '';

/** /pages/menukort: the category overview. */
function overview(html: string) {
  const page = content(html, '<div class="main-wrapper">');
  const cards = items(page, '<div role="listitem" class="menu-overview-item w-dyn-item">').map(item => {
    const slug = tidy(first(item, /<div class="menu-cms-helper">([^<]+)<\/div>/, 'category slug'));
    return `<a class="lh-mcat" href="/menu/${slug}">${image(imgTag(item, 'menu-overview-image'))}<h2 class="lh-serif">${first(item, /<h3 class="menu-overview-label">([^<]+)<\/h3>/, 'category name')}</h2></a>`;
  });
  return `<main id="lh-main" class="lh-wrap lh-menu">
<div class="lh-mhead"><p class="lh-kicker">Esmeralda Pizza &amp; Restaurant</p><h1 class="lh-serif">${first(page, /<h1 class="heading-style-h1">([^<]+)<\/h1>/, 'overview h1')}</h1>
<div class="lh-mlead lh-muted">${first(page, /<div class="menu-overview-body w-richtext">(.*?)<\/div>/, 'overview text')}</div></div>
<div class="lh-mcats">${cards.join('')}</div>
<div class="lh-actions lh-mmore"><a class="lh-btn lh-btn--accent lh-btn--lg" href="/menu">Se hele menuen</a></div>
</main>`;
}

/** /menu: every dish with the category filter. */
function fullMenu(html: string) {
  const hero = content(html, '<section class="section_home-hero">');
  const text = first(hero, /<div class="hero_rich-text w-richtext">(.*?)<\/div>/, 'menu intro').replace(/<\/?em>/g, '');
  const categories = every(hero, /<span fs-cmsfilter-field="dish" class="text-size-medium w-form-label" for="radio">([^<]+)<\/span>/g, 'menu categories');
  const dishes = items(hero, '<div role="listitem" class="collection-item-3 w-dyn-item">').map(item => {
    const name = tidy(first(item, /<div class="heading-style-h3 menu-card">([^<]+)<\/div>/, 'dish name'));
    return `<div role="listitem" class="w-dyn-item"><article class="lh-mitem">${image(imgTag(item, 'dishes_image'))}<div class="lh-mitem__body"><h3 class="lh-serif">${name}</h3>`
      + `<p>${tidy(first(item, /<p class="text-color-primary light-block">([^<]*)<\/p>/, 'dish text'))}</p>`
      + `<div class="lh-mitem__foot"><span class="lh-price">${first(item, /<div class="heading-style-h4 high menu-card">([^<]+)<\/div>/, 'dish price')} kr.</span>`
      + `<a class="lh-btn lh-btn--accent" href="${first(item, /<a href="([^"]+)" class="button menu-page w-inline-block">/, 'order link')}" aria-label="Bestil ${name}">Bestil</a></div></div>`
      + `<span hidden fs-cmsfilter-field="dish">${first(item, /<div fs-cmsfilter-field="dish"[^>]*>([^<]*)<\/div>/, 'dish category')}</span></article></div>`;
  });
  const heroImage = imgTag(hero, 'home_hero-image');
  return `<main id="lh-main" class="lh-menu">
<section class="lh-wrap lh-mhero"><div class="lh-mhead"><p class="lh-kicker">Menukort</p><h1 class="lh-serif">${first(hero, /<h1 class="heading-style-h1">([^<]+)<\/h1>/, 'menu h1')}</h1><div class="lh-mlead lh-muted">${text}</div></div>
<img src="${attr(heroImage, 'src')}" srcset="${attr(heroImage, 'srcset')}" sizes="(max-width: 767px) 100vw, 560px" alt="${attr(heroImage, 'alt')}" fetchpriority="high"></section>
<section class="lh-wrap lh-mlist" aria-label="Retter">
<div class="w-form lh-mchips"><form fs-cmsfilter-element="filters" aria-label="Vælg kategori"><button type="button" class="all-text-wrapper lh-chip" fs-cmsfilter-element="clear">Alle</button>`
    + categories.map((name, index) => `<label class="w-radio lh-chip"><input type="radio" id="lh-cat-${index}" name="lh-category"><span fs-cmsfilter-field="dish">${name}</span></label>`).join('')
    + `</form></div>
<div class="w-dyn-list"><div fs-cmsfilter-element="list" role="list" class="w-dyn-items lh-mgrid">${dishes.join('')}</div></div>
</section>
</main>`;
}

/** /menu/<category>: the dishes of one category, each linking to its dish page. */
function category(path: string, html: string) {
  const page = content(html, '<div class="main-wrapper">');
  const backTo = /<a href="([^"]+)" class="menu-category-back">← ([^<]+)<\/a>/.exec(page) ?? sourceChanged('category back link');
  const cards = items(page, '<div role="listitem" class="menu-product-item w-dyn-item">').map(item =>
    `<a class="lh-mitem" href="${first(item, /<a href="([^"]+)" class="menu-product-card/, 'dish link')}">${image(imgTag(item, 'menu-product-image'))}${tag(first(item, /<div class="menu-product-tag[^"]*">([^<]*)<\/div>/, 'dish tag'))}`
    + `<div class="lh-mitem__body"><h2 class="lh-serif">${tidy(first(item, /<h3 class="menu-product-title">([^<]+)<\/h3>/, 'dish title'))}</h2>`
    + `<p>${tidy(first(item, /<p class="menu-product-description">([^<]*)<\/p>/, 'dish description'))}</p>`
    + `<div class="lh-mitem__foot"><span class="lh-price">${tidy(first(item, /<div class="menu-product-price">([^<]+)<\/div>/, 'dish price'))} kr.</span><span class="lh-link" aria-hidden="true">Se retten →</span></div></div></a>`);
  const own = CATEGORY_SEO[path];
  const description = own?.intro ?? first(page, /<div class="menu-category-description[^"]*">(.*?)<\/div>/, 'category description');
  return `<main id="lh-main" class="lh-wrap lh-menu">
${backLink(backTo[1], backTo[2])}
<div class="lh-mhead"><p class="lh-kicker">Menukort</p><h1 class="lh-serif">${own?.h1 ?? first(page, /<h1 class="menu-category-heading">([^<]+)<\/h1>/, 'category h1')}</h1>${description ? `<div class="lh-mlead lh-muted">${description}</div>` : ''}</div>
<div class="lh-mgrid">${cards.join('')}</div>
${own?.more?.html ?? ''}</main>`;
}

/** /dishes/<slug>: one dish with its recommendations. */
function dish(path: string, html: string) {
  const page = content(html, '<section class="product_hero-section');
  if (page.split('class="overview-wrapper w-condition-invisible"').length !== 3) sourceChanged('dish allergens are shown');
  const desktop = page.slice(page.indexOf('dish-desktop-only'));
  const order = /<a data-wf--button--variant="base" href="([^"]+)" class="button w-inline-block"><div>(BESTIL[^<]*)<\/div><\/a>/.exec(desktop) ?? sourceChanged('dish order link');
  const name = first(page, /<h1 class="heading-style-h1">([^<]+)<\/h1>/, 'dish h1');
  const price = DISH_PRICES[path.slice('/dishes/'.length)];
  const recommended = items(page, '<div role="listitem" class="swiper-slide recommend-item w-dyn-item">').map(item =>
    `<li class="lh-mrec">${image(imgTag(item, 'recommend-image'))}<span class="lh-serif">${tidy(first(item, /<div class="text-size-medium custom-text dishes-text-left">([^<]+)<\/div>/, 'recommended dish'))}</span></li>`);
  return `<main id="lh-main" class="lh-menu lh-mdish-page">
<section class="lh-wrap lh-mdish">
${image(imgTag(desktop, 'product_template-image'))}
<div class="lh-mdish__text">${backLink(first(desktop, /<div class="hamburger"><a href="([^"]+)"/, 'dish back link'), 'Tilbage til menukort')}
${tag(desktop.includes('<div class="menu-product-tag">') ? first(desktop, /<div class="menu-product-tag">([^<]+)<\/div>/, 'dish tag') : '')}<h1 class="lh-serif">${name}</h1>
<p class="lh-mlead">${first(page, /<div class="heading-style-h5 dishes-text-left dishes-body-normal">([^<]*)<\/div>/, 'dish lead')}</p>
<p class="lh-muted">${first(page, /<p class="text-size-regular text-color-primary dishes-text-left dishes-body-normal">([^<]*)<\/p>/, 'dish text')}</p>
${price ? `<p><span class="lh-price">${price} kr.</span></p>\n` : ''}<div class="lh-actions"><a class="lh-btn lh-btn--accent lh-btn--lg" href="${order[1]}" aria-label="Bestil ${name}">${order[2][0] + order[2].slice(1).toLowerCase()}</a></div></div>
</section>
<section class="lh-band lh-section" aria-labelledby="lh-rec-h"><div class="lh-wrap">
<div class="lh-head"><div><h2 id="lh-rec-h" class="lh-serif lh-h2">${first(page, /<h2 class="heading-style-h2 title-case dishes-text-left">([^<]+)<\/h2>/, 'recommend heading')}</h2>
<h3 class="lh-muted lh-mrec__sub">${first(page, /<h3 class="heading-style-h3 custom dishes-text-left">([^<]+)<\/h3>/, 'recommend subheading')}</h3></div></div>
<ul class="lh-mrecs">${recommended.join('')}</ul>
</div></section>
</main>`;
}

export const menuPages: LightGroup = {
  owns: path => path === '/pages/menukort' || path === '/menu' || /^\/(menu|dishes)\/[^/]+$/.test(path),
  main: (path, html) => path === '/pages/menukort' ? overview(html) : path === '/menu' ? fullMenu(html)
    : path.startsWith('/menu/') ? category(path, html) : dish(path, html),
};
