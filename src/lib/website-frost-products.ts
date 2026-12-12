// Halal Sucuk and Kebab frost pizzas on www.esmeraldapizza.dk. Their product pages are built at
// response time from the pinned Pepperoni page, /produkter gets their cards, and all four frost
// pizzas show the same kind of pack photo; the pinned payload is unchanged. Facts come from the product data sheets (Esmeralda_Produktdatablad_Sucuk/Kebab.pdf).
// Images are served from preview/esmeralda/frost (see web-design-preview-server.ts).
export const FROST_SOURCE = '/produkter/halal-pepperoni-frostpizza';
const ORIGIN = 'https://www.esmeraldapizza.dk';
type Pizza = { slug: string; name: string; excerpt: string; intro: string; topping: string; toppings: string[]; why: string; weight: string; related: string };
const PIZZAS: Pizza[] = [
  { slug: 'halal-sucuk-frostpizza', name: 'Sucuk', weight: '350 g', related: 'halal-kebab-frostpizza',
    excerpt: 'Tomatsauce, mozzarella og halal sucuk – hvidløgspølse af kylling og oksekød.',
    intro: 'kombinerer tomatsauce og mozzarella med halal sucuk, den krydrede hvidløgspølse af kylling og oksekød.',
    topping: 'halal sucuk, en krydret hvidløgspølse lavet af kylling og oksekød',
    toppings: ['Halal sucuk (hvidløgspølse af kylling og oksekød)'],
    why: 'Sucuk er en klassiker i det tyrkiske køkken. Hos os kommer den på en sprød stenovnsbund med tomatsauce og mozzarella.' },
  { slug: 'halal-kebab-frostpizza', name: 'Kebab', weight: '360 g', related: 'halal-sucuk-frostpizza',
    excerpt: 'Tomatsauce, mozzarella og smagfuld halal oksekebab.',
    intro: 'kombinerer tomatsauce og mozzarella med krydret halal oksekebab.',
    topping: 'krydret halal oksekebab',
    toppings: ['Halal oksekebab'],
    why: 'Kebabpizza er en af de mest elskede pizzaer. Nu kan du få den 100 % halal, stenovnsbagt og klar i din fryser.' },
];
export const FROST_PAGES: Readonly<Record<string, Pizza>> = Object.fromEntries(PIZZAS.map(p => [`/produkter/${p.slug}`, p]));
// The pinned Pepperoni and Kylling photos, replaced by pack photos matching Sucuk and Kebab.
const OLD_IMAGES: [string, string][] = [['/_assets/1d619fe8e9187d8e424d8748.webp', 'halal-pepperoni-frostpizza'], ['/_assets/ee644668d34abc0a9ca173c9.webp', 'halal-kylling-frostpizza']];
const SLUGS = [...OLD_IMAGES.map(([, slug]) => slug), ...PIZZAS.map(p => p.slug)];
// The /produkter hero: the four pack photos composed into one image (replaces the pinned Pepperoni + Kylling hero).
const HERO = 'produkter-hero';
export const FROST_IMAGES: Readonly<Record<string, string>> = Object.fromEntries([...SLUGS, HERO].map(name => [`/_frost/${name}.webp`, `${name}.webp`]));
export const FROST_URLS = Object.keys(FROST_PAGES).map(path => ORIGIN + path);
/** Routes whose served HTML frostPage changes: the overview and all four product pages. */
export const FROST_ROUTES: ReadonlySet<string> = new Set(['/produkter', ...SLUGS.map(slug => `/produkter/${slug}`)]);

/** Replaces every occurrence of `from`, which must occur exactly `count` times. */
function swap(html: string, from: string, to: string, count = 1) {
  const parts = html.split(from);
  if (parts.length - 1 !== count) throw new Error(`Frost product source changed: "${from.slice(0, 60)}"`);
  return parts.join(to);
}
const title = (p: Pizza) => `Halal ${p.name} Frostpizza`;

/** Served HTML for a FROST_ROUTES path; `html` is the pinned page (for Sucuk and Kebab, FROST_SOURCE). */
export function frostPage(path: string, html: string) {
  if (Object.hasOwn(FROST_PAGES, path)) html = frostProductPage(path, html);
  else if (path === '/produkter') html = insertFrostProducts(html);
  for (const [from, slug] of OLD_IMAGES) html = html.split(from).join(`/_frost/${slug}.webp`);
  return html;
}

function frostProductPage(path: string, pepperoni: string) {
  const p = FROST_PAGES[path];
  const related = PIZZAS.find(x => x.slug === p.related)!;
  let html = swap(pepperoni, 'halal-pepperoni-frostpizza', p.slug, 2);
  html = swap(html, '/_assets/1d619fe8e9187d8e424d8748.webp', `/_frost/${p.slug}.webp`, 3);
  html = swap(html, 'Sprød pizzabund, tomatsauce, mozzarella og smagfuld halal pepperoni.', `Sprød stenovnsbund, ${p.excerpt.charAt(0).toLowerCase()}${p.excerpt.slice(1)}`, 3);
  html = swap(html, 'Halal Pepperoni Frostpizza', title(p), 6);
  html = swap(html, '>Halal Pepperoni Pizza</h2>', `>Halal ${p.name} Pizza</h2>`);
  html = swap(html, '</strong> er udviklet med udgangspunkt i vores pizzaer fra restauranten og produceret i Danmark.</p>', `</strong> ${p.intro}</p><p>Den er udviklet med udgangspunkt i vores pizzaer fra restauranten og produceret i Danmark.</p>`);
  html = swap(html, 'Pizzaen toppes med tomatsauce, mozzarella og halal pepperoni lavet med kylling og oksekød.', `Pizzaen toppes med tomatsauce, mozzarella og ${p.topping}.`);
  html = swap(html, '<li>Halal pepperoni med kylling og oksekød</li>', p.toppings.map(t => `<li>${t}</li>`).join(''));
  html = swap(html, '<li><strong>Dybfrost</strong></li></ul>', `<li><strong>Dybfrost</strong></li><li><strong>26 cm · ${p.weight}</strong></li></ul>`);
  html = swap(html, '<p><strong>Almindelig ovn:</strong><br>220 °C i ca. 10-12 minutter.</p><p><strong>Varmluft:</strong><br>200 °C i ca. 9-11 minutter.</p>', '<p><strong>Forvarmet ovn, 220 °C:</strong><br>ca. 9-11 minutter.</p><p><strong>Forvarmet ovn, 200 °C:</strong><br>ca. 8-10 minutter.</p>');
  html = swap(html, '<h2>Derfor Esmeralda Pepperoni</h2>', `<h2>Derfor Esmeralda ${p.name}</h2><p>${p.why}</p>`);
  html = swap(html, 'Find vores Pepperoni Frostpizza', `Find vores ${p.name} Frostpizza`);
  html = swap(html, '<a data-fmcg-bind="related-link" href="/produkter/halal-kylling-frostpizza" class="fmcg-related-link">Prøv også vores Halal Kylling Frostpizza</a>', `<a data-fmcg-bind="related-link" href="/produkter/${related.slug}" class="fmcg-related-link">Prøv også vores ${title(related)}</a>`);
  return html;
}

/** /produkter: shows all four pizzas in the hero, names the four varieties and lists the Sucuk and Kebab cards after Pepperoni. */
function insertFrostProducts(html: string) {
  html = swap(html, '<img src="/_assets/d52e8d371c3dc2422e85a6c0.webp" loading="lazy" alt="Esmeralda produkter"', `<img src="/_frost/${HERO}.webp" loading="lazy" alt="Esmeralda halal frostpizza: Kylling, Pepperoni, Sucuk og Kebab"`);
  html = swap(html, '</strong> i Pepperoni og Kylling samt', '</strong> i fire varianter – Kylling, Pepperoni, Sucuk og Kebab – samt');
  html = swap(html, 'halal frostpizza med pepperoni og kylling samt tiramisu', 'halal frostpizza med kylling, pepperoni, sucuk og kebab samt tiramisu');
  const cards = PIZZAS.map(p => `<div role="listitem" class="w-dyn-item"><a href="/produkter/${p.slug}" data-wf-mark="product-card-link" class="fmcg-product-card w-inline-block"><div data-wf-mark="product-card-image-slot" class="fmcg-product-card-image"><img src="/_frost/${p.slug}.webp" loading="lazy" alt="Esmeralda ${title(p)}" class="fmcg-product-image"/></div><div class="fmcg-product-card-content"><h3 data-wf-mark="product-card-title" class="heading-style-h3 fmcg-product-card-title">${title(p)}</h3><p data-wf-mark="product-card-excerpt" class="text-size-regular fmcg-product-card-excerpt">${p.excerpt}</p><span class="contact-sunset-kicker fmcg-product-card-action">SE PRODUKT →</span></div></a></div>`).join('');
  const end = '</div></div><div class="fmcg-product-auto-grid-helper">';
  return swap(html, end, cards + end);
}
