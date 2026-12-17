// Light Esmeralda design, built at response time from the pinned pages. Every light page keeps its
// pinned <head> (consent owner, SEO, JSON-LD, tracking), its cookie-consent fragment and its closing
// scripts (Webflow runtime, admin helpers, Club popup) byte for byte; only the visible page between
// them is new: the shared header and footer around a page-specific <main>. `/anmeldelser` is built
// from the pinned homepage. Styles, fonts, logos and the script live in preview/esmeralda/light and
// are served at /_light/* (see web-design-preview-server.ts). Subpage groups are separate modules
// that build their <main> from the pinned page (LIGHT_GROUPS).
// The test host web.orderfly.dk always shows it; www.esmeraldapizza.dk only once LIGHT_DESIGN_PUBLIC is true.
import { lightBooking } from '@/lib/website-light-booking';
import { infoPages } from '@/lib/website-light-info';
import { LIGHT_PRODUCTS } from '@/lib/website-light-products';
import { menuPages } from '@/lib/website-light-menu';

export const LIGHT_DESIGN_PUBLIC = false;

/** A group of subpages: which paths it owns and the light <main> built from that page's pinned HTML. */
export interface LightGroup { owns(path: string): boolean; main(path: string, html: string): string }
const LIGHT_GROUPS: readonly LightGroup[] = [menuPages, LIGHT_PRODUCTS, infoPages, lightBooking];

/** Light pages served from another pinned page. */
const ALIAS: Readonly<Record<string, string>> = {'/anmeldelser': '/'};
export const isLightRoute = (path: string) => path === '/' || Object.hasOwn(ALIAS, path) || LIGHT_GROUPS.some(group => group.owns(path));
/** The pinned page a light path is built from. */
export const lightSource = (path: string) => ALIAS[path] ?? path;
const TYPES = {css: 'text/css; charset=utf-8', js: 'application/javascript; charset=utf-8', png: 'image/png', woff2: 'font/woff2'} as const;
export const LIGHT_FILES: Readonly<Record<string, {file: string; type: string}>> = Object.fromEntries(
  ['site.css', 'site.js', 'logo-dark.png', 'logo-light.png', 'fraunces.woff2', 'inter.woff2']
    .map(file => [`/_light/${file}`, {file, type: TYPES[file.split('.').pop() as keyof typeof TYPES]}]));

const ORDER = 'https://esmeralda.dully.io/';
const CLUB = 'https://esmeralda.orderfly.dk/club';
const VERSION = 'v=1';
const asset = (id: string) => `/_assets/${id}`;
const pin = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
const phone = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>';
const mail = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>';

const logo = (src: string, width: number, height: number) =>
  `<a class="lh-logo" href="/" aria-label="Esmeralda Pizzeria Italiana – forside"><img src="${src}" alt="" width="${width}" height="${height}"><span>PIZZERIA · ITALIANA</span></a>`;

const header = `<a class="lh-skip" href="#lh-main">Gå til indhold</a>
<div class="lh-strip"><b>Fredag–søndag fra kl. 15</b> · 3 retter · 149 kr. pr. person · Spar op til 33 % · <a href="/bordbooking">Book bord</a></div>
<header class="lh-header"><div class="lh-wrap lh-header__in">
${logo('/_light/logo-dark.png', 170, 37)}
<nav id="lh-menu" class="lh-nav" aria-label="Hovedmenu"><a href="/pages/menukort">Menukort</a><a href="/produkter">Produkter</a><a href="/om-esmeralda-pizza">Om Esmeralda</a><a href="/anmeldelser">Anmeldelser</a><a href="${CLUB}">Pizza Club</a><a href="/kontakt">Kontakt os</a></nav>
<div class="lh-header__cta"><a class="lh-btn" href="/bordbooking">Book bord</a><a class="lh-btn lh-btn--accent" href="${ORDER}">Bestil her</a></div>
<button class="lh-menu-btn" type="button" aria-label="Menu" aria-expanded="false" aria-controls="lh-menu" data-lh-menu-button><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>
</div></header>`;

const footer = `<footer class="lh-footer"><div class="lh-wrap">
<div class="lh-footer__grid">
<div>${logo('/_light/logo-light.png', 150, 32)}<p style="margin-top:14px">En bid af det italienske køkken i hjertet af Amager</p>
<div class="lh-social"><a href="https://www.facebook.com/esmeraldapizza" aria-label="Facebook"><img src="${asset('942b444834cc516189253f8f.svg')}" alt=""></a><a href="https://www.instagram.com/esmeraldapizza.dk" aria-label="Instagram"><img src="${asset('77bbdad7cbe18df8c75a6bd2.svg')}" alt=""></a><a href="https://www.tiktok.com/@esmeraldapizza.dk" aria-label="TikTok"><img src="${asset('ff1e7da5bf5b4fcaf710ab4c.svg')}" alt=""></a></div></div>
<nav aria-labelledby="lh-f-menu"><h2 id="lh-f-menu">Menu</h2><ul><li><a href="/menu/pizza">Pizza</a></li><li><a href="/menu/burger">Burgere</a></li><li><a href="/menu/pasta">Pasta</a></li><li><a href="/menu/a-la-carte">A la carte</a></li></ul></nav>
<nav aria-labelledby="lh-f-info"><h2 id="lh-f-info">Information</h2><ul><li><a href="/om-esmeralda-pizza">Om Esmeralda</a></li><li><a href="/produkter">Produkter</a></li><li><a href="/anmeldelser">Anmeldelser</a></li><li><a href="/kontakt">Kontakt</a></li><li><a href="/bordbooking">Book bord</a></li><li><a href="/faq">FAQ</a></li><li><a href="/nyhedsbrev">Tilmeld nyhedsbrev</a></li><li><a href="https://www.findsmiley.dk/1516306">Kontrolrapport</a></li><li><a href="${CLUB}">Esmeralda Pizza Club</a></li></ul></nav>
<div><h2>Adresse</h2><ul><li><a href="https://maps.app.goo.gl/Dikr6qZoRsSUeesa6">Esmeralda Pizza &amp; Restaurant<br>Albaniensgade 6<br>2300 København S</a></li><li>Tlf: <a href="tel:+4532505040">+45 32 50 50 40</a></li><li>Email: <a href="mailto:info@esmeraldapizza.dk">info@esmeraldapizza.dk</a></li><li>Digifly ApS · Cvr: <a href="https://cvrapi.dk/virksomhed/dk/d2dk-invest-aps/43429256">43429256</a></li></ul></div>
</div>
<div class="lh-legal"><span>© 2026 Digifly ApS. Alle rettigheder forbeholdes.</span><a href="/privatlivspolitik">Privatlivspolitik</a><a href="/handelsbetingelser">Handelsbetingelser</a><a href="#" flowappz-cookie-command="manage-settings">Cookieindstillinger</a></div>
</div></footer>
<nav class="esmeralda-mobile-cta lh-bar" aria-label="Hurtige handlinger"><a class="lh-btn" href="/bordbooking">Book bord</a><a class="lh-btn lh-btn--accent" href="${ORDER}">Bestil her</a></nav>`;

const dishes: [string, string, string, string, string][] = [
  ['Margherita', 'a81cbf05056826018ffd101d.avif', 'Tomatsauce, mozzarella, oregano, basilikumblade og olivenolie bagt i gas-stenovn.', '79', 'Stenovnspizza Margherita'],
  ['Pepperoni', '71613501937b5dd498db67f8.avif', 'Tomatsauce, mozzarella, oregano og pepperoni bagt i gas-stenovn.', '99', 'Stenovnspizza Pepperoni'],
  ['Penne al Pollo', '7c4237d704dc23d1f6b0f96d.avif', 'Penne pasta med stegt kyllingebryst, paprika og tomatflødesauce.', '115', 'Penne al Pollo'],
  ['Spaghetti alla Carbonara', '7d572fcdf23fffcd3c4f4165.avif', 'Spaghetti med kalkunbacon, æg, høvlet parmesan og flødesauce.', '115', 'Spaghetti alla Carbonara'],
  ['Esmeralda Burger', 'a9dde279b25255807f2f976f.avif', '100 % dansk oksekød med frisk rucola, tomater, smeltet mozzarella samt Esmeraldas pesto-mayo.', '99', 'Esmeralda Burger'],
  ['Black Angus Steak', 'ad2683abbe575d32fdf2d35a.avif', 'Grillet Black Angus steak på 230 gram med hasselback kartofler eller pommes frites, rucolasalat og grøntsager.', '259', 'Black Angus Steak'],
];

const home = `<main id="lh-main">
<section class="lh-wrap lh-hero">
<div class="lh-hero__text">
<p class="lh-kicker">Lige ved Lergravsparken</p>
<h1 class="lh-serif">Esmeralda Pizza &amp; Restaurant</h1>
<p class="lh-hero__lead lh-muted">Oplev autentisk italiensk mad på Amager lavet af vores italienske kok – spis i restauranten, hent selv eller få det leveret.</p>
<div class="lh-actions"><a class="lh-btn lh-btn--accent lh-btn--lg" href="${ORDER}">Bestil her</a><a class="lh-btn lh-btn--lg" href="/pages/menukort">Se menukortet</a></div>
</div>
<div class="lh-hero__media"><img src="${asset('71613501937b5dd498db67f8.avif')}" alt="Stenovnspizza Pepperoni fra Esmeralda" width="1200" height="675" fetchpriority="high">
<a class="lh-badge" href="${ORDER}"><small>Hver tirsdag</small><strong>Pizza Pazza 59 kr.*</strong></a></div>
</section>

<section class="lh-wrap lh-offers" aria-label="Tilbud"><div class="lh-grid">
<article class="lh-card"><img src="/_campaign/3-retter-149-1200.webp" alt="Tomatsuppe og bruschetta, pepperonipizza og pasta, og hjemmelavet tiramisu" loading="lazy" width="1200" height="360"><div class="lh-card__body">
<p class="lh-kicker">Fredag–søndag fra kl. 15</p><h2 class="lh-serif lh-card__title">3 retter · 149 kr. pr. person</h2>
<p class="lh-muted">Bruschetta eller tomatsuppe, valgfri stenovnspizza eller pasta og hjemmelavet tiramisu. Spar op til 33 %. Kun i restauranten · Alt er halal.</p>
<a class="lh-link" href="/bordbooking">Book bord</a></div></article>
<article class="lh-card"><img src="${asset('a81cbf05056826018ffd101d.avif')}" alt="Stenovnspizza Margherita" loading="lazy" width="1200" height="675"><div class="lh-card__body">
<p class="lh-kicker">Frokosttilbud</p><h2 class="lh-serif lh-card__title">Frokostpizza + sodavand til kun 70,-</h2>
<a class="lh-link" href="${ORDER}">Bestil nu</a></div></article>
<article class="lh-card lh-card--accent"><div style="display:flex;flex-direction:column;gap:8px">
<p class="lh-kicker">Tirsdagstilbud</p><h2 class="lh-serif" style="font-size:40px;line-height:1.1">Pizza Pazza</h2>
<p style="font-size:17px">Hver tirsdag kan du købe vores populære pizzaer til kun 59 kr.*</p></div>
<a class="lh-btn lh-btn--dark" href="${ORDER}">Bestil her</a></article>
</div></section>

<section class="lh-wrap lh-reviews" aria-labelledby="lh-reviews-h" data-lh-review-section hidden>
<div class="lh-head"><h2 id="lh-reviews-h" class="lh-serif lh-h2">Kundernes anmeldelser</h2><a class="lh-link" href="/anmeldelser">Se alle anmeldelser</a></div>
<div class="lh-grid" data-lh-reviews="3"></div>
</section>

<section class="lh-band lh-section" aria-labelledby="lh-dishes-h"><div class="lh-wrap">
<div class="lh-head"><div><h2 id="lh-dishes-h" class="lh-serif lh-h2">Vi anbefaler</h2><p class="lh-muted">Seks populære favoritter fra vores menukort – fra stenovnspizza og pasta til burger og Black Angus steak.</p></div><a class="lh-link" href="/pages/menukort">Se hele menukortet</a></div>
<div class="lh-dishes">${dishes.map(([name, image, text, price, alt]) => `
<article class="lh-dish"><img src="${asset(image)}" alt="${alt} fra Esmeralda" loading="lazy" width="1200" height="675"><h3 class="lh-serif">${name}</h3><p>${text}</p>
<div class="lh-dish__foot"><span class="lh-price">${price} kr.</span><a class="lh-btn lh-btn--accent" href="${ORDER}" aria-label="Bestil ${name}">Bestil</a></div></article>`).join('')}
</div></div></section>

<section class="lh-wrap lh-section" aria-labelledby="lh-club-h"><div class="lh-club">
<div class="lh-club__text">
<p class="lh-kicker">Esmeralda Pizza Club</p>
<h2 id="lh-club-h" class="lh-serif">God pizza. Gode fordele.</h2>
<p class="lh-club__lead">Din lokale pizza. Dit digitale stempelkort. Saml 8 stempler og få en gratis pizza.</p>
<ol class="lh-steps">
<li><span>1</span><div><b>Bliv en del af klubben</b><small>Tilmeld dig gratis og få dit digitale kort. Som nyt medlem starter du med ét velkomststempel.</small></div></li>
<li><span>2</span><div><b>Vis dit kort hos os</b><small>Vis din Club-QR ved betalingen. Få ét stempel ved køb fra 100 kr. Rabatkøb og bestillinger via Wolt og Uber Eats giver ikke stempler.</small></div></li>
<li><span>3</span><div><b>Nyd din belønning</b><small>Otte stempler bliver til en gratis pizza. Dit kort er altid lige ved hånden på mobilen.</small></div></li>
</ol>
<div class="lh-actions"><a class="lh-btn lh-btn--accent lh-btn--lg" href="${CLUB}/tilmeld">Bliv medlem gratis</a><a class="lh-btn lh-btn--lg" style="border-color:#fff" href="${CLUB}/login">Allerede medlem? Log ind</a></div>
<p class="lh-fine">Gratis medlemskab fra 15 år. Kræver tilmelding til nyhedsbrevet. Velkomstbonussen gives én gang. <a href="${CLUB}/vilkaar">Se Club-vilkårene</a></p>
</div>
<img src="${asset('9cd59357594e89254dbf314d.avif')}" alt="Stenovnspizza og et digitalt stempelkort" loading="lazy" width="1400" height="933">
</div></section>

<section class="lh-wrap lh-split lh-frost" style="padding-bottom:80px" aria-labelledby="lh-frost-h">
<img src="/_frost/produkter-hero.webp" alt="Esmeralda halal frostpizza: Kylling, Pepperoni, Sucuk og Kebab" loading="lazy" width="1100" height="1100">
<div class="lh-split__text"><p class="lh-kicker">Produkter</p><h2 id="lh-frost-h" class="lh-serif lh-h2">Esmeralda halal frostpizza</h2>
<p class="lh-muted">Kylling, Pepperoni, Sucuk og Kebab – stenovnsbagt og klar til fryseren derhjemme.</p>
<div class="lh-actions"><a class="lh-btn" href="/produkter">Se produkterne</a></div></div>
</section>

<section class="lh-band lh-section" aria-labelledby="lh-about-h"><div class="lh-wrap">
<h2 id="lh-about-h" class="lh-serif lh-h2" style="margin-bottom:24px">Ægte italiensk håndværk og råvarer i topkvalitet</h2>
<div class="lh-about">
<div style="display:flex;flex-direction:column;gap:16px">
<p>Hos Esmeralda Pizza kombinerer vi stolte italienske traditioner med moderne kvalitet. Vores italienske kok, Antonio, bager sprøde stenovnspizzaer i vores gas-stenovn og serverer saftige Black Angus steaks samt bl.a. hjemmelavede burgere og frisk pasta. Som en af de førende italienske restauranter på Amager går vi aldrig på kompromis med smagen. Uanset om du vil spise i vores hyggelige omgivelser i København S eller ønsker hurtig pizza levering, er vi klar til at servere en bid af Italien for dig.</p>
<h3 class="lh-serif" style="font-size:22px">Nem og hurtig take away på hele Amager</h3>
<p>Vi leverer til hele Amagerbro, Islands Brygge og resten af Amager. Bestil din take away online her på siden og få maden leveret direkte fra vores køkken. Vi er stolte af at være det foretrukne pizzaria på Amager for dem, der sætter pris på friske råvarer og god service.</p>
<h3 class="lh-serif" style="font-size:22px">Bestil din mad direkte her og spar gebyrerne</h3>
<p>Vi anbefaler, at du bestiller din mad direkte gennem vores hjemmeside. Det sikrer dig de skarpeste priser, og vi kan levere din yndlingsmad endnu hurtigere. Du kan også vælge at afhente i restauranten.</p>
</div>
<div style="display:flex;flex-direction:column;gap:16px"><h3 class="lh-serif" style="font-size:22px">Hvorfor vælge Esmeralda Pizza?</h3>
<ul>
<li><b>Hjemmelavet kvalitet:</b> Vores dej langtidshæves for den perfekte bund, og vi bruger kun udvalgte råvarer af høj kvalitet.</li>
<li><b>Stort udvalg:</b> Fra klassiske pizzaer, steak og burgere til lækre pastaretter og tiramisu.</li>
<li><b>Hurtig levering:</b> Bestil direkte hos os for hurtig levering på hele Amager eller afhent selv i restauranten.</li>
<li><b>Spis i hyggelige omgivelser:</b> Nyd din mad i vores restaurant – uanset om det bare er dig, eller I er et stort selskab.</li>
</ul></div>
</div></div></section>

<section class="lh-sand lh-section" aria-labelledby="lh-visit-h"><div class="lh-wrap lh-split lh-visit">
<div class="lh-split__text">
<p class="lh-kicker">Besøg os på Albaniensgade 6</p>
<h2 id="lh-visit-h" class="lh-serif lh-h2">En bid af det italienske køkken i hjertet af Amager</h2>
<p class="lh-muted">Nyd din pizza, pasta, steak eller burger i hyggelige omgivelser – afslappet, familievenligt og med plads til alle. Vi leverer til hele Amagerbro, Islands Brygge og resten af Amager.</p>
<ul class="lh-contact">
<li>${pin}<a href="https://maps.app.goo.gl/yxacD5cSYV6m3xm67">Albaniensgade 6, 2300 København S</a></li>
<li>${phone}<a href="tel:+4532505040">+45 32 50 50 40</a></li>
<li>${mail}<a href="mailto:info@esmeraldapizza.dk">info@esmeraldapizza.dk</a></li>
</ul>
<div class="lh-actions"><a class="lh-btn lh-btn--accent" href="${ORDER}">Bestil levering</a><a class="lh-btn" href="/bordbooking">Book bord</a><a class="lh-btn" href="https://maps.app.goo.gl/yxacD5cSYV6m3xm67">Find vej</a></div>
</div>
<img src="${asset('e5b6930c7e8a4c02f7550386.avif')}" alt="Indgangen til Esmeralda Pizza &amp; Restaurant på Albaniensgade 6" loading="lazy" width="1020" height="1020">
</div></section>
</main>`;

const reviews = `<main id="lh-main" class="lh-page">
<a class="lh-back" href="/"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg>Til forsiden</a>
<div style="display:flex;flex-direction:column;gap:12px"><p class="lh-kicker">Esmeralda Pizza &amp; Restaurant</p><h1 class="lh-serif">Anmeldelser</h1>
<p class="lh-muted" style="font-size:18px">Her vises anmeldelser, som restauranten har godkendt til offentlig visning.</p></div>
<p class="lh-status" role="status" data-lh-status hidden></p>
<div class="lh-review-list" data-lh-reviews="0"></div>
<button class="lh-btn lh-btn--lg lh-more" type="button" data-lh-more hidden>Vis flere anmeldelser</button>
</main>`;

const REVIEWS_TITLE = 'Anmeldelser | Esmeralda Pizza &amp; Restaurant';
const REVIEWS_DESCRIPTION = 'Læs hvad gæsterne siger om Esmeralda Pizza &amp; Restaurant på Albaniensgade 6 på Amager.';

/** Replaces every occurrence of `from`, which must occur exactly `count` times. */
function swap(html: string, from: string, to: string, count = 1) {
  const parts = html.split(from);
  if (parts.length - 1 !== count) throw new Error(`Light design source changed: "${from.slice(0, 60)}"`);
  return parts.join(to);
}
/** The complete element starting at `start`, which must open a <div>. */
function divAt(html: string, start: number) {
  const tag = /<\/?div\b[^>]*>/g;
  tag.lastIndex = start;
  let depth = 0;
  for (let m = tag.exec(html); m; m = tag.exec(html)) {
    depth += m[0][1] === '/' ? -1 : 1;
    if (depth === 0) return html.slice(start, tag.lastIndex);
  }
  throw new Error('Light design source changed: unbalanced consent fragment');
}

/** Keeps the pinned head (plus the light stylesheet), consent fragment and closing scripts around a new body. */
export function lightShell(source: string, main: string, head: (head: string) => string = h => h): string {
  const body = /<body( class="([^"]*)")?>/.exec(source);
  const consentAt = source.indexOf('<div flowappz-cookie-consent-container="true" class="flowappz-cookie-consent">');
  const consent = consentAt < 0 ? '' : divAt(source, consentAt);
  // The closing scripts follow the consent fragment (and the old mobile button on the pages that have one).
  const tailAt = consent ? source.indexOf('<script', consentAt + consent.length) : -1;
  if (!body || tailAt < 0 || source.lastIndexOf('<body') !== body.index) throw new Error('Light design source changed: page structure');
  const pinnedHead = swap(source.slice(0, body.index), '</head>', `<link rel="preload" href="/_light/fraunces.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/_light/site.css?${VERSION}"></head>`);
  return head(pinnedHead) + `<body class="${body[2] ? body[2] + ' ' : ''}lh">\n<div class="lh-root">` + header + '\n' + main + '\n' + footer + '</div>\n'
    + consent + `\n<script defer src="/_light/site.js?${VERSION}"></script>` + source.slice(tailAt);
}

/** The light page for `path` (isLightRoute), built from the pinned HTML of lightSource(path). */
export function lightPage(path: string, source: string): string {
  if (path === '/') return lightShell(source, home);
  if (path === '/anmeldelser') return lightShell(source, reviews, head => swap(swap(swap(head,
    'Pizza på Amager | Esmeralda Pizza &amp; Restaurant', REVIEWS_TITLE, 3),
    'Nyd stenovnspizza, pasta, burgere og steaks hos Esmeralda på Albaniensgade 6 på Amager. Se menukortet, bestil takeaway eller book bord online.', REVIEWS_DESCRIPTION, 3),
    '<link href="https://www.esmeraldapizza.dk" rel="canonical"/>', '<link href="https://www.esmeraldapizza.dk/anmeldelser" rel="canonical"/>'));
  const group = LIGHT_GROUPS.find(candidate => candidate.owns(path));
  if (!group) throw new Error(`Light design: no light page for ${path}`);
  return lightShell(source, group.main(path, source));
}
