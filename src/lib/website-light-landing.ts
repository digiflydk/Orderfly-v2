// Landing pages for what guests search for on Amager: an Italian restaurant, takeaway and delivery, halal,
// gluten-free pizza and steak & fries, and three pages in English for hotel guests (lang 'en'). They are served like the offer pages (OFFER_PAGES in website-light-offers.ts). The facts
// come from /faq, the menu and the order page: a gluten-free base costs 30 kr. extra on every pizza.
import { faqSection, details, visit, type Offer } from '@/lib/website-light-shared';
import { DISH_PRICES } from '@/lib/website-light-seo';

const ORDER = 'https://esmeralda.dully.io/';
const ADDRESS: [string, string] = ['Hvor', '<a href="https://maps.app.goo.gl/yxacD5cSYV6m3xm67">Albaniensgade 6, 2300 København S</a>'];
const HOURS: [string, string] = ['Åbningstider', 'Alle dage kl. 11.00–22.00'];
const order = `<a class="lh-btn lh-btn--accent lh-btn--lg" href="${ORDER}">Bestil online</a>`;
const book = '<a class="lh-btn lh-btn--lg" href="/bordbooking">Book bord</a>';
const bookFirst = '<a class="lh-btn lh-btn--accent lh-btn--lg" href="/bordbooking">Book bord</a>';
const menu = '<a class="lh-btn lh-btn--lg" href="/pages/menukort">Se menukortet</a>';

const EN_ACTIONS = `<a class="lh-btn lh-btn--accent lh-btn--lg" href="/bordbooking">Book a table</a><a class="lh-btn lh-btn--lg" href="${ORDER}">Order online</a>`;
const EN_ADDRESS: [string, string] = ['Address', ADDRESS[1]];

type Landing = Omit<Offer, 'main'> & {
  kicker: string; h1: string; lead: string; text: string; alt: string; actions: string;
  heading: string; sub: string; cards: [title: string, body: string][];
  visit: [title: string, text: string, actions: string]; facts: [string, string][]; lang?: 'en';
};
const landing = ({ kicker, h1, lead, text, alt, actions, heading, sub, cards, visit: [visitTitle, visitText, visitActions], facts, lang, ...offer }: Landing): Offer => ({
  ...offer,
  main: `<main id="lh-main">
<section class="lh-wrap lh-hero">
<div class="lh-hero__text">
<p class="lh-kicker">${kicker}</p>
<h1 class="lh-serif">${h1}</h1>
<p class="lh-hero__lead">${lead}</p>
<p class="lh-muted">${text}</p>
<div class="lh-actions">${actions}</div>
</div>
<div class="lh-hero__media"><img src="${offer.image}" alt="${alt}" width="1200" height="800" fetchpriority="high"></div>
</section>
<section class="lh-band lh-section" aria-labelledby="lh-cards-h"><div class="lh-wrap">
<div class="lh-head"><div><h2 id="lh-cards-h" class="lh-serif lh-h2">${heading}</h2><p class="lh-muted">${sub}</p></div></div>
<div class="lh-facts">${cards.map(([title, body]) => `
<article class="lh-fact lh-rich"><h3 class="lh-serif">${title}</h3>${body}</article>`).join('')}
</div></div></section>
${visit(visitTitle, visitText, visitActions)}
${details(facts)}
</div></section>
${faqSection(offer.faq, lang && 'Questions and answers')}
</main>`,
});

export const LANDING_PAGES: Readonly<Record<string, Offer>> = {
  '/italiensk-restaurant-amager': landing({
    title: 'Italiensk restaurant på Amager | Pizza, pasta og steaks | Esmeralda',
    description: 'Italiensk restaurant på Albaniensgade 6, få minutter fra Lergravsparken. Stenovnspizza, pasta, steaks og hjemmelavet tiramisu. Åbent alle dage 11–22. Book bord.',
    image: '/_campaign/italiensk-restaurant.webp', name: 'Italiensk restaurant på Amager',
    kicker: 'Albaniensgade 6 · Få minutter fra Lergravsparken', h1: 'Italiensk restaurant på Amager',
    lead: 'Spis stenovnspizza, pasta og steaks i hyggelige omgivelser hos Esmeralda Pizza &amp; Restaurant.',
    text: 'Susan og Dev står i køkkenet. Dejen langtidshæves, pizzaerne bages i gas-stenovn, og steaks grilles på lavagrill. Kom forbi til en hurtig frokost, en middag for to eller hele familiens aften ude.',
    alt: 'Restauranten hos Esmeralda på Amager med gyldne sofaer, træborde og lamper', actions: bookFirst + menu,
    heading: 'Det kan du spise', sub: 'Et italiensk menukort med plads til både pizzaelskeren og dig, der hellere vil have en steak.',
    cards: [
      ['Stenovnspizza', '<p class="lh-muted">19 pizzaer fra 79 kr., fra en klassisk Margherita til Montanara Speciale med svampe og trøffelsauce.</p><p><a href="/menu/pizza">Se pizzaerne</a></p>'],
      ['Pasta', '<p class="lh-muted">Ni pastaretter fra 89 kr., blandt andet carbonara, bolognese med hjemmelavet kødsauce, lasagne og fettuccine med trøffelsauce.</p><p><a href="/menu/pasta">Se pastaretterne</a></p>'],
      ['Steaks', '<p class="lh-muted">Entrecote fra lavagrillen og oksemørbrad med kartofler eller pommes frites og grøntsager.</p><p><a href="/menu/a-la-carte">Se steaks og a la carte</a></p>'],
      ['3 retter fra 149 kr.', '<p class="lh-muted">Forret, pizza eller pasta og hjemmelavet tiramisu. Alle dage fra kl. 15, kun ved bordbooking.</p><p><a href="/3-retters-menu">Se 3-retters menuen</a></p>'],
    ],
    visit: ['Book bord på Amager', 'Book bord online. Er I 9 eller flere, så ring til os på 32 50 50 40. Vi har højstole til de mindste og god plads til familier, venner og mindre selskaber.', bookFirst + '<a class="lh-btn lh-btn--lg" href="tel:+4532505040">Ring 32 50 50 40</a>'],
    facts: [ADDRESS, HOURS, ['Metro', 'Lergravsparken, få minutters gang'], ['Halal', '<a href="/halal-restaurant-amager">Alt kød er halal</a>']],
    faq: [
      ['Hvor ligger restauranten?', 'Esmeralda ligger på Albaniensgade 6, 2300 København S, få minutters gang fra Lergravsparken Metro og tæt på Øresundsvej og busserne på Amagerbrogade.'],
      ['Skal man booke bord?', 'Nej, du er også velkommen uden. Vi anbefaler at booke, hvis I er flere, og 3-retters menuen kræver bordbooking.'],
      ['Er Esmeralda en børnevenlig restaurant?', 'Ja, vi er et spisested for hele familien. Vi har højstole og en <a href="/menu/bornemenu">børnemenu</a> med nuggets eller fiskefilet, og der er god plads til familier.'],
      ['Er der en italiensk restaurant tæt på Amager Strand?', 'Ja. Esmeralda ligger ved Lergravsparken Metro, to stop fra Amager Strand Station. Kom forbi efter en tur i Amager Strandpark, eller bestil maden med.'],
      ['Er det et godt sted at spise før en koncert i Amager Bio?', 'Ja, vi ligger få minutters gang fra Amager Bio. Book gerne bord i god tid på koncertdage.'],
      ['Kan man parkere i nærheden?', 'Ja, der er offentlig gadeparkering på Albaniensgade og i sidegaderne.'],
      ['Serverer I alkohol?', 'Nej, vi serverer ikke alkohol. Du kan vælge mellem mocktails, italiensk sodavand og kaffe.'],
    ],
  }),
  '/takeaway-amager': landing({
    title: 'Takeaway og pizza udbringning på Amager | Esmeralda',
    description: 'Bestil takeaway hos Esmeralda på Albaniensgade 6, Amager. Stenovnspizza, pasta, burgere og steaks. Hent selv, eller få udbringning på hele Amager.',
    image: '/_campaign/takeaway.webp', name: 'Takeaway på Amager',
    kicker: 'Afhentning og levering · Alle dage kl. 11–22', h1: 'Takeaway og levering på Amager',
    lead: 'Bestil stenovnspizza, pasta, burgere og steaks online, og hent maden selv eller få den leveret.',
    text: 'Vi leverer på hele Amager, blandt andet på Amagerbro, Islands Brygge, i Sundby og Kastrup. Bestil din frokost eller aftensmad direkte hos os, så går bestillingen lige ind i vores eget køkken på Albaniensgade 6.',
    alt: 'Stenovnspizza, pasta, steak med pommes frites og tiramisu fra Esmeralda', actions: order + menu,
    heading: 'Tilbud på takeaway', sub: 'Faste tilbud, når du bestiller direkte hos Esmeralda.',
    cards: [
      ['Pizza Pazza 59 kr.', '<p class="lh-muted">Hver tirsdag koster seks populære stenovnspizzaer 59 kr. ved afhentning og i restauranten. Gælder ikke ved levering.</p><p><a href="/pizza-pazza">Se de seks pizzaer</a></p>'],
      ['Frokostpizza og sodavand 70 kr.', `<p class="lh-muted">En frokostpizza med en sodavand til 70 kr. ved afhentning, kl. 11–15.</p><p><a href="${ORDER}">Bestil frokost</a></p>`],
      ['Gratis levering', '<p class="lh-muted">Leveringen er gratis, når du bestiller for over 200 kr. Du ser altid den samlede pris, før du betaler.</p>'],
      ['Gratis pizza i klubben', '<p class="lh-muted">Saml otte stempler i Esmeralda Pizza Club, og få en gratis pizza. Vis dit kort, når du henter.</p><p><a href="https://esmeralda.orderfly.dk/club">Se Pizza Club</a></p>'],
    ],
    visit: ['Hent selv på Albaniensgade 6', 'Vælg afhentning, når du bestiller, så står maden klar til det aftalte tidspunkt. Du finder os få minutter fra Lergravsparken Metro.', order + book],
    facts: [['Levering', 'Hele Amager'], ADDRESS, HOURS, ['Telefon', '<a href="tel:+4532505040">32 50 50 40</a>']],
    faq: [
      ['Har I udbringning af pizza på Amager?', 'Ja, vi bringer pizza, pasta, burgere og steaks ud på Amager alle dage. Du bestiller og betaler online.'],
      ['Laver I mad ud af huset?', 'Ja, alt på takeaway-menuen kan hentes eller leveres på Amager. Er I mange, så ring til os i god tid på 32 50 50 40.'],
      ['Hvornår har I åbent?', 'Alle dage kl. 11.00–22.00, også i weekenden. Åbningstiderne kan være anderledes på helligdage.'],
      ['Hvor leverer I?', 'Vi leverer på hele Amager, blandt andet Amagerbro, Islands Brygge, Sundby og Kastrup.'],
      ['Hvad koster levering?', 'Leveringen er gratis ved køb over 200 kr. Ellers ser du prisen for din adresse, når du bestiller online.'],
      ['Hvad kan man bestille som takeaway?', 'Stenovnspizza, pasta, burgere, sandwich, salater, steaks og desserter. 3-retters menuen med bordbooking serveres kun i restauranten.'],
      ['Kan man bestille til senere på dagen?', 'Ja, du vælger selv tidspunktet for afhentning eller levering, når du bestiller online.'],
      ['Kan man få glutenfri pizza med hjem?', 'Ja, vælg glutenfri bund på pizzaen, når du bestiller. Det koster 30 kr. ekstra.'],
    ],
  }),
  '/halal-restaurant-amager': landing({
    title: 'Halal restaurant på Amager | Steak, pizza og burger | Esmeralda',
    description: 'Halal restaurant og steakhouse på Amager i København. Alt kød er 100 % halal-certificeret: steaks, pizza, pasta og burgere. Book bord, eller bestil takeaway.',
    image: '/_campaign/halal.webp', name: 'Halal restaurant på Amager',
    kicker: 'Alt kød er 100 % halal-certificeret', h1: 'Halal restaurant på Amager',
    lead: 'Hos Esmeralda kan du vælge frit fra hele menukortet: Alt kød er halal.',
    text: 'Vi er en italiensk restaurant, et pizzeria og et steakhouse i ét, to minutter fra Lergravsparken Metro. Vi bruger ikke svinekød: Skinken er kalveskinke, og baconen er kalkunbacon. Vi serverer heller ikke alkohol.',
    alt: 'Halal steak med pommes frites, stenovnspizzaer og pasta hos Esmeralda på Amager', actions: bookFirst + `<a class="lh-btn lh-btn--lg" href="${ORDER}">Bestil online</a>`,
    heading: 'Halal fra hele menukortet', sub: 'Du behøver ikke spørge, om retten kan laves halal. Det er den.',
    cards: [
      ['Halal pizza', '<p class="lh-muted">Stenovnspizza med pepperoni, kylling, oksekød, kalveskinke eller lufttørret oksekød. Fra 79 kr.</p><p><a href="/menu/pizza">Se pizzaerne</a></p>'],
      ['Halal burger', '<p class="lh-muted">Burgere med dansk oksekød, oksemørbrad eller sprød kylling. Fra 99 kr.</p><p><a href="/menu/burger">Se burgerne</a></p>'],
      ['Halal steak', `<p class="lh-muted">Entrecote grillet på lavagrill ${DISH_PRICES['43-entrecote']} kr. og oksemørbrad fra ${DISH_PRICES['45-oksemorbrad']} kr. Fra kl. 15 får du <a href="/steak-fries-amager">steak &amp; fries</a> til 149 kr.</p><p><a href="/menu/a-la-carte">Se steaks</a></p>`],
      ['Halal pasta', '<p class="lh-muted">Carbonara med kalkunbacon, bolognese, lasagne og penne med kylling eller oksemørbrad.</p><p><a href="/menu/pasta">Se pastaretterne</a></p>'],
      ['Halal takeaway', '<p class="lh-muted">Hent maden på Albaniensgade 6, eller få den leveret på hele Amager. Leveringen er gratis ved køb over 200 kr.</p><p><a href="/takeaway-amager">Se takeaway og levering</a></p>'],
      ['Halal mad til børn', '<p class="lh-muted">Nuggets eller fiskefilet med pommes frites og dip. Vi har højstole til de mindste.</p><p><a href="/menu/bornemenu">Se børnemenuen</a></p>'],
    ],
    visit: ['Spis hos os, eller tag maden med hjem', 'Book bord på Albaniensgade 6 få minutter fra Lergravsparken, eller få maden leveret på Amager. Vi laver også halal frostpizza til fryseren derhjemme.', bookFirst + '<a class="lh-btn lh-btn--lg" href="/produkter">Se halal frostpizza</a>'],
    facts: [['Halal', 'Alt kød, 100 % halal-certificeret'], ['Alkohol', 'Serveres ikke'], ADDRESS, HOURS],
    faq: [
      ['Hvor kan man få halal mad på Amager?', 'Hos Esmeralda på Albaniensgade 6, 2300 København S, to minutter fra Lergravsparken Metro. Vi har åbent alle dage kl. 11–22 med pizza, pasta, burgere og steaks, og alt kød er halal.'],
      ['Er der en halal italiensk restaurant i København?', 'Ja, Esmeralda på Amager er en italiensk restaurant, hvor alt kød er halal, også pepperonien, skinken og baconen.'],
      ['Er alt på menukortet halal?', 'Ja, alt vores kød er 100 % halal-certificeret, både på pizzaer og i pasta, burgere og steaks.'],
      ['Hvor kan man få halal steak i København?', 'Hos Esmeralda på Albaniensgade 6 på Amager. Vi griller entrecote på lavagrill og har også oksemørbrad. Alt kød er halal.'],
      ['Bruger I svinekød?', 'Nej. Vi bruger kalveskinke og kalkunbacon i stedet.'],
      ['Serverer I alkohol?', 'Nej, vi serverer ikke alkohol. Vi har mocktails, sodavand og kaffe.'],
      ['Kan man få halal takeaway på Amager?', 'Ja, du kan bestille hele menukortet online til afhentning eller levering på Amager.'],
      ['Kan jeg spise iftar hos Esmeralda under ramadan?', 'Ja, vi har åbent alle dage til kl. 22.00. Se <a href="/ramadan">ramadan 2027 hos Esmeralda</a>.'],
    ],
  }),
  '/glutenfri-pizza-amager': landing({
    title: 'Glutenfri pizza på Amager | Alle pizzaer | Esmeralda',
    description: 'Få glutenfri bund på alle pizzaer hos Esmeralda på Albaniensgade 6, Amager, for 30 kr. ekstra. Bestil online til afhentning eller levering, eller book bord.',
    image: '/_campaign/glutenfri.webp', name: 'Glutenfri pizza på Amager',
    kicker: 'Glutenfri bund til alle pizzaer', h1: 'Glutenfri pizza på Amager',
    lead: 'Alle vores pizzaer kan fås med glutenfri bund for 30 kr. ekstra.',
    text: 'Vælg din pizza fra menukortet, og vælg glutenfri bund, når du bestiller. Har du cøliaki, skal du vide, at pizzaen laves i et køkken, hvor vi også bruger almindeligt mel. Vi kan derfor ikke love, at den er helt fri for spor af gluten.',
    alt: 'Pizza med pepperoni på et bord hos Esmeralda på Amager', actions: order + '<a class="lh-btn lh-btn--lg" href="/menu/pizza">Se pizzaerne</a>',
    heading: 'Sådan får du glutenfri pizza', sub: 'Det er det samme, om du spiser hos os eller tager pizzaen med hjem.',
    cards: [
      ['1. Vælg din pizza', '<p class="lh-muted">Alle pizzaer på menukortet, fra Margherita til Esmeralda Speciale.</p><p><a href="/menu/pizza">Se alle pizzaer</a></p>'],
      ['2. Vælg glutenfri bund', '<p class="lh-muted">Online vælger du den under »Bund«. I restauranten siger du det til personalet. Det koster 30 kr. ekstra.</p>'],
      ['3. Fortæl os om allergi', '<p class="lh-muted">Sig altid til, hvis du har cøliaki eller allergi, så vi kan vejlede dig om fyld og tilberedning. Ring på <a href="tel:+4532505040">32 50 50 40</a>.</p>'],
    ],
    visit: ['Spis hos os, eller tag pizzaen med hjem', 'Book bord på Albaniensgade 6 få minutter fra Lergravsparken, eller bestil til afhentning og levering på Amager.', order + book],
    facts: [['Glutenfri bund', '+30 kr. pr. pizza'], ['Gælder', 'Alle pizzaer'], ADDRESS, HOURS],
    faq: [
      ['Hvilke pizzaer kan fås glutenfri?', 'Alle pizzaer på menukortet kan fås med glutenfri bund.'],
      ['Hvad koster glutenfri bund?', '30 kr. oven i prisen på pizzaen.'],
      ['Kan jeg spise pizzaen, hvis jeg har cøliaki?', 'Pizzaen laves i et køkken, hvor vi også bruger almindeligt mel, så der kan være spor af gluten. Tal med personalet, før du bestiller.'],
      ['Kan jeg få glutenfri pizza leveret?', 'Ja, vi leverer på hele Amager. Vælg glutenfri bund, når du bestiller online.'],
    ],
  }),
  '/steak-fries-amager': landing({
    title: 'Steak &amp; fries på Amager 149 kr. | Esmeralda',
    description: '200 g entrecote med pommes frites og sauce til 149 kr. Alle dage fra kl. 15 hos Esmeralda på Albaniensgade 6, Amager. Alt kød er halal. Book bord.',
    image: '/_campaign/steak-fries.webp', name: 'Steak & fries på Amager',
    kicker: 'Alle dage fra kl. 15 · 149 kr.', h1: 'Steak &amp; fries på Amager',
    lead: '200 g entrecote med pommes frites og sauce til 149 kr. Alle dage fra kl. 15.',
    text: 'Entrecoten er et fedtmarmoreret stykke oksekød, som vi griller på lavagrill. Retten kendes også som steak frites. Du får sprøde pommes frites til og vælger selv din sauce. Alt kød er halal.',
    alt: 'Grillet entrecote med pommes frites og sauce hos Esmeralda på Amager', actions: bookFirst + menu,
    heading: 'Vil du have mere end en hovedret?', sub: 'Vælg den hurtige steak, hele menuen eller en af de store steaks fra menukortet.',
    cards: [
      ['Steak &amp; fries 149 kr.', '<p class="lh-muted">200 g entrecote, pommes frites og sauce. I restauranten eller til afhentning.</p>'],
      ['Vælg din sauce', '<ul><li>Champignonsauce</li><li>Pebersauce</li><li>Bearnaise</li></ul>'],
      ['3 retter med steak 199 kr.', '<p class="lh-muted">Tomatsuppe eller bruschetta, steak med pommes frites og sauce, og hjemmelavet tiramisu. Kun i restauranten ved bordbooking.</p><p><a href="/3-retters-menu">Se 3-retters menuen</a></p>'],
      ['Steaks fra menukortet', `<p class="lh-muted">Entrecote ${DISH_PRICES['43-entrecote']} kr. og oksemørbrad fra ${DISH_PRICES['45-oksemorbrad']} kr.</p><p><a href="/menu/a-la-carte">Se steaks</a></p>`],
    ],
    visit: ['Spis steak på Albaniensgade 6', 'Book bord online, eller kom forbi. Vi ligger lige ved Lergravsparken Metro. Er I 9 eller flere, så ring til os på 32 50 50 40.', bookFirst + '<a class="lh-btn lh-btn--lg" href="tel:+4532505040">Ring 32 50 50 40</a>'],
    facts: [['Pris', '149 kr.'], ['Hvornår', 'Alle dage kl. 15.00–22.00'], ADDRESS, ['Halal', 'Alt kød er halal']],
    faq: [
      ['Hvad koster steak &amp; fries?', '149 kr. for 200 g entrecote med pommes frites og sauce.'],
      ['Hvornår kan jeg få steak &amp; fries?', 'Alle dage fra kl. 15. Vi har åbent til kl. 22.'],
      ['Kan jeg få det med hjem?', 'Ja, du kan hente steak &amp; fries på Albaniensgade 6.'],
      ['Er kødet halal?', 'Ja, alt kød hos Esmeralda er 100 % halal-certificeret.'],
      ['Hvor ligger I?', 'Albaniensgade 6, 2300 København S, få minutter fra Lergravsparken Metro.'],
    ],
  }),
  '/en': landing({
    lang: 'en',
    title: 'Italian Restaurant near Lergravsparken, Copenhagen | Esmeralda',
    description: 'Stone-oven pizza, pasta, burgers and steak a short walk from Lergravsparken Metro and the hotels in Amager. All meat is halal. Open daily 11–22.',
    image: '/_campaign/halal.webp', name: 'Italian restaurant in Amager, Copenhagen',
    kicker: 'Albaniensgade 6 · Open every day 11 am–10 pm', h1: 'Italian restaurant in Amager, Copenhagen',
    lead: 'Stone-oven pizza, pasta, burgers and steak, a two-minute walk from Lergravsparken Metro.',
    text: 'Staying in Amager? Walk over for dinner, or order online and pick up your food on the way back to your hotel. We are also a <a href="/en/halal-restaurant-copenhagen">halal restaurant</a>: all our meat is halal. Every pizza is available with a gluten-free base.',
    alt: 'Steak with fries, stone-oven pizzas and pasta at Esmeralda in Amager, Copenhagen', actions: EN_ACTIONS,
    heading: 'What to eat', sub: 'An Italian menu with something for everyone at the table.',
    cards: [
      [`Stone-oven pizza from ${DISH_PRICES['1-margherita-v']} kr.`, '<p class="lh-muted">19 pizzas, from a classic Margherita to Montanara Speciale with mushrooms and truffle sauce.</p><p><a href="/en/gluten-free-pizza-copenhagen">Gluten-free pizza</a></p>'],
      [`Pasta from ${DISH_PRICES['24-spaghetti-alla-bolognese']} kr.`, '<p class="lh-muted">Nine dishes, including carbonara with turkey bacon, Bolognese, lasagne and spaghetti with tiger prawns.</p>'],
      [`Burgers and steak from ${DISH_PRICES['39-esmeralda-burger']} kr.`, '<p class="lh-muted">Burgers with Danish beef, crispy chicken or grilled beef tenderloin. Steak &amp; fries for 149 kr.: 200 g ribeye with fries and mushroom, pepper or béarnaise sauce, every day from 3 pm.</p>'],
      ['Three courses from 149 kr.', '<p class="lh-muted">Starter, pizza or pasta, and homemade tiramisu. Every day from 3 pm when you book a table.</p>'],
    ],
    visit: ['A short walk from your hotel', 'We are at Albaniensgade 6, between Amagerbrogade and Amager Beach Park. Coming from the city centre or the airport? Take Metro line M2 to Lergravsparken. It is about 6 minutes from Kongens Nytorv and 8 minutes from Copenhagen Airport.', EN_ACTIONS],
    facts: [
      ['About 5 minutes on foot', 'Sleepcph, Dahei Apartment Hotel and Nord Hotel Apartments'],
      ['About 10 minutes on foot', 'Go Hotel City and Folk Copenhagen'],
      ['About 15–20 minutes on foot', 'Hotel Amager, CPH Studio Hotel and Flora Apartment Hotel'],
      EN_ADDRESS, ['Phone', '<a href="tel:+4532505040">+45 32 50 50 40</a>'],
    ],
    faq: [
      ['Do I need to book?', 'No, walk-ins are welcome. We recommend booking for larger groups, and the three-course menu requires a booking.'],
      ['When are you open?', 'Every day from 11 am to 10 pm.'],
      ['Can you deliver to my hotel?', 'We deliver all over Amager. Enter the hotel’s address when you order online, and meet the driver at the entrance.'],
      ['Are you a halal restaurant?', 'Yes, all our meat is 100% halal-certified, including the steaks, the burgers and the pepperoni. We use turkey bacon and veal ham instead of pork.'],
      ['Do you have vegetarian dishes?', 'Yes, four pizzas, a vegetable pasta and a Greek salad.'],
      ['Do you serve alcohol?', 'No. We have mocktails, Italian soft drinks and coffee.'],
      ['Is it good for children?', 'Yes, we have high chairs and a children’s menu.'],
    ],
  }),
  '/en/halal-restaurant-copenhagen': landing({
    lang: 'en',
    title: 'Halal Restaurant in Copenhagen | Steak, Pizza, Burgers | Esmeralda',
    description: 'Halal Italian restaurant in Amager, Copenhagen: steak, stone-oven pizza, burgers and pasta. 8 minutes by metro from the airport. Open daily 11 am–10 pm.',
    image: '/_campaign/halal.webp', name: 'Halal restaurant in Copenhagen',
    kicker: 'All our meat is halal · Open every day 11 am–10 pm', h1: 'Halal restaurant in Copenhagen',
    lead: 'Steak, stone-oven pizza, burgers and pasta, all with halal meat, at Albaniensgade 6 in Amager.',
    text: 'We are an Italian restaurant, a pizzeria and a steakhouse in one. We do not use pork: the ham is veal and the bacon is turkey. We do not serve alcohol either, so you can choose anything on the menu.',
    alt: 'Steak with fries, stone-oven pizzas and pasta at Esmeralda in Amager, Copenhagen', actions: EN_ACTIONS,
    heading: 'Halal food at Esmeralda', sub: 'The same halal meat in the restaurant, for pickup and for delivery.',
    cards: [
      ['Halal steak', `<p class="lh-muted">Ribeye grilled on a lava grill for ${DISH_PRICES['43-entrecote']} kr., or beef tenderloin. Steak &amp; fries with 200 g ribeye and sauce is 149 kr. every day from 3 pm.</p>`],
      ['Halal pizza', `<p class="lh-muted">19 stone-oven pizzas from ${DISH_PRICES['1-margherita-v']} kr., with toppings such as pepperoni, chicken, beef and veal ham.</p><p><a href="/en/gluten-free-pizza-copenhagen">Gluten-free pizza</a></p>`],
      ['Halal burgers', `<p class="lh-muted">Homemade burgers from ${DISH_PRICES['39-esmeralda-burger']} kr. with Danish beef, crispy chicken or grilled beef tenderloin. The bacon is turkey.</p>`],
      ['Halal pasta', `<p class="lh-muted">Nine dishes from ${DISH_PRICES['24-spaghetti-alla-bolognese']} kr., including carbonara with turkey bacon, Bolognese and lasagne.</p>`],
    ],
    visit: ['Easy to reach from the city and the airport', 'Take Metro line M2 to Lergravsparken and walk for two minutes. The metro takes about 8 minutes from Copenhagen Airport and about 6 minutes from Kongens Nytorv. You can also have the food delivered to your hotel in Amager.', EN_ACTIONS],
    facts: [['Halal', 'All meat'], EN_ADDRESS, ['Open', 'Every day 11 am–10 pm'], ['Phone', '<a href="tel:+4532505040">+45 32 50 50 40</a>']],
    faq: [
      ['Is all the meat halal?', 'Yes, all our meat is 100% halal-certified, including the steaks, the burgers and the pepperoni.'],
      ['Where can I get halal steak in Copenhagen?', 'At Esmeralda in Amager. We grill ribeye on a lava grill, and we also serve beef tenderloin.'],
      ['Do you use pork?', 'No. We use veal ham and turkey bacon instead.'],
      ['Do you serve alcohol?', 'No. We have mocktails, Italian soft drinks and coffee.'],
      ['Is there halal food near Copenhagen Airport?', 'Yes. Take Metro line M2 from the airport to Lergravsparken, about 8 minutes. The restaurant is two minutes from the station.'],
      ['Can I get halal takeaway?', 'Yes, order online for pickup, or have the food delivered in Amager.'],
      ['Do I need to book?', 'No, walk-ins are welcome. We recommend booking for larger groups.'],
      ['Is it good for children?', 'Yes, we have high chairs and a children’s menu.'],
    ],
  }),
  '/en/gluten-free-pizza-copenhagen': landing({
    lang: 'en',
    title: 'Gluten-Free Pizza in Copenhagen | Every Pizza | Esmeralda',
    description: 'Get any of our 19 stone-oven pizzas with a gluten-free base for 30 kr. extra. Two minutes from Lergravsparken Metro in Amager, Copenhagen.',
    image: '/_campaign/glutenfri.webp', name: 'Gluten-free pizza in Copenhagen',
    kicker: 'Gluten-free base for every pizza', h1: 'Gluten-free pizza in Copenhagen',
    lead: 'Every pizza on our menu is available with a gluten-free base for 30 kr. extra.',
    text: 'Our kitchen also uses regular wheat flour, so we cannot guarantee that the pizza is free from traces of gluten. Please talk to us before you order if you have coeliac disease.',
    alt: 'Pepperoni pizza on a table at Esmeralda in Amager, Copenhagen', actions: EN_ACTIONS,
    heading: 'How to order', sub: 'It works the same way in the restaurant and for takeaway.',
    cards: [
      ['1. Choose your pizza', '<p class="lh-muted">Any of our 19 pizzas, from Margherita to Esmeralda Speciale.</p><p><a href="/menu/pizza">See the pizzas (in Danish)</a></p>'],
      ['2. Choose the gluten-free base', '<p class="lh-muted">Choose it when you order online, or tell our staff in the restaurant.</p>'],
      ['3. Tell us about allergies', '<p class="lh-muted">Call us on <a href="tel:+4532505040">+45 32 50 50 40</a> if you have questions about ingredients.</p>'],
    ],
    visit: ['Eat here or take it to your hotel', 'Book a table at Albaniensgade 6, two minutes from Lergravsparken Metro, or order online for pickup or delivery in Amager.', EN_ACTIONS],
    facts: [['Gluten-free base', '+30 kr. per pizza'], ['Available for', 'All 19 pizzas'], EN_ADDRESS, ['Open', 'Every day 11 am–10 pm']],
    faq: [
      ['Which pizzas can be gluten-free?', 'All 19 pizzas.'],
      ['What does it cost?', `30 kr. on top of the price of the pizza, so from ${DISH_PRICES['1-margherita-v'] + 30} kr. for a Margherita.`],
      ['Is it safe for coeliacs?', 'It is made in a kitchen that also uses wheat flour, so there may be traces of gluten.'],
      ['Can I take it back to my hotel?', 'Yes, order online for pickup, or have it delivered in Amager.'],
    ],
  }),
};
