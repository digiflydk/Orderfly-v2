# QR-menukort: den offentlige side

Del C5 i [analyse og plan](analyse-og-plan.md). Gæsten scanner en QR-kode ved bordet og læser afdelingens menukort på mobilen, som en app. Siden er kun til at læse i: ingen bestilling, ingen kurv og ingen "Bestil online".

## Adresse

- På brandets eget domæne: `https://{brand}.orderfly.dk/menukort/{afdeling}`, fx `https://esmeralda.orderfly.dk/menukort/amager`.
- Middleware omskriver `/menukort/amager` til `/{brand}/menukort/amager` (`brandSubdomainRewrite`, se [brand-subdomains.md](../brand-subdomains.md)). Den lange form `https://orderfly.dk/esmeralda/menukort/amager` virker også.
- Siden er `src/app/[brandSlug]/menukort/[locationSlug]/page.tsx`. Den ligger bevidst ikke under `[brandSlug]/[locationSlug]`, hvis layout tilføjer webshoppens bestillingshoved.
- `menukort` er en reserveret afdelingsadresse (`RESERVED_LOCATION_SLUGS`), så en afdeling kan ikke skjule siden.
- Brand-layoutet giver cookie-banner, analytics og brandfarver. Webshoppens sidefod vises ikke på menukortet (`layout-client.tsx`), fordi kortet fylder hele skærmen.

## Hvornår vises kortet

Indlæseren er `loadPublicMenuCard` i `src/lib/menu-card/public.ts` (kun server). Siden giver 404, når:

- brandet er ukendt, eller afdelingen er ukendt, inaktiv eller hører til et andet brand;
- brandet er suspenderet (brand-layoutet viser da sin "midlertidigt lukket"-side);
- kortdokumentet `brands/{brandId}/menuCards/{locationId}` mangler, ikke kan valideres med `menuCardInputSchema`, eller dets `brandId`/`locationId` ikke passer til stien;
- kortet ikke er publiceret (`published: false`), undtagen ved forhåndsvisning (se nedenfor);
- ingen af kortets retter kan vises (inaktive, slettede, testdata, `comboOnly` eller andre afdelingers).

Retter, priser og billeder kommer fra `getMenuForRender` (samme cachede katalog som webshoppen), allergener fra `getPublicAllergens` (`src/lib/server/public-allergens.ts`, samme kilde som `/api/public/allergens`). Siderne dannes med `buildMenuCardView` på dansk og engelsk på serveren; browseren får kun de færdige visninger.

## Forhåndsvisning

`?preview=1` viser et upubliceret kort, men kun til en medarbejder, der er logget ind og har `orderfly.menu_cards:view` for brandet og afdelingen (`requireOrderflyAccess`). Kortet læses da uden cache, og øverst står "Forhåndsvisning – ikke publiceret". Uden adgang opfører siden sig som uden `?preview=1`: et publiceret kort vises normalt, et upubliceret giver 404. Login-cookien gælder kun på orderfly.dk, så forhåndsvisningen åbnes på `orderfly.dk/{brand}/menukort/{afdeling}?preview=1` (admin-knappen gør det).

## Gæsteflow

1. **Forside (fuld skærm):** forsidens ret fylder skærmen (billeder uden baggrund vises hele på en mørk baggrund, fotos fylder hele skærmen under en mørk toning), med brandnavn og sprogknap øverst, "Menukort" og "{afdeling} · 3 kategorier" nederst og knappen "Åbn menukortet" fast i bunden. Forsiden scroller ikke.
2. **Kategorier:** én række pr. kategori med billede, titel og antal retter ("11 retter", "1 ret"). Et tryk åbner kategorien. Her sidder også sprogknappen.
3. **Kategoriside:** hver kategori er én side med alle dens retter, som man scroller ned igennem (alle pizzaer på pizzasiden, næste side er den næste kategori osv.). Kategorier uden beskrivelser (drikkevarer) vises kompakt. Øverst står kategoriens navn og "1 af 3" fast, mens man scroller. Navigationen sidder fast i bunden af skærmen og er altid synlig: først "Kategorier" (tilbage til oversigten; kun ikonet på telefoner under 360 px), så forrige kategori og en stor "Næste {kategori}"-knap. På sidste kategori er "Næste" slået fra. Man kan også swipe til siden eller bruge piletasterne. En ny kategori starter øverst med fokus på dens overskrift, "Tilbage" fra kategorioversigten fører tilbage til samme sted på siden, og skiftet animeres ikke ved "reducér bevægelse". Der er ingen sideminiaturer.
4. **Ret:** et tryk åbner et ark med stort billede, navn, pris, beskrivelse, "Vegetar" og allergener. Er der ingen allergener registreret, vises allergenfeltet ikke. Arket har én "Tilbage"-knap og lukkes også med Escape, krydset eller et tryk udenfor.

Retter uden billede vises uden billede. Prisen skrives "95 kr."; en pris på 0 skrives "Inkl." ("Incl." på engelsk).

## Cookie-banner

På menukortet vises cookie-banneret som én smal linje (56 px) øverst i stedet for nederst (`CookieConsent` med `bar`, valgt i `src/app/[brandSlug]/layout-client.tsx`), så "Åbn menukortet" og bundnavigationen altid kan ses. Linjen har brandets cookie-overskrift (fx "Vi bruger cookies", på op til to linjer, også ved 320 px) og de samme tre valg: tilpas (brandets `customize_button`-tekst), "Afvis valgfrie" og "Accepter alle". Så længe linjen vises, starter hele menukortet (også forhåndsvisnings-banneret og den faste titellinje) under den. Resten af webshoppen beholder sit banner nederst.

## Sprog

- Dansk er standard. `?lang=en` åbner kortet på engelsk.
- Er telefonen sat til engelsk, og er sproget ikke valgt i linket, vises forslaget "Your phone is in English. Show the menu in English?" med "Yes" og luk. Gæsten skiftes aldrig automatisk.
- Sprogknappen (DA/EN) på forsiden og kategorioversigten skifter med det samme; man kommer tilbage til den samme kategori. Valget huskes, mens siden er åben.
- Tekster på siden står i `menuCardCopy` (`src/lib/menu-card/presentation.ts`). Retter, kategorier og allergener vises på engelsk: en tekst skrevet af en person, ellers den automatiske oversættelse (`brands/{brandId}/menuCardTranslations/{locationId}`, se `admin.md`), ellers den danske tekst, indtil oversættelsen er klar. Mangler der engelsk, oversætter siden det, mens den indlæses (højst 8 sekunder, højst én gang pr. kort hvert 10. minut), så den første gæst allerede ser engelsk; tager det længere, vises dansk. Det sker ikke efter svaret, fordi App Hosting stopper arbejde, når svaret er sendt (1.10.2). Test: `tests/unit/menu-card.cjs` og `tests/unit/menu-card-public.cjs`.
- Sidens rod får `lang="da"` eller `lang="en"`.

## Tilgængelighed

Alle handlinger er rigtige knapper på mindst 44 × 44 px, ikonknapper har et navn (fx "Forrige kategori", "Kategorier", "Skift sprog til engelsk"); næste-knappen hedder "Næste: {kategori}", og bundlinjen er et `nav`-område med navnet "Bladr i menukortet". Ret-arket er en `dialog` med fokus i arket, Tab bliver i arket, og fokus går tilbage til retten, når det lukkes. Ved skift af skærm flyttes fokus til skærmens overskrift.

## Cache og ydelse

- Kortdokumentet caches med `unstable_cache` i højst 60 sekunder, nøglet på brand og afdeling, med tagget `storefront`. Et publiceret eller ændret kort vises derfor senest efter et minut (admin-modulet revaliderer ikke, se `admin.md`).
- Katalog og allergener bruger webshoppens egne caches (60 sekunder, tag `storefront`). Forhåndsvisning læser kortet uden cache. De automatiske oversættelser læses uden cache ved hvert besøg (ét dokument): en cache, der fornyes i baggrunden, blev aldrig fornyet på App Hosting, så gæster så dansk, selvom oversættelsen var gemt (1.10.2).
- Kategorisiderne bruger den lille billedstørrelse (`thumb`, 192 px for Esmeraldas billeder uden baggrund) med `loading="lazy"`; arket bruger den store. Kun forsidens billede hentes med det samme.
- Ingen nye biblioteker. Overskrifterne bruger Playfair Display, hvis den findes på enheden, ellers Georgia; der hentes ingen eksterne skrifttyper.

## SEO

Siden har titlen "Menukort – {brand} {afdeling}", en beskrivelse og må indekseres (`index, follow`), så den består SEO-tjekket i Lighthouse/PageSpeed (`is-crawlable`; ejerens ønske, release 1.9.0). Dens canonical er afdelingens webshop-menu (`https://{brand}.orderfly.dk/{afdeling}`, samme som `storefrontMenuMetadata`), så søgemaskiner (canonical er et hint) samler signalerne på én side pr. restaurant, og kortet konkurrerer ikke med webshoppen. Den står ikke i `sitemap.xml`. Forhåndsvisning (`?preview=1`) og ugyldige adresser er `noindex, nofollow`. Metadata dannes af `menuCardMetadata` i `src/lib/storefront-seo.ts` og testes i `tests/unit/storefront-seo.cjs`.

## Test

- `tests/unit/menu-card-public.cjs`: indlæseren (upubliceret giver 404, forhåndsvisning kræver rettighed og går uden om cachen, forkert brand/afdeling og ugyldigt dokument giver 404), pris- og antalstekster samt omskrivningen af `/menukort/{afdeling}`.
- `tests/unit/menu-card-browser.cjs`: den rigtige klient-komponent med visninger bygget af `buildMenuCardView` ved 320 og 390 px: fuldskærms-forside med knappen i bunden (både billede uden baggrund og foto under toning), kategorier med antal retter, én side pr. kategori med alle retter, titellinjen der bliver stående ved scroll (også under forhåndsvisnings-banneret og cookie-linjen), bundnavigationen der altid står nederst (også ved 320 px med hele næste kategorinavn), skift med knapper, "Næste", swipe og taster, fokus på den nye kategori, "Tilbage" til samme sted på siden, ingen sideminiaturer, ret-ark med fokus og Escape, intet allergenfelt uden allergener, ret uden billede, sprogskift, engelsk forslag, `?lang=en`, forhåndsvisnings-banner, reduceret bevægelse og ingen bestillingsknapper. Server-siden selv (Firestore og session) dækkes af unit-testen, ikke af browsertesten.
