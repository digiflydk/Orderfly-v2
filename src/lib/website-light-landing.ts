// Landing pages for what guests search for on Amager: an Italian restaurant, takeaway and delivery, halal and
// gluten-free pizza. They are served like the offer pages (OFFER_PAGES in website-light-offers.ts). The facts
// come from /faq, the menu and the order page: a gluten-free base costs 30 kr. extra on every pizza.
import { faqSection, details, visit, type Offer } from '@/lib/website-light-shared';

const ORDER = 'https://esmeralda.dully.io/';
const ADDRESS: [string, string] = ['Hvor', '<a href="https://maps.app.goo.gl/yxacD5cSYV6m3xm67">Albaniensgade 6, 2300 København S</a>'];
const HOURS: [string, string] = ['Åbningstider', 'Alle dage kl. 11.00–22.00'];
const order = `<a class="lh-btn lh-btn--accent lh-btn--lg" href="${ORDER}">Bestil online</a>`;
const book = '<a class="lh-btn lh-btn--lg" href="/bordbooking">Book bord</a>';
const bookFirst = '<a class="lh-btn lh-btn--accent lh-btn--lg" href="/bordbooking">Book bord</a>';
const menu = '<a class="lh-btn lh-btn--lg" href="/pages/menukort">Se menukortet</a>';

type Landing = Omit<Offer, 'main'> & {
  kicker: string; h1: string; lead: string; text: string; alt: string; actions: string;
  heading: string; sub: string; cards: [title: string, body: string][];
  visit: [title: string, text: string, actions: string]; facts: [string, string][];
};
const landing = ({ kicker, h1, lead, text, alt, actions, heading, sub, cards, visit: [visitTitle, visitText, visitActions], facts, ...offer }: Landing): Offer => ({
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
${faqSection(offer.faq)}
</main>`,
});

export const LANDING_PAGES: Readonly<Record<string, Offer>> = {
  '/italiensk-restaurant-amager': landing({
    title: 'Italiensk restaurant på Amager | Pizza, pasta og steaks | Esmeralda',
    description: 'Italiensk restaurant på Albaniensgade 6, få minutter fra Lergravsparken. Stenovnspizza, pasta, steaks og hjemmelavet tiramisu. Åbent alle dage 11–22. Book bord.',
    image: '/_campaign/italiensk-restaurant.webp', name: 'Italiensk restaurant på Amager',
    kicker: 'Albaniensgade 6 · Få minutter fra Lergravsparken', h1: 'Italiensk restaurant på Amager',
    lead: 'Spis stenovnspizza, pasta og steaks i hyggelige omgivelser hos Esmeralda Pizza &amp; Restaurant.',
    text: 'Vi laver mad efter klassiske italienske principper: få, gode råvarer, dej der langtidshæves, og pizzaer bagt i gas-stenovn. Kom forbi til en hurtig frokost, en middag for to eller hele familiens aften ude.',
    alt: 'Restauranten hos Esmeralda på Amager med gyldne sofaer, træborde og lamper', actions: bookFirst + menu,
    heading: 'Det kan du spise', sub: 'Et italiensk menukort med plads til både pizzaelskeren og dig, der hellere vil have en steak.',
    cards: [
      ['Stenovnspizza', '<p class="lh-muted">19 pizzaer fra 79 kr., fra en klassisk Margherita til Montanara Speciale med svampe og trøffelsauce.</p><p><a href="/menu/pizza">Se pizzaerne</a></p>'],
      ['Pasta', '<p class="lh-muted">Ni pastaretter fra 89 kr., blandt andet carbonara, bolognese med hjemmelavet kødsauce, lasagne og fettuccine med trøffelsauce.</p><p><a href="/menu/pasta">Se pastaretterne</a></p>'],
      ['Steaks', '<p class="lh-muted">Entrecote fra lavagrillen, oksemørbrad og Black Angus steak med kartofler eller pommes frites og grøntsager.</p><p><a href="/menu/a-la-carte">Se steaks og a la carte</a></p>'],
      ['3 retter fra 149 kr.', '<p class="lh-muted">Forret, pizza eller pasta og hjemmelavet tiramisu. Alle dage fra kl. 15, kun ved bordbooking.</p><p><a href="/3-retters-menu">Se 3-retters menuen</a></p>'],
    ],
    visit: ['Book bord på Amager', 'Book bord online. Er I 9 eller flere, så ring til os på 32 50 50 40. Vi har højstole til de mindste og god plads til familier, venner og mindre selskaber.', bookFirst + '<a class="lh-btn lh-btn--lg" href="tel:+4532505040">Ring 32 50 50 40</a>'],
    facts: [ADDRESS, HOURS, ['Metro', 'Lergravsparken, få minutters gang'], ['Halal', '<a href="/halal-restaurant-amager">Alt kød er halal</a>']],
    faq: [
      ['Hvor ligger restauranten?', 'Esmeralda ligger på Albaniensgade 6, 2300 København S, få minutters gang fra Lergravsparken Metro og tæt på busserne på Amagerbrogade.'],
      ['Skal man booke bord?', 'Nej, du er også velkommen uden. Vi anbefaler at booke, hvis I er flere, og 3-retters menuen kræver bordbooking.'],
      ['Er restauranten børnevenlig?', 'Ja. Vi har højstole, en børnemenu og retter, som både børn og voksne kan lide.'],
      ['Er det et godt sted at spise før en koncert i Amager Bio?', 'Ja, vi ligger få minutters gang fra Amager Bio. Book gerne bord i god tid på koncertdage.'],
      ['Kan man parkere i nærheden?', 'Ja, der er offentlig gadeparkering på Albaniensgade og i sidegaderne.'],
      ['Serverer I alkohol?', 'Nej, vi serverer ikke alkohol. Du kan vælge mellem mocktails, italiensk sodavand og kaffe.'],
    ],
  }),
  '/takeaway-amager': landing({
    title: 'Takeaway på Amager | Pizza, pasta og burgere leveret | Esmeralda',
    description: 'Bestil takeaway hos Esmeralda på Albaniensgade 6, Amager. Stenovnspizza, pasta, burgere og steaks. Hent selv, eller få maden leveret på hele Amager.',
    image: '/_campaign/takeaway.webp', name: 'Takeaway på Amager',
    kicker: 'Afhentning og levering · Alle dage kl. 11–22', h1: 'Takeaway og levering på Amager',
    lead: 'Bestil stenovnspizza, pasta, burgere og steaks online, og hent maden selv eller få den leveret.',
    text: 'Vi leverer på hele Amager, blandt andet på Amagerbro, Islands Brygge, i Sundby og Kastrup. Bestil direkte hos os, så går din bestilling lige ind i vores eget køkken på Albaniensgade 6.',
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
      ['Hvor leverer I?', 'Vi leverer på hele Amager, blandt andet Amagerbro, Islands Brygge, Sundby og Kastrup.'],
      ['Hvad koster levering?', 'Leveringen er gratis ved køb over 200 kr. Ellers ser du prisen for din adresse, når du bestiller online.'],
      ['Hvad kan man bestille som takeaway?', 'Stenovnspizza, pasta, burgere, sandwich, salater, steaks og desserter. 3-retters menuen med bordbooking serveres kun i restauranten.'],
      ['Kan man bestille til senere på dagen?', 'Ja, du vælger selv tidspunktet for afhentning eller levering, når du bestiller online.'],
      ['Kan man få glutenfri pizza med hjem?', 'Ja, vælg glutenfri bund på pizzaen, når du bestiller. Det koster 30 kr. ekstra.'],
    ],
  }),
  '/halal-restaurant-amager': landing({
    title: 'Halal restaurant på Amager | Pizza, burger og steak | Esmeralda',
    description: 'Italiensk halal restaurant på Albaniensgade 6, Amager. Alt kød er 100 % halal-certificeret: pizza, pasta, burgere og steaks. Book bord, eller bestil takeaway.',
    image: '/_campaign/halal.webp', name: 'Halal restaurant på Amager',
    kicker: 'Alt kød er 100 % halal-certificeret', h1: 'Halal restaurant på Amager',
    lead: 'Hos Esmeralda kan du vælge frit fra hele menukortet: Alt kød er halal.',
    text: 'Vi er en italiensk restaurant, et pizzeria og et steakhouse i ét. I stedet for svinekød bruger vi kalveskinke og kalkunbacon, og vi serverer ikke alkohol.',
    alt: 'Halal steak med pommes frites, stenovnspizzaer og pasta hos Esmeralda på Amager', actions: bookFirst + `<a class="lh-btn lh-btn--lg" href="${ORDER}">Bestil online</a>`,
    heading: 'Halal fra hele menukortet', sub: 'Du behøver ikke spørge, om retten kan laves halal. Det er den.',
    cards: [
      ['Halal pizza', '<p class="lh-muted">Stenovnspizza med pepperoni, kylling, oksekød, kalveskinke eller lufttørret oksekød. Fra 79 kr.</p><p><a href="/menu/pizza">Se pizzaerne</a></p>'],
      ['Halal burger', '<p class="lh-muted">Burgere med dansk oksekød, oksemørbrad eller sprød kylling. Fra 99 kr.</p><p><a href="/menu/burger">Se burgerne</a></p>'],
      ['Halal steak', '<p class="lh-muted">Entrecote grillet på lavagrill, oksemørbrad og Black Angus steak.</p><p><a href="/menu/a-la-carte">Se steaks</a></p>'],
      ['Halal pasta', '<p class="lh-muted">Carbonara med kalkunbacon, bolognese, lasagne og penne med kylling eller oksemørbrad.</p><p><a href="/menu/pasta">Se pastaretterne</a></p>'],
    ],
    visit: ['Spis hos os, eller tag maden med hjem', 'Book bord på Albaniensgade 6 få minutter fra Lergravsparken, eller få maden leveret på Amager. Vi laver også halal frostpizza til fryseren derhjemme.', bookFirst + '<a class="lh-btn lh-btn--lg" href="/produkter">Se halal frostpizza</a>'],
    facts: [['Halal', 'Alt kød, 100 % halal-certificeret'], ['Alkohol', 'Serveres ikke'], ADDRESS, HOURS],
    faq: [
      ['Er alt på menukortet halal?', 'Ja, alt vores kød er 100 % halal-certificeret, både på pizzaer og i pasta, burgere og steaks.'],
      ['Bruger I svinekød?', 'Nej. Vi bruger kalveskinke og kalkunbacon i stedet.'],
      ['Serverer I alkohol?', 'Nej, vi serverer ikke alkohol. Vi har mocktails, sodavand og kaffe.'],
      ['Kan man få halal takeaway på Amager?', 'Ja, du kan bestille hele menukortet online til afhentning eller levering på Amager.'],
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
};
