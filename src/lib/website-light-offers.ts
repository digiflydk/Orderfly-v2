// Offer landing pages on www.esmeraldapizza.dk that have no pinned page of their own: /3-retters-menu and
// /pizza-pazza. Each is served from the pinned /weekendbrunch page (OFFER_SOURCE): offerPage gives it the
// page's own SEO head (title, description, Open Graph, canonical, breadcrumb and FAQ structured data), and the
// light design (offerPages, one of LIGHT_GROUPS) builds its <main>. The homepage hero shows Pizza Pazza on
// Monday and Tuesday and the three-course menu on the other days (homeOffer).
import type { LightGroup } from '@/lib/website-light-design';
import { sourceChanged } from '@/lib/website-light-shared';

export const OFFER_SOURCE = '/weekendbrunch';
const ORIGIN = 'https://www.esmeraldapizza.dk';
const ORDER = 'https://esmeralda.dully.io/';
const PEPPERONI = '/_assets/71613501937b5dd498db67f8.avif';
const PAZZA = '/_campaign/pizza-pazza.webp'; // WebP share image: social previews do not render AVIF
const THREE_COURSES = '/_campaign/3-retter-hero.webp';

type Offer = { title: string; description: string; image: string; name: string; faq: [string, string][]; main: string };

const faqSection = (faq: [string, string][]) => `<section class="lh-page lh-info" aria-labelledby="lh-faq-h">
<h2 id="lh-faq-h" class="lh-serif lh-h2">Spørgsmål og svar</h2>
<div class="lh-faq">${faq.map(([q, a]) => `
<details class="lh-faq__item"><summary><h3>${q}</h3></summary><div class="lh-faq__a"><p>${a}</p></div></details>`).join('')}
</div></section>`;
const details = (rows: [string, string][]) => `<dl class="lh-details">${rows.map(([label, value]) => `<div><dt class="lh-kicker">${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`;
const visit = (title: string, text: string, actions: string) => `<section class="lh-sand lh-section" aria-labelledby="lh-book-h"><div class="lh-wrap lh-split">
<div class="lh-split__text"><h2 id="lh-book-h" class="lh-serif lh-h2">${title}</h2><p class="lh-muted">${text}</p>
<div class="lh-actions">${actions}</div></div>`;

const threeFaq: [string, string][] = [
  ['Hvad koster 3-retters menuen?', '149 kr. pr. person med stenovnspizza eller pasta som hovedret og 199 kr. pr. person med entrecote, pommes frites og sauce.'],
  ['Hvornår kan jeg få 3-retters menuen?', 'Alle dage fra kl. 15.00 i restauranten på Albaniensgade 6. Det sidste bord kan bookes kl. 21.00.'],
  ['Skal jeg booke bord?', 'Ja. 3-retters menuen serveres kun i restauranten ved bordbooking. Book bord online eller ring på 32 50 50 40.'],
  ['Kan jeg få 3-retters menuen som takeaway?', 'Nej, 3-retters menuen serveres kun i restauranten. Resten af menukortet kan du bestille til afhentning eller levering.'],
  ['Er maden halal?', 'Ja, alt kød hos Esmeralda er halal.'],
];
const threeCourses: Offer = {
  title: '3 retters menu på Amager fra 149 kr. | Esmeralda Pizza &amp; Restaurant',
  description: 'Forret, stenovnspizza eller pasta og hjemmelavet tiramisu fra 149 kr. pr. person. Alle dage fra kl. 15 hos Esmeralda på Albaniensgade 6, Amager. Book bord online.',
  image: THREE_COURSES, name: '3 retters menu', faq: threeFaq,
  main: `<main id="lh-main">
<section class="lh-wrap lh-hero">
<div class="lh-hero__text">
<p class="lh-kicker">Alle dage fra kl. 15 · Kun ved bordbooking</p>
<h1 class="lh-serif">3 retters menu på Amager fra 149 kr.</h1>
<p class="lh-hero__lead">Forret, hovedret og dessert hos Esmeralda Pizza &amp; Restaurant på Albaniensgade 6, lige ved Lergravsparken.</p>
<p class="lh-muted">Start med bruschetta eller tomatsuppe, vælg en stenovnspizza eller pasta fra menukortet, og slut af med vores hjemmelavede tiramisu. Du vælger mellem to menuer:</p>
<div class="lh-choices"><div class="lh-offer"><p class="lh-kicker">Med pizza eller pasta</p><p class="lh-offer__price lh-serif">149 kr.</p><p class="lh-muted">pr. person</p></div>
<div class="lh-offer lh-offer--accent"><p class="lh-kicker">Med entrecote</p><p class="lh-offer__price lh-serif">199 kr.</p><p class="lh-muted">pr. person · med pommes frites og sauce</p></div></div>
<p class="lh-muted">Kun i restauranten ved bordbooking · Alt er halal</p>
<div class="lh-actions"><a class="lh-btn lh-btn--accent lh-btn--lg" href="/bordbooking">Book bord</a><a class="lh-btn lh-btn--lg" href="/pages/menukort">Se menukortet</a></div>
</div>
<div class="lh-hero__media"><img src="${THREE_COURSES}" alt="3 retters menu hos Esmeralda: tomatsuppe, stenovnspizza, pasta og hjemmelavet tiramisu" width="1200" height="900" fetchpriority="high"></div>
</section>
<section class="lh-band lh-section" aria-labelledby="lh-plate-h"><div class="lh-wrap">
<div class="lh-head"><div><h2 id="lh-plate-h" class="lh-serif lh-h2">Sådan ser menuen ud</h2><p class="lh-muted">Tre retter, som du selv sammensætter ved bordet.</p></div></div>
<div class="lh-facts">
<article class="lh-fact lh-rich"><p class="lh-fact__no">01</p><h3 class="lh-serif">Forret</h3><p class="lh-muted">Vælg en af de to forretter.</p><ul><li><a href="/dishes/37-bruschetta-2-stk-v">Bruschetta</a>: to sprøde, grillede brød med marinerede cherrytomater og frisk mozzarella</li><li>Tomatsuppe</li></ul></article>
<article class="lh-fact lh-rich"><p class="lh-fact__no">02</p><h3 class="lh-serif">Hovedret</h3><p class="lh-muted">Vælg mellem to menuer.</p><p><strong>Menu 149 kr.:</strong> alle pizzaer og pastaretter fra menukortet</p><ul><li><a href="/menu/pizza">Stenovnspizza</a> bagt i vores gas-stenovn, fx Pepperoni eller Pollo Speciale</li><li><a href="/menu/pasta">Pasta</a>, fx Spaghetti alla Carbonara eller Penne al Pollo</li></ul><p class="lh-pick"><strong>Menu 199 kr.:</strong> entrecote med pommes frites og sauce</p></article>
<article class="lh-fact lh-rich"><p class="lh-fact__no">03</p><h3 class="lh-serif">Dessert</h3><p class="lh-muted">En klassisk italiensk afslutning.</p><ul><li><a href="/dishes/hjemmelavet-tiramisu">Hjemmelavet tiramisu</a> med cremet fyld og kakao</li></ul></article>
</div></div></section>
${visit('Book bord til 3 retter', 'Menuen serveres kun i restauranten, så husk at booke bord. Det sidste bord kan bookes kl. 21.00. Er I 9 eller flere, så ring til os på 32 50 50 40.', '<a class="lh-btn lh-btn--accent lh-btn--lg" href="/bordbooking">Book bord</a><a class="lh-btn lh-btn--lg" href="tel:+4532505040">Ring 32 50 50 40</a>')}
${details([['Hvornår', 'Alle dage fra kl. 15.00'], ['Menu med pizza eller pasta', '149 kr. pr. person'], ['Menu med entrecote', '199 kr. pr. person'], ['Hvor', '<a href="https://maps.app.goo.gl/yxacD5cSYV6m3xm67">Albaniensgade 6, 2300 København S</a>'], ['Halal', 'Alt kød er halal']])}
</div></section>
${faqSection(threeFaq)}
</main>`,
};

const PIZZAS: [string, string, string][] = [
  ['1. Margherita (V)', 'Tomatsauce og mozzarella.', '/dishes/1-margherita-v'],
  ['2. Italiana', 'Tomatsauce, mozzarella, oregano, kødsauce og løg.', '/dishes/italiana'],
  ['3. Hawaii', 'Tomatsauce, mozzarella, oregano, kalveskinke og ananas.', '/dishes/3-hawaii'],
  ['4. Pepperoni', 'Tomatsauce, mozzarella, oregano og pepperoni.', '/dishes/4-pepperoni'],
  ['5. Romana', 'Tomatsauce, mozzarella, oregano, kalveskinke, pepperoni og kalkunbacon.', '/dishes/5-romana'],
  ['9. Pollo Speciale', 'Tomatsauce, mozzarella, oregano, stegt kyllingebryst, rucola og pesto.', '/dishes/9-pollo-speciale'],
];
const pazzaFaq: [string, string][] = [
  ['Hvilke pizzaer er med i Pizza Pazza?', 'Pizza nr. 1 Margherita, nr. 2 Italiana, nr. 3 Hawaii, nr. 4 Pepperoni, nr. 5 Romana og nr. 9 Pollo Speciale koster 59 kr. hver tirsdag.'],
  ['Hvornår gælder Pizza Pazza?', 'Hver tirsdag. Vi har åbent kl. 11.00–22.00.'],
  ['Kan jeg få Pizza Pazza leveret?', 'Nej. Tilbuddet gælder, når du henter selv, og når du spiser i restauranten. Det gælder ikke ved levering.'],
  ['Hvor ligger Esmeralda?', 'Albaniensgade 6, 2300 København S på Amager, lige ved Lergravsparken.'],
];
const pizzaPazza: Offer = {
  title: 'Pizza Pazza: pizza til 59 kr. hver tirsdag på Amager | Esmeralda',
  description: 'Hver tirsdag koster seks populære stenovnspizzaer kun 59 kr. hos Esmeralda på Albaniensgade 6, Amager. Gælder ved afhentning og i restauranten.',
  image: PAZZA, name: 'Pizza Pazza', faq: pazzaFaq,
  main: `<main id="lh-main">
<section class="lh-wrap lh-hero">
<div class="lh-hero__text">
<p class="lh-kicker">Tirsdagstilbud · Afhentning og i restauranten</p>
<h1 class="lh-serif">Pizza Pazza: pizza til 59 kr. hver tirsdag</h1>
<p class="lh-hero__lead">Hver tirsdag koster seks af vores mest populære stenovnspizzaer kun 59 kr.</p>
<p class="lh-muted">Pizzaerne bages i vores gas-stenovn på Albaniensgade 6 på Amager. Hent din pizza selv, eller spis den i restauranten.</p>
<div class="lh-offer"><p class="lh-kicker">Hver tirsdag</p><p class="lh-offer__price lh-serif">59 kr. pr. pizza</p><p class="lh-muted">Pizza nr. 1, 2, 3, 4, 5 og 9 · Gælder ikke ved levering</p></div>
<div class="lh-actions"><a class="lh-btn lh-btn--accent lh-btn--lg" href="${ORDER}">Bestil til afhentning</a><a class="lh-btn lh-btn--lg" href="/bordbooking">Book bord</a></div>
</div>
<div class="lh-hero__media"><img src="${PAZZA}" alt="Stenovnspizza Pepperoni, en af pizzaerne i Pizza Pazza" width="1200" height="675" fetchpriority="high"></div>
</section>
<section class="lh-band lh-section" aria-labelledby="lh-pizzas-h"><div class="lh-wrap">
<div class="lh-head"><div><h2 id="lh-pizzas-h" class="lh-serif lh-h2">Pizzaerne til 59 kr.</h2><p class="lh-muted">Disse seks pizzaer koster 59 kr. hver tirsdag.</p></div><a class="lh-link" href="/menu/pizza">Se alle pizzaer</a></div>
<div class="lh-facts">${PIZZAS.map(([name, text, href]) => `
<article class="lh-fact"><h3 class="lh-serif"><a href="${href}">${name}</a></h3><p class="lh-muted">${text}</p><p><span class="lh-price">59 kr.</span></p></article>`).join('')}
</div></div></section>
${visit('Sådan får du Pizza Pazza', 'Bestil til afhentning, eller book bord og spis i restauranten. Tilbuddet gælder ikke ved levering.', `<a class="lh-btn lh-btn--accent lh-btn--lg" href="${ORDER}">Bestil til afhentning</a><a class="lh-btn lh-btn--lg" href="/bordbooking">Book bord</a>`)}
${details([['Hvornår', 'Hver tirsdag'], ['Pris', '59 kr. pr. pizza'], ['Gælder', 'Afhentning og i restauranten'], ['Hvor', '<a href="https://maps.app.goo.gl/yxacD5cSYV6m3xm67">Albaniensgade 6, 2300 København S</a>']])}
</div></section>
${faqSection(pazzaFaq)}
</main>`,
};

export const OFFER_PAGES: Readonly<Record<string, Offer>> = { '/3-retters-menu': threeCourses, '/pizza-pazza': pizzaPazza };
export const OFFER_URLS = Object.keys(OFFER_PAGES).map(path => ORIGIN + path);

/** Replaces the one match of `re` in the head with `to`; a changed source throws. */
function once(head: string, re: RegExp, to: string) {
  if (head.match(new RegExp(re.source, 'g'))?.length !== 1) sourceChanged(`offer head ${re.source.slice(0, 40)}`);
  return head.replace(re, to);
}
const meta = (attr: string, value: string) => `<meta content="${value}" ${attr}/>`;

/** The pinned /weekendbrunch page with the SEO head of the offer page at `path`. */
export function offerPage(path: string, html: string) {
  const offer = OFFER_PAGES[path], at = html.indexOf('</head>');
  const graph = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Forside', item: ORIGIN + '/' },
      { '@type': 'ListItem', position: 2, name: offer.name, item: ORIGIN + path }] },
    { '@type': 'FAQPage', mainEntity: offer.faq.map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } })) }] };
  const title = offer.title.replace(/ \|.*/, ''), image = ORIGIN + offer.image;
  if (/og:image|twitter:image/.test(html.slice(0, at))) sourceChanged('offer head already has a share image');
  let head = once(html.slice(0, at), /<title>[^<]*<\/title>/, `<title>${offer.title}</title>`);
  head = once(head, /<meta content="[^"]*" name="description"\/>/, meta('name="description"', offer.description));
  for (const prefix of ['property="og:', 'name="twitter:']) {
    head = once(head, new RegExp(`<meta content="[^"]*" ${prefix}title"/>`), meta(`${prefix}title"`, title));
    head = once(head, new RegExp(`<meta content="[^"]*" ${prefix}description"/>`), meta(`${prefix}description"`, offer.description) + meta(`${prefix}image"`, image));
  }
  head = once(head, /<link href="[^"]*" rel="canonical"\/>/, `<link href="${ORIGIN + path}" rel="canonical"/><script type="application/ld+json">${JSON.stringify(graph)}</script>`);
  return head + html.slice(at);
}

export const offerPages: LightGroup = { owns: path => Object.hasOwn(OFFER_PAGES, path), main: path => OFFER_PAGES[path].main };

/** The homepage hero offer: Pizza Pazza on Monday and Tuesday (Copenhagen time), the three-course menu otherwise. */
export function homeOffer(now: Date) {
  const day = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Copenhagen', weekday: 'short' }).format(now);
  return day === 'Mon' || day === 'Tue'
    ? `<div class="lh-hero__media"><img src="${PEPPERONI}" alt="Stenovnspizza Pepperoni fra Esmeralda" width="1200" height="675" fetchpriority="high">
<a class="lh-badge" href="/pizza-pazza"><small>Hver tirsdag · Pizza nr. 1–5 og 9</small><strong>Pizza Pazza 59 kr.</strong></a></div>`
    : `<div class="lh-hero__media"><img src="${THREE_COURSES}" alt="3 retters menu hos Esmeralda: tomatsuppe, stenovnspizza, pasta og hjemmelavet tiramisu" width="1200" height="900" fetchpriority="high">
<a class="lh-badge" href="/3-retters-menu"><small>Alle dage fra kl. 15</small><strong>3 retter fra 149 kr.</strong></a></div>`;
}
