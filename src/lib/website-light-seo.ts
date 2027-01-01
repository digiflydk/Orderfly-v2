// Search engine head and facts for the light pages (docs/website-seo-meta.md). lightPage runs seoSource on the
// pinned page before it builds the light one, so the pinned payload stays unchanged. A changed head throws.
import { ORIGIN, sourceChanged, faqSection, pageData, divAt } from '@/lib/website-light-shared';

/** Dish prices in kr., as on the pinned menu pages apart from MENU_PRICE_CHANGES (tests/unit/website-light-seo.cjs compares them). */
export const DISH_PRICES: Readonly<Record<string, number>> = {
  '43-entrecote': 219, '44-kyllingefilet-2-stk': 189, '45-oksemorbrad': 249, 'rodspaettefilet': 119, 'nuggets-6-stk': 69,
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
type Faq = readonly (readonly [string, string])[];
const PAGE_SEO: Readonly<Record<string, Seo>> = {
  '/': {
    title: 'Pizza på Amager | Italiensk restaurant &amp; takeaway | Esmeralda',
    description: 'Restaurant og pizzaria på Amager med stenovnspizza, pasta, burgere og steaks. Alt kød er halal. Bestil takeaway og levering, eller book bord online.',
  },
  '/ramadan': {
    title: 'Ramadan 2027 på Amager | Iftar og halal mad | Esmeralda',
    description: 'Spis iftar hos Esmeralda på Albaniensgade 6, Amager. Alt kød er 100 % halal, og vi serverer ikke alkohol. Book bord, eller bestil maden med hjem.',
  },
  '/weekendbrunch': {
    title: 'Weekendbrunch holder pause | Esmeralda Pizza Amager',
    description: 'Weekendbrunchen hos Esmeralda på Amager holder pause i øjeblikket. Se menukortet med pizza, pasta, burgere og steaks, eller book bord online.',
  },
};

export const RAMADAN_FAQ: Faq = [
  ['Hvornår er det ramadan i 2027?', 'Ramadan forventes at begynde omkring den 8. februar og slutte omkring den 9. marts 2027. Datoerne afhænger af månen.'],
  ['Kan jeg spise iftar hos Esmeralda?', 'Ja. Vi har åbent alle dage kl. 11.00–22.00, og du vælger fra vores almindelige menukort.'],
  ['Er maden halal?', 'Ja, alt kød hos Esmeralda er 100 % halal-certificeret, og vi serverer ikke alkohol.'],
  ['Har I en særlig ramadan-menu?', 'Vi arbejder på menuerne til 2027. De kommer her på siden, så snart de er klar.'],
];

/** Below the dishes of a category: which dish to choose, a photo, and questions and answers. */
const guide = (id: string, title: string, choices: readonly string[], src: string, alt: string, faq: Faq) => ({ faq, html: `<section class="lh-section" aria-labelledby="lh-${id}-h"><div class="lh-split">
<div class="lh-split__text"><h2 id="lh-${id}-h" class="lh-serif lh-h2">${title}</h2>
<div class="lh-rich"><ul>
${choices.map(choice => `<li>${choice}</li>`).join('\n')}
</ul></div></div>
<div class="lh-hero__media"><img src="${src}" alt="${alt}" loading="lazy" width="1200" height="800"></div>
</div></section>
${faqSection(faq)}` });
const kr = (slug: string) => `${DISH_PRICES[slug]} kr.`;

const PASTA_MORE = guide('pasta', 'Hvilken pasta skal du vælge?', [
  '<b>Med kødsauce:</b> <a href="/dishes/24-spaghetti-alla-bolognese">Spaghetti alla Bolognese</a> og <a href="/dishes/27-lasagna-bolognese">Lasagna Bolognese</a>',
  '<b>Cremet:</b> <a href="/dishes/25-spaghetti-alla-carbonara">Carbonara</a> med kalkunbacon, æg og parmesan, eller <a href="/dishes/21-penne-al-pollo">Penne al Pollo</a> med kylling og tomatflødesauce',
  '<b>Med oksemørbrad:</b> <a href="/dishes/23-penne-al-filetto">Penne al Filetto</a> i flødepaprikasauce',
  '<b>Med trøffel:</b> <a href="/dishes/30-fettuccine-ai-funghi-misti-e-tartuffo">Fettuccine ai Funghi</a> med svampe, trøffelsauce og oksekød eller kylling',
  '<b>Med tigerrejer:</b> <a href="/dishes/28-spaghetti-con-gamberoni">Spaghetti con Gamberoni</a> med chili, hvidløg og basilikum',
  '<b>Gratineret:</b> <a href="/dishes/29-tortellini-gratinati-col-polle">Tortellini</a> med spinat, ricotta og mozzarella',
  '<b>Vegetarisk:</b> <a href="/dishes/26-pasta-vegetar-v">Pasta Vegetar</a> med grøntsager og tomatsauce',
], '/_campaign/pasta.webp', 'Penne med tomatflødesauce og frisk basilikum hos Esmeralda på Amager', [
  ['Hvad koster pasta hos Esmeralda?', 'Pastaretterne koster fra 89 kr. for Spaghetti alla Bolognese til 135 kr. for Penne al Filetto med oksemørbrad.'],
  ['Kan jeg få pasta som takeaway eller leveret?', 'Ja. Bestil online, og hent pastaen på Albaniensgade 6, eller få den leveret på Amager.'],
  ['Har I vegetarisk pasta?', 'Ja, Pasta Vegetar med broccoli, blomkål, peberfrugt, gulerødder, cherrytomater og tomatsauce.'],
  ['Er pastaretterne halal?', 'Ja, alt kød hos Esmeralda er halal. I carbonara bruger vi kalkunbacon.'],
]);

const PIZZA_MORE = guide('pizza', 'Hvilken pizza skal du vælge?', [
  '<b>Klassisk:</b> <a href="/dishes/1-margherita-v">Margherita</a>, <a href="/dishes/4-pepperoni">Pepperoni</a>, <a href="/dishes/3-hawaii">Hawaii</a> med kalveskinke eller <a href="/dishes/19-capricciosa">Capricciosa</a> med skinke og champignon',
  '<b>Med kylling:</b> <a href="/dishes/6-da-vinci">Da Vinci</a> med løg og paprika eller <a href="/dishes/9-pollo-speciale">Pollo Speciale</a> med rucola og pesto',
  '<b>Med oksekød:</b> <a href="/dishes/7-rocco">Rocco</a> med løg og paprika, <a href="/dishes/16-gorgonzola">Gorgonzola</a> eller <a href="/dishes/13-ortalana">Ortalana</a> med kartofler og pesto',
  '<b>Med trøffel:</b> <a href="/dishes/12-montanara-speciale">Montanara Speciale</a> med svampe, oksekød, trøffelsauce og parmesan',
  '<b>Til ostelskeren:</b> <a href="/dishes/11-formaggi-speciale-v">Formaggi Speciale</a> med mozzarella, mascarpone, gorgonzola, cheddar og parmesan',
  '<b>Krydret:</b> <a href="/dishes/17-diavola">Diavola</a> med sucuk, rucola og parmesan',
  '<b>Vegetarisk:</b> <a href="/dishes/10-margherita-speciale-v">Margherita Speciale</a> med bøffelmozzarella eller <a href="/dishes/14-vegetariana-v">Vegetariana</a> med grillede grøntsager',
], '/_campaign/glutenfri.webp', 'Stenovnspizza med pepperoni på et bord hos Esmeralda på Amager', [
  ['Hvad koster en pizza hos Esmeralda?', `Fra ${kr('1-margherita-v')} for en Margherita til ${kr('18-esmeralda-speciale')} for blandt andet Esmeralda Speciale. Hver tirsdag koster seks af pizzaerne 59 kr. ved afhentning og i restauranten.`],
  ['Kan jeg få pizza leveret på Amager?', 'Ja, vi leverer på hele Amager. Leveringen er gratis ved køb over 200 kr.'],
  ['Er pizzaerne halal?', 'Ja, alt kød er halal. Vi bruger kalveskinke og kalkunbacon.'],
  ['Har I vegetariske pizzaer?', 'Ja, fire: Margherita, Margherita Speciale, Formaggi Speciale og Vegetariana.'],
  ['Kan jeg få glutenfri pizza?', 'Ja, alle pizzaer kan fås med glutenfri bund for 30 kr. ekstra. Køkkenet bruger også almindeligt mel, så der kan være spor af gluten.'],
]);

const BURGER_MORE = guide('burger', 'Hvilken burger skal du vælge?', [
  `<b>Den klassiske fra huset:</b> <a href="/dishes/39-esmeralda-burger">Esmeralda Burger</a> med dansk oksekød, smeltet mozzarella, frisk rucola, tomat og vores pesto-mayo. ${kr('39-esmeralda-burger')}`,
  `<b>Den sprøde:</b> <a href="/dishes/38-crispy-fried-chicken-burger">Crispy Fried Chicken Burger</a> med ost, bacon, salat, tomat, løg og husets dressing. ${kr('38-crispy-fried-chicken-burger')}`,
  `<b>Den stærke:</b> <a href="/dishes/40-hot-n-spicy">Hot 'n' spicy</a> med oksekød, ost, jalapeños og hjemmelavet chilidressing. ${kr('40-hot-n-spicy')}`,
  `<b>Den store oplevelse:</b> <a href="/dishes/41-steak-burger">Steak Burger</a> med grillet oksemørbrad, stegte champignoner, grillet peberfrugt og cheddarostsauce. ${kr('41-steak-burger')}`,
  '<b>Ved siden af:</b> <a href="/dishes/pommes-frites">pommes frites</a> og en dip',
], '/_assets/a9dde279b25255807f2f976f.avif', 'Esmeralda Burger med rucola, tomat og smeltet mozzarella', [
  ['Hvad koster en burger hos Esmeralda?', `Tre af burgerne koster ${kr('39-esmeralda-burger')}, og Steak Burger med oksemørbrad koster ${kr('41-steak-burger')}`],
  ['Hvor kan man spise burger på Amager?', 'I vores restaurant på Albaniensgade 6, 2300 København S, to minutter fra Lergravsparken Metro. Vi har åbent alle dage kl. 11–22.'],
  ['Er burgerne halal?', 'Ja, alt kød er 100 % halal-certificeret, og vi bruger kalkunbacon.'],
  ['Kan jeg få en burger leveret på Amager?', 'Ja. Bestil online, og få den leveret, eller hent den på Albaniensgade 6.'],
  ['Har I en burger med kylling?', 'Ja, Crispy Fried Chicken Burger med sprød kylling, ost og bacon.'],
  ['Hvilken burger er stærk?', "Hot 'n' spicy med jalapeños og hjemmelavet chilidressing."],
]);

const STEAK_MORE = guide('steak', 'Hvilken steak skal du vælge?', [
  `<b>Mest smag:</b> <a href="/dishes/43-entrecote">Entrecote</a> er fedtmarmoreret og grilles på lavagrill, så den får en tydelig grillsmag. ${kr('43-entrecote')}`,
  `<b>Mørest:</b> <a href="/dishes/45-oksemorbrad">Oksemørbrad</a> er det magre valg. Vælg 240 eller 300 g. Fra ${kr('45-oksemorbrad')}`,
  '<b>Den hurtige:</b> <a href="/steak-fries-amager">Steak &amp; fries</a> med 200 g entrecote, pommes frites og sauce. 149 kr. alle dage fra kl. 15.',
  `<b>Hellere kylling eller fisk?</b> <a href="/dishes/44-kyllingefilet-2-stk">To grillede kyllingefileter</a> til ${kr('44-kyllingefilet-2-stk')} eller <a href="/dishes/rodspaettefilet">paneret rødspættefilet</a> med pommes frites og remoulade til ${kr('rodspaettefilet')}`,
], '/_campaign/steak-fries.webp', 'Grillet entrecote med pommes frites og sauce hos Esmeralda på Amager', [
  ['Hvad får jeg til en steak?', 'Hasselback-kartofler eller pommes frites, rucola, grøntsager og sauce.'],
  ['Er jeres steaks halal?', 'Ja, alt kød er 100 % halal-certificeret.'],
  ['Hvad er forskellen på entrecote og oksemørbrad?', 'Entrecote har mere fedt i kødet og derfor mere smag. Oksemørbrad er mager og meget mør.'],
  ['Skal jeg booke bord?', 'Nej, men vi anbefaler det, især hvis I er flere. 3 retter med steak til 199 kr. kræver bordbooking.'],
]);

/** Category pages with their own search text: head, H1, the introduction above the dishes and more below them. */
export const CATEGORY_SEO: Readonly<Record<string, Seo & { h1: string; intro: string; more?: { html: string; faq: Faq } }>> = {
  '/menu/pizza': {
    title: 'Stenovnspizza på Amager | 19 pizzaer fra 79 kr. | Esmeralda',
    description: '19 stenovnspizzaer fra 79 kr. hos Esmeralda på Albaniensgade 6, Amager. Alt kød er halal. Hent selv, få leveret på Amager, eller book bord.',
    h1: 'Stenovnspizza på Amager',
    intro: '<p>Vores dej langtidshæves, og pizzaerne bages i gas-stenovn på Albaniensgade 6, lige ved Lergravsparken. Vælg mellem 19 pizzaer, fra en klassisk Margherita til Montanara Speciale med svampe og trøffelsauce. <a href="/halal-restaurant-amager">Alt kød er halal</a>, vi bruger ikke svinekød, og alle pizzaer kan fås med <a href="/glutenfri-pizza-amager">glutenfri bund</a> for 30 kr. ekstra.</p><p>Hent selv, få pizzaen leveret på Amager, eller <a href="/bordbooking">book bord</a> i restauranten. Hver tirsdag koster seks af pizzaerne 59 kr. med <a href="/pizza-pazza">Pizza Pazza</a>.</p>',
    more: PIZZA_MORE,
  },
  '/menu/pasta': {
    title: 'Pasta på Amager | Italienske pastaretter fra 89 kr. | Esmeralda',
    description: 'Ni italienske pastaretter fra 89 kr. hos Esmeralda på Albaniensgade 6, Amager: carbonara, bolognese, lasagne og flere. Takeaway, levering eller book bord.',
    h1: 'Pasta på Amager',
    intro: '<p>Ni italienske pastaretter fra køkkenet på Albaniensgade 6: Spaghetti alla Carbonara med kalkunbacon, Bolognese med hjemmelavet kødsauce, lasagne, tortellini og fettuccine med trøffelsauce. <a href="/halal-restaurant-amager">Alt kød er halal</a>, og retterne serveres med hjemmebagt brød.</p><p>Bestil pasta som <a href="/takeaway-amager">takeaway eller levering på Amager</a>, eller <a href="/bordbooking">book bord</a>. Pasta kan også være hovedret i vores <a href="/3-retters-menu">3-retters menu</a>.</p>',
    more: PASTA_MORE,
  },
  '/menu/burger': {
    title: 'Burger på Amager | Halal burgere fra 99 kr. | Esmeralda',
    description: 'Burger på Amager fra 99 kr.: oksekød, oksemørbrad eller sprød kylling hos Esmeralda på Albaniensgade 6. Alt kød er halal. Bestil online eller book bord.',
    h1: 'Burger på Amager',
    intro: '<p>Få en hjemmelavet burger på Amager, to minutter fra Lergravsparken Metro. Vi har fire burgere: to med oksekød, en med sprød kylling og en med oksemørbrad. <a href="/halal-restaurant-amager">Alt kød er halal</a>, og baconen er kalkunbacon.</p><p>Bestil burgere som <a href="/takeaway-amager">takeaway eller levering på Amager</a>, eller <a href="/bordbooking">book bord</a> og spis dem i restauranten.</p>',
    more: BURGER_MORE,
  },
  '/menu/a-la-carte': {
    title: 'Halal steak på Amager | Entrecote og oksemørbrad | Esmeralda',
    description: 'Halal steakhouse på Amager i København med entrecote fra lavagrillen og oksemørbrad. Alt kød er halal. Se priserne, og book bord online.',
    h1: 'Steaks og a la carte på Amager',
    intro: '<p>Entrecote grillet på lavagrill, oksemørbrad, kyllingefilet og rødspættefilet. Vi er et steakhouse og en italiensk restaurant på Amager. <a href="/halal-restaurant-amager">Alt kød er halal</a>. <a href="/bordbooking">Book bord</a> på Albaniensgade 6, lige ved Lergravsparken, eller bestil med hjem.</p>',
    more: STEAK_MORE,
  },
  '/menu/salat': {
    title: 'Salat på Amager | Caesarsalat og græsk salat | Esmeralda',
    description: 'Caesarsalat med kylling, pastasalat og græsk salat hos Esmeralda på Albaniensgade 6, Amager. Bestil salat som takeaway, eller book bord i restauranten.',
    h1: 'Salater på Amager',
    intro: '<p>Caesarsalat med kylling, hjemmelavet dressing og croutoner, pastasalat med kylling og pesto, eller græsk salat med oliven og salatost. Salaterne serveres med hjemmebagt brød. <a href="/takeaway-amager">Bestil med hjem</a>, eller spis i restauranten på Albaniensgade 6.</p>',
  },
  '/menu/forretter': {
    title: 'Italienske forretter på Amager | Bruschetta | Esmeralda',
    description: 'Bruschetta med cherrytomater og mozzarella eller italiensk suppe hos Esmeralda på Albaniensgade 6, Amager. Book bord, eller bestil forretter med hjem.',
    h1: 'Italienske forretter',
    intro: '<p>Start med bruschetta med marinerede cherrytomater og frisk mozzarella eller dagens italienske suppe. Du kan også få en forret som del af vores <a href="/3-retters-menu">3-retters menu</a> fra 149 kr. ved bordbooking.</p>',
  },
  '/menu/desserter': {
    title: 'Hjemmelavet tiramisu og desserter på Amager | Esmeralda',
    description: 'Hjemmelavet tiramisu og Nutella-pizza hos Esmeralda på Albaniensgade 6, Amager. Tag desserten med hjem, eller nyd den i restauranten. Åbent alle dage 11–22.',
    h1: 'Tiramisu og desserter på Amager',
    intro: '<p>Vores <a href="/dishes/hjemmelavet-tiramisu">tiramisu</a> er hjemmelavet med kiks dyppet i espresso, cremet mascarpone og kakao. Vil I dele noget sødt, så prøv en <a href="/dishes/50-nutella-pizza">Nutella-pizza</a>. Tag desserten med hjem, eller nyd den i restauranten.</p>',
  },
  '/menu/bornemenu': {
    title: 'Børnemenu på Amager | Børnevenlig restaurant | Esmeralda',
    description: 'Nuggets eller fiskefilet med pommes frites og dip hos Esmeralda på Albaniensgade 6, Amager. Højstole til de mindste, og alt kød er halal. Book bord online.',
    h1: 'Børnemenu',
    intro: '<p>Nuggets eller fiskefilet med pommes frites og en dip, som barnet selv vælger. Vi har højstole til de mindste, og alt kød er halal. <a href="/bordbooking">Book bord</a> til familien.</p>',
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
    ['"price": "120"', `"price": "${DISH_PRICES['24-spaghetti-alla-bolognese']}"`],
  ],
  '/kontakt': [['https://order.site/esmeralda-amager', 'https://esmeralda.dully.io/']],
};

/** Three pinned pages place the restaurant about a kilometre from Albaniensgade 6. */
const location = (head: string) => head.replace(/"latitude": 55\.\d+,(\s*)"longitude": 12\.\d+/, '"latitude": 55.66309,$1"longitude": 12.6156');

/** Today's prices in the structured data and the dish cards of a menu page. */
function menuPrices(path: string, html: string) {
  for (const [name, from, slug, count] of MENU_PRICE_CHANGES[path] ?? []) {
    const re = new RegExp(`(${name.replaceAll('.', '\\.')}[\\s\\S]{0,700}?(?:menu-product-price">|menu-card">|"price": "))${from}(?=["<])`, 'g');
    if (html.match(re)?.length !== count) sourceChanged(`menu price ${name}`);
    html = html.replace(re, (_, before) => before + DISH_PRICES[slug]);
  }
  return html;
}

/** The pinned pages name one Italian chef or another; the chefs are Susan and Dev (owner, 2026-12-31). */
export const currentChefs = (html: string) => html
  .replace(/([Vv])ores (?:autentiske )?(?:italienske )?kok,? (?:Antonio|Susan)\b,?/g, '$1ores kokke, Susan og Dev,')
  .replaceAll('Susan og resten', 'Susan, Dev og resten').replaceAll('Antonio holder', 'de holder')
  .replace(/(Esmeraldas|af) italienske kok Antonio/g, (_, whose) => `${whose === 'af' ? 'af vores' : whose} kokke Susan og Dev`)
  .replace(/([Vv]ores (?:passionerede )?)italienske kok\b/g, '$1kokke')
  .replace(/"employee": \{[^}]*\},\s*/, '');

const LIST_ITEM = '<div role="listitem"';
/** Esmeralda does not serve Black Angus steak (owner, 2027-01-01). The pinned pages lose its dish cards and its menu data,
 * the about page offers the entrecote in its place, and the texts say steaks. lightPage refuses a page that still names it. */
export function withoutBlackAngus(html: string) {
  for (let at = html.indexOf(LIST_ITEM); at >= 0; at = html.indexOf(LIST_ITEM, at)) {
    const item = divAt(html, at);
    if (item.includes('Black Angus Steak')) html = html.slice(0, at) + html.slice(at + item.length); else at += LIST_ITEM.length;
  }
  return html
    .replace(/("itemOffered": \{\s*"@type": "MenuItem",\s*)"name": "Black Angus Steak",(\s*)"description": "[^"]*",(\s*)"image": "[^"]*",(\s*"offers": \{\s*"@type": "Offer",\s*"price": )"\d+"/,
      (_, item, a, b, offers) => `${item}"name": "Entrecote",${a}"description": "Fedtmarmoreret entrecote grillet på lavagrill, så kødet får en dyb grillsmag og bevarer sin saftighed.",${b}"image": "${ORIGIN}/_assets/c01787bb3b14d2dd5688257d.avif",${offers}"${DISH_PRICES['43-entrecote']}"`)
    .replace(/\{\s*"@type": "MenuItem",\s*"name": "Black Angus Steak",[^{}]*\{[^{}]*\}\s*\},\s*/, '')
    .replaceAll('Black Angus steaks', 'steaks')
    .replace('>Black Angus Steak med rød peber- og champignonsauce<', '>Entrecote fra lavagrillen<');
}

/** The pinned page at `path` with today's search engine head. */
export function seoSource(path: string, pinned: string): string {
  const html = menuPrices(path, withoutBlackAngus(currentChefs(pinned)));
  const at = html.indexOf('</head>');
  if (at < 0) return sourceChanged('page head');
  let head = location(html.slice(0, at)), body = html.slice(at);
  // The pinned carbonara text calls the dish a bolognese.
  body = body.replaceAll('Spaghetti alla Bolognese med kalkunbacon', 'Spaghetti med kalkunbacon');
  const seo = PAGE_SEO[path] ?? CATEGORY_SEO[path];
  if (seo) head = setSeo(head, seo);
  for (const [from, to] of OUTDATED_FACTS[path] ?? []) head = head.includes(from) ? head.replaceAll(from, to) : sourceChanged(`seo fact ${from}`);
  // The Ramadan data lists the 2026 menus and prices.
  if (path === '/ramadan') {
    html.search(LD_SCRIPT) < at ? head = once(head, LD_SCRIPT, '') : body = once(body, LD_SCRIPT, '');
    if (/(?:og|twitter):image/.test(head)) sourceChanged('ramadan share image');
    head += ['property="og:image"', 'name="twitter:image"'].map(attr => `<meta content="${ORIGIN}/_campaign/halal.webp" ${attr}/>`).join('') + pageData([['Ramadan 2027', path]], RAMADAN_FAQ);
  }
  const category = CATEGORY_SEO[path];
  if (category) head += pageData([['Menukort', '/pages/menukort'], [category.h1, path]], category.more?.faq);
  const price = DISH_PRICES[path.slice('/dishes/'.length)];
  if (path.startsWith('/dishes/') && price) {
    const name = (/<h1 class="heading-style-h1">([^<]+)<\/h1>/.exec(body)?.[1] ?? sourceChanged('dish name')).trim().replace(/&amp;/g, '&');
    head += jsonLd({ '@context': 'https://schema.org', '@type': 'MenuItem', name, url: ORIGIN + path, offers: { '@type': 'Offer', price, priceCurrency: 'DKK' } });
  }
  // A fixed copy of the Google rating: Google does not accept ratings a business marks up about itself.
  if (path === '/menu') return once(head + body, /"aggregateRating": \{[^}]*\},\s*/, '');
  return head + body;
}
