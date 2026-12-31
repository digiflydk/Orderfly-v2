// Search engine head and facts for the light pages (docs/website-seo-meta.md). lightPage runs seoSource on the
// pinned page before it builds the light one, so the pinned payload stays unchanged. A changed head throws.
import { sourceChanged, faqSection } from '@/lib/website-light-shared';

const ORIGIN = 'https://www.esmeraldapizza.dk';

/** Dish prices in kr., as on the pinned menu pages apart from MENU_PRICE_CHANGES (tests/unit/website-light-seo.cjs compares them). */
export const DISH_PRICES: Readonly<Record<string, number>> = {
  '43-entrecote': 219, '44-kyllingefilet-2-stk': 189, '45-oksemorbrad': 249, '46-black-angus-steak': 259, 'rodspaettefilet': 119, 'nuggets-6-stk': 69,
  'fiskefilet': 75, '38-crispy-fried-chicken-burger': 99, '39-esmeralda-burger': 99, '40-hot-n-spicy': 99, '41-steak-burger': 139,
  'hjemmelavet-tiramisu': 65, '50-nutella-pizza': 115, 'nutella-pizza-2-skiver': 65, 'hjemmelavet-tiramisu-2-stk': 110,
  'kildevand-0-5-l-kildevand-0-5-l': 25, 'coca-cola-0-5-l': 30, 'pepsi-max-0-5-l': 30, 'faxe-kondi-0-5-l': 30, 'coca-cola-1-5-l': 40,
  'faxe-kondi-1-5-l': 40, 'pepsi-max-1-5-l': 40, 'fanta-1-5-l': 40, 'pepsi-max-0-33-l': 20, 'faxe-kondi-0-33-l': 20,
  'galvanina-bio-lemonade-0-36-l': 39, 'galvanina-bio-fersken-0-36-l': 39, 'galvanina-bio-ingefaer-0-36-l': 39, 'galvanina-bio-gassoa-0-36-l': 39,
  'galvanina-bio-cola-zero-0-36-l': 39, 'mayo': 10, 'chili-mayo': 10, 'remoulade': 10, 'ketchup': 10, 'chilibaeger': 10, 'hvidlogsbaeger': 10,
  '36-zuppa-del-giorno': 79, '37-bruschetta-2-stk-v': 65, '21-penne-al-pollo': 115, '23-penne-al-filetto': 135, '24-spaghetti-alla-bolognese': 89,
  '25-spaghetti-alla-carbonara': 115, '26-pasta-vegetar-v': 95, '27-lasagna-bolognese': 99, '28-spaghetti-con-gamberoni': 115,
  '29-tortellini-gratinati-col-polle': 105, '30-fettuccine-ai-funghi-misti-e-tartuffo': 119, '1-margherita-v': 79, 'italiana': 95, '3-hawaii': 95,
  '4-pepperoni': 95, '5-romana': 105, '6-da-vinci': 105, '7-rocco': 105, '8-salat-pizza': 105, '9-pollo-speciale': 105,
  '10-margherita-speciale-v': 105, '11-formaggi-speciale-v': 109, '12-montanara-speciale': 109, '13-ortalana': 109, '14-vegetariana-v': 109,
  '15-pastrami-speciale': 113, '16-gorgonzola': 113, '17-diavola': 113, '18-esmeralda-speciale': 113, '19-capricciosa': 109,
  '31-insalata-caesar': 159, '32-pasta-salat': 99, '33-insalata-greca': 99, 'pommes-frites': 35, 'parmesan-baeger': 12,
  '34-husets-sandwich': 110, '35-kylling-og-bacon': 110,
};

/** Dishes whose pinned price on a menu page is outdated: the name there, the pinned price, the dish and how often it is shown. */
export const MENU_PRICE_CHANGES: Readonly<Record<string, readonly (readonly [name: string, from: number, slug: string, count: number])[]>> = {
  '/menu': [['2. Stenovnspizza Italiana', 99, 'italiana', 2], ['3. Stenovnspizza Hawaii', 99, '3-hawaii', 2], ['4. Stenovnspizza Pepperoni', 99, '4-pepperoni', 2],
    ['"name": "Steak Burger"', 159, '41-steak-burger', 1]],
  '/menu/pizza': [['2. Stenovnspizza Italiana', 99, 'italiana', 1], ['3. Stenovnspizza Hawaii', 99, '3-hawaii', 1], ['4. Stenovnspizza Pepperoni', 99, '4-pepperoni', 1]],
};

/** Drinks and dips: they stay on the menu, but their near-empty pages are kept out of search engines and the sitemap. */
export const NOINDEX_PATHS: ReadonlySet<string> = new Set([
  'kildevand-0-5-l-kildevand-0-5-l', 'coca-cola-0-5-l', 'pepsi-max-0-5-l', 'faxe-kondi-0-5-l', 'coca-cola-1-5-l', 'faxe-kondi-1-5-l',
  'pepsi-max-1-5-l', 'fanta-1-5-l', 'pepsi-max-0-33-l', 'faxe-kondi-0-33-l', 'galvanina-bio-lemonade-0-36-l', 'galvanina-bio-fersken-0-36-l',
  'galvanina-bio-ingefaer-0-36-l', 'galvanina-bio-gassoa-0-36-l', 'galvanina-bio-cola-zero-0-36-l',
  'mayo', 'chili-mayo', 'remoulade', 'ketchup', 'chilibaeger', 'hvidlogsbaeger', 'parmesan-baeger',
].map(slug => `/dishes/${slug}`));

type Seo = { title: string; description: string };
const PAGE_SEO: Readonly<Record<string, Seo>> = {
  '/': {
    title: 'Pizza på Amager | Italiensk restaurant &amp; takeaway | Esmeralda',
    description: 'Stenovnspizza, pasta, burgere og steaks hos Esmeralda på Albaniensgade 6, Amager. Alt kød er halal. Bestil takeaway og levering, eller book bord online.',
  },
  '/ramadan': {
    title: 'Ramadan 2027 på Amager | Halal restaurant | Esmeralda',
    description: 'Menuerne til ramadan 2027 er på vej hos Esmeralda på Albaniensgade 6, Amager. Alt kød er 100 % halal. Se menukortet, eller book bord online.',
  },
  '/weekendbrunch': {
    title: 'Weekendbrunch holder pause | Esmeralda Pizza Amager',
    description: 'Weekendbrunchen hos Esmeralda på Amager holder pause i øjeblikket. Se menukortet med pizza, pasta, burgere og steaks, eller book bord online.',
  },
};

const PASTA_MORE = `<section class="lh-section" aria-labelledby="lh-pasta-h"><div class="lh-split">
<div class="lh-split__text"><h2 id="lh-pasta-h" class="lh-serif lh-h2">Hvilken pasta skal du vælge?</h2>
<div class="lh-rich"><ul>
<li><b>Med kødsauce:</b> <a href="/dishes/24-spaghetti-alla-bolognese">Spaghetti alla Bolognese</a> og <a href="/dishes/27-lasagna-bolognese">Lasagna Bolognese</a></li>
<li><b>Cremet:</b> <a href="/dishes/25-spaghetti-alla-carbonara">Carbonara</a> med kalkunbacon, æg og parmesan, eller <a href="/dishes/21-penne-al-pollo">Penne al Pollo</a> med kylling og tomatflødesauce</li>
<li><b>Med oksemørbrad:</b> <a href="/dishes/23-penne-al-filetto">Penne al Filetto</a> i flødepaprikasauce</li>
<li><b>Med trøffel:</b> <a href="/dishes/30-fettuccine-ai-funghi-misti-e-tartuffo">Fettuccine ai Funghi</a> med svampe, trøffelsauce og oksekød eller kylling</li>
<li><b>Med tigerrejer:</b> <a href="/dishes/28-spaghetti-con-gamberoni">Spaghetti con Gamberoni</a> med chili, hvidløg og basilikum</li>
<li><b>Gratineret:</b> <a href="/dishes/29-tortellini-gratinati-col-polle">Tortellini</a> med spinat, ricotta og mozzarella</li>
<li><b>Vegetarisk:</b> <a href="/dishes/26-pasta-vegetar-v">Pasta Vegetar</a> med grøntsager og tomatsauce</li>
</ul></div></div>
<div class="lh-hero__media"><img src="/_campaign/pasta.webp" alt="Penne med tomatflødesauce og frisk basilikum hos Esmeralda på Amager" loading="lazy" width="1200" height="800"></div>
</div></section>
${faqSection([
  ['Hvad koster pasta hos Esmeralda?', 'Pastaretterne koster fra 89 kr. for Spaghetti alla Bolognese til 135 kr. for Penne al Filetto med oksemørbrad.'],
  ['Kan jeg få pasta som takeaway eller leveret?', 'Ja. Bestil online, og hent pastaen på Albaniensgade 6, eller få den leveret på Amager.'],
  ['Har I vegetarisk pasta?', 'Ja, Pasta Vegetar med broccoli, blomkål, peberfrugt, gulerødder, cherrytomater og tomatsauce.'],
  ['Er pastaretterne halal?', 'Ja, alt kød hos Esmeralda er halal. I carbonara bruger vi kalkunbacon.'],
])}`;

/** Category pages with their own search text: head, H1, the introduction above the dishes and more below them. */
export const CATEGORY_SEO: Readonly<Record<string, Seo & { h1: string; intro: string; more?: string }>> = {
  '/menu/pizza': {
    title: 'Stenovnspizza på Amager | 19 pizzaer fra 79 kr. | Esmeralda',
    description: '19 stenovnspizzaer fra 79 kr. hos Esmeralda på Albaniensgade 6, Amager. Alt kød er halal. Hent selv, få leveret på Amager, eller book bord.',
    h1: 'Stenovnspizza på Amager',
    intro: '<p>Vores dej langtidshæves, og pizzaerne bages i gas-stenovn på Albaniensgade 6, lige ved Lergravsparken. Vælg mellem 19 pizzaer, fra en klassisk Margherita til Montanara Speciale med svampe og trøffelsauce. Alt kød er halal, og alle pizzaer kan fås med <a href="/glutenfri-pizza-amager">glutenfri bund</a> for 30 kr. ekstra.</p><p>Hent selv, få pizzaen leveret på Amager, eller <a href="/bordbooking">book bord</a> i restauranten. Hver tirsdag koster seks af pizzaerne 59 kr. med <a href="/pizza-pazza">Pizza Pazza</a>.</p>',
  },
  '/menu/pasta': {
    title: 'Pasta på Amager | Italienske pastaretter fra 89 kr. | Esmeralda',
    description: 'Ni italienske pastaretter fra 89 kr. hos Esmeralda på Albaniensgade 6, Amager: carbonara, bolognese, lasagne og flere. Takeaway, levering eller book bord.',
    h1: 'Pasta på Amager',
    intro: '<p>Ni italienske pastaretter fra køkkenet på Albaniensgade 6: Spaghetti alla Carbonara med kalkunbacon, Bolognese med hjemmelavet kødsauce, lasagne, tortellini og fettuccine med trøffelsauce. Alt kød er halal, og retterne serveres med hjemmebagt brød.</p><p>Bestil pasta som <a href="/takeaway-amager">takeaway eller levering på Amager</a>, eller <a href="/bordbooking">book bord</a>. Pasta kan også være hovedret i vores <a href="/3-retters-menu">3-retters menu</a>.</p>',
    more: PASTA_MORE,
  },
  '/menu/burger': {
    title: 'Halal burger på Amager | Burgere fra 99 kr. | Esmeralda',
    description: 'Burgere med oksekød, oksemørbrad og sprød kylling fra 99 kr. hos Esmeralda på Albaniensgade 6, Amager. Alt kød er halal. Bestil online eller book bord.',
    h1: 'Burgere på Amager',
    intro: '<p>Fire hjemmelavede burgere med oksekød, oksemørbrad eller sprød kylling. Alt kød er halal. Bestil burgere som takeaway, få dem leveret på Amager, eller <a href="/bordbooking">book bord</a> på Albaniensgade 6.</p>',
  },
  '/menu/a-la-carte': {
    title: 'Halal steak på Amager | Entrecote og Black Angus | Esmeralda',
    description: 'Entrecote, oksemørbrad og Black Angus steak hos Esmeralda på Albaniensgade 6, Amager. Alt kød er halal. Se priserne, og book bord online.',
    h1: 'Steaks og a la carte på Amager',
    intro: '<p>Entrecote grillet på lavagrill, oksemørbrad, Black Angus steak, kyllingefilet og rødspættefilet. Alt kød er halal. <a href="/bordbooking">Book bord</a> på Albaniensgade 6, lige ved Lergravsparken, eller bestil med hjem.</p>',
  },
};

/** Replaces the one match of `re` in `html`; a changed source throws. */
function once(html: string, re: RegExp, to: string) {
  if (html.match(new RegExp(re.source, 'g'))?.length !== 1) sourceChanged(`seo head ${re.source.slice(0, 50)}`);
  return html.replace(re, () => to);
}
/** Sets the title and description; Open Graph and Twitter copies follow where the pinned head has them. */
function setSeo(head: string, { title, description }: Seo) {
  head = once(head, /<title>[^<]*<\/title>/, `<title>${title}</title>`);
  head = once(head, /<meta [^>]*\bname="description"[^>]*>/, `<meta content="${description}" name="description"/>`);
  return head.replace(/<meta [^>]*\b((?:property="og|name="twitter):(title|description)")[^>]*>/g,
    (_, attr, field) => `<meta content="${field === 'title' ? title : description}" ${attr}/>`);
}
const jsonLd = (data: object) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
const LD_SCRIPT = /<script type="application\/ld\+json">[\s\S]*?<\/script>/;

/** Outdated facts in the pinned structured data: the wrong Google Maps profile, old order and booking links, old prices. */
const OUTDATED_FACTS: Readonly<Record<string, readonly (readonly [from: string, to: string])[]>> = {
  '/om-esmeralda-pizza': [
    ['maps?cid=15944159392771879762', 'maps?cid=16377112298739895398'],
    ['https://order.site/esmeralda-amager/da/dnk/copenhagen/restaurant/esmeralda-amager-sf', 'https://esmeralda.dully.io/'],
    [`${ORIGIN}/bookbord`, `${ORIGIN}/bordbooking`],
    ['"price": "245"', `"price": "${DISH_PRICES['46-black-angus-steak']}"`],
    ['"price": "120"', `"price": "${DISH_PRICES['24-spaghetti-alla-bolognese']}"`],
  ],
  '/kontakt': [['https://order.site/esmeralda-amager', 'https://esmeralda.dully.io/']],
};

<<<<<<< HEAD
/** Today's prices in the structured data and the dish cards of a menu page. */
function menuPrices(path: string, html: string) {
  for (const [name, from, slug, count] of MENU_PRICE_CHANGES[path] ?? []) {
    const re = new RegExp(`(${name.replaceAll('.', '\\.')}[\\s\\S]{0,700}?(?:menu-product-price">|menu-card">|"price": "))${from}(?=["<])`, 'g');
    if (html.match(re)?.length !== count) sourceChanged(`menu price ${name}`);
    html = html.replace(re, (_, before) => before + DISH_PRICES[slug]);
  }
  return html;
}

/** The pinned page at `path` with today's search engine head. */
export function seoSource(path: string, html: string): string {
  html = menuPrices(path, html);
=======
/** The pinned pages name one Italian chef or another; the chefs are Susan and Dev (owner, 2026-12-31). */
export const currentChefs = (html: string) => html
  .replace(/([Vv])ores (?:autentiske )?(?:italienske )?kok,? (?:Antonio|Susan)\b,?/g, '$1ores kokke, Susan og Dev,')
  .replaceAll('Susan og resten', 'Susan, Dev og resten').replaceAll('Antonio holder', 'de holder')
  .replace(/(Esmeraldas|af) italienske kok Antonio/g, (_, whose) => `${whose === 'af' ? 'af vores' : whose} kokke Susan og Dev`)
  .replace(/([Vv]ores (?:passionerede )?)italienske kok\b/g, '$1kokke')
  .replace(/"employee": \{[^}]*\},\s*/, '');

/** The pinned page at `path` with today's search engine head. */
export function seoSource(path: string, pinned: string): string {
  const html = currentChefs(pinned);
>>>>>>> origin/main
  const at = html.indexOf('</head>');
  if (at < 0) return sourceChanged('page head');
  let head = html.slice(0, at), body = html.slice(at);
  // The pinned carbonara text calls the dish a bolognese.
  body = body.replaceAll('Spaghetti alla Bolognese med kalkunbacon', 'Spaghetti med kalkunbacon');
  const seo = PAGE_SEO[path] ?? CATEGORY_SEO[path];
  if (seo) head = setSeo(head, seo);
  for (const [from, to] of OUTDATED_FACTS[path] ?? []) head = head.includes(from) ? head.replaceAll(from, to) : sourceChanged(`seo fact ${from}`);
  // The Ramadan data lists the 2026 menus and prices.
  if (path === '/ramadan') html.search(LD_SCRIPT) < at ? head = once(head, LD_SCRIPT, '') : body = once(body, LD_SCRIPT, '');
  const price = DISH_PRICES[path.slice('/dishes/'.length)];
  if (path.startsWith('/dishes/') && price) {
    const name = (/<h1 class="heading-style-h1">([^<]+)<\/h1>/.exec(body)?.[1] ?? sourceChanged('dish name')).trim().replace(/&amp;/g, '&');
    head += jsonLd({ '@context': 'https://schema.org', '@type': 'MenuItem', name, url: ORIGIN + path, offers: { '@type': 'Offer', price, priceCurrency: 'DKK' } });
  }
  // A fixed copy of the Google rating: Google does not accept ratings a business marks up about itself.
  if (path === '/menu') return once(head + body, /"aggregateRating": \{[^}]*\},\s*/, '');
  return head + body;
}
