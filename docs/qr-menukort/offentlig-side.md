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
- ingen af kortets retter og menuer kan vises (inaktive, slettede, testdata, `comboOnly` eller andre afdelingers; se "Menuer" nedenfor).

Retter, priser og billeder kommer fra `getMenuForRender` (samme cachede katalog som webshoppen), menuer fra `storefrontRows('comboMenus', …)` (webshoppens cachede læsning af afdelingens aktive Combo Deals), allergener fra `getPublicAllergens` (`src/lib/server/public-allergens.ts`, samme kilde som `/api/public/allergens`). Siderne dannes med `buildMenuCardView` på dansk og engelsk på serveren; browseren får kun de færdige visninger.

## Forhåndsvisning

`?preview=1` viser et upubliceret kort, men kun til en medarbejder, der er logget ind og har `orderfly.menu_cards:view` for brandet og afdelingen (`requireOrderflyAccess`). Kortet læses da uden cache, og øverst står "Forhåndsvisning – ikke publiceret". Uden adgang opfører siden sig som uden `?preview=1`: et publiceret kort vises normalt, et upubliceret giver 404. Login-cookien gælder kun på orderfly.dk, så forhåndsvisningen åbnes på `orderfly.dk/{brand}/menukort/{afdeling}?preview=1` (admin-knappen gør det).

## Gæsteflow

1. **Forside (fuld skærm):** forsidens ret fylder skærmen (billeder uden baggrund vises hele på en mørk baggrund, fotos fylder hele skærmen under en mørk toning), med brandnavn og sprogknap øverst, "Menukort" og "{afdeling} · 3 kategorier" nederst og knappen "Åbn menukortet" fast i bunden. Forsiden scroller ikke.
2. **Kategorier:** én række pr. kategori med billede, titel og antal retter ("11 retter", "1 ret"). Et tryk åbner kategorien. Her sidder også sprogknappen.
3. **Kategoriside:** hver kategori er én side med alle dens retter, som man scroller ned igennem (alle pizzaer på pizzasiden, næste side er den næste kategori osv.). Kategorier uden beskrivelser (drikkevarer) vises kompakt. Øverst står kategoriens navn og "1 af 3" fast, mens man scroller. Navigationen sidder fast i bunden af skærmen og er altid synlig: først "Kategorier" (tilbage til oversigten; kun ikonet på telefoner under 360 px), så forrige kategori og en stor "Næste {kategori}"-knap. På sidste kategori er "Næste" slået fra. Man kan også swipe til siden eller bruge piletasterne. En ny kategori starter øverst med fokus på dens overskrift, "Tilbage" fra kategorioversigten fører tilbage til samme sted på siden, og skiftet animeres ikke ved "reducér bevægelse". Der er ingen sideminiaturer.
4. **Ret:** et tryk åbner et ark med stort billede, navn, pris, beskrivelse, "Vegetar" og allergener. Er der ingen allergener registreret, vises allergenfeltet ikke. Arket har én "Tilbage"-knap og lukkes også med Escape, krydset eller et tryk udenfor.

## Menuer (Combo Deals)

En kategori kan ud over retter indeholde menuer (`comboMenus`, oprettet under Combo Deals). Menuerne står efter kategoriens retter, og en menu kan også være forsidens billede.

- **Hvornår vises en menu:** når den er aktiv, hører til brandet, har afdelingen i sine afdelinger (`locationIds`), ikke er testdata og er inden for sin start- og slutdato (`menuCardComboVisible` i `src/lib/menu-card/pages.ts`, med `comboEligible`). Ugedage og tidsrum skjuler den **ikke** (ejerbeslutning 2026-12-14: menuen vises hele dagen). Som i webshoppen skjules en menu også, hvis en af dens retter ikke længere sælges i afdelingen. En skjult menu bliver i opsætningen.
- **I listen** vises den som en ret: navn (`comboName`), pris (`pickupPrice`; restaurantprisen er afhentningsprisen), billede (`imageUrl`), beskrivelse og en kort tidslinje.
- **Tidslinjen** dannes af `activeDays` og `activeTimeSlots` (`menuCardComboSchedule` i `presentation.ts`) på dansk og engelsk, fx "Alle dage kl. 11–15" / "Every day 11:00–15:00", "Alle dage fra kl. 15" / "Every day from 15:00" og "Fre–søn fra kl. 15" / "Fri–Sun from 15:00". Et tidsrum, der slutter 23:59 eller ved (eller efter) afdelingens seneste lukketid de dage, skrives "fra kl. 15"; et, der starter 00:00, skrives "til kl. 15". Sammenhængende dage skrives som et interval (også hen over søndag), andre med komma. En menu, der gælder hele dagen alle dage, har ingen tidslinje.
- **Arket** viser tidslinjen, beskrivelsen og "Menuen indeholder" med én linje pr. produktgruppe: gruppenavn og de retter, man kan vælge (også `comboOnly`-retter), fx "Vælg pizza: Margherita · Italiana · Hawaii". Gruppenavne vises, som de står. Menuer har ingen allergener og intet "Vegetar"-mærke på kortet.
- **Engelsk:** menuens navn, beskrivelse og gruppenavne bruger den engelske tekst, Orderfly har lagt på kortet i en release, som kortets andre tekster (der findes ingen person-skrevne engelske felter på Combo Deals); retternes navne bruger deres engelske tekst. Uden gemt oversættelse vises dansk.
- **Kun i restauranten** (`dineInOnly`, afkrydsning på Combo Deal): menuen vises på kortet som andre menuer, men webshoppen viser den ikke, og kurv-gendannelse og checkout afviser den på serveren (`comboEligible` afviser altid `dineInOnly`; kortet slår kun det tjek fra). Bruges til menuer, der kun gælder ved bordet, fx 3-retters menuerne.
- Menuer kan ikke bestilles fra kortet; bestilling, kurv og checkout er uændrede.

Retter uden billede vises uden billede. Prisen skrives "95 kr."; en pris på 0 skrives "Inkl." ("Incl." på engelsk).

## Kort uden billeder

Er **Vis billeder af retterne** slået fra i admin (`showImages: false`, se `admin.md`), sætter `buildMenuCardView` billedet til `null` på alle retter, menuer og kategorier, og visningen får `images: false`. Gæsten ser et klassisk menukort: ingen billeder i kategorioversigten (og ingen tomme billedfelter), på kategorisiderne eller i rettens ark, og teksten over retterne er "Tryk på en ret for detaljer" / "Tap a dish for details" i stedet for "… for billede og detaljer". Forsidens billede vises stadig. Forhåndsvisningen (`?preview=1`) følger indstillingen. Kort uden feltet viser billeder.

## Cookie-banner

På menukortet vises cookie-banneret som én smal linje (56 px) øverst i stedet for nederst (`CookieConsent` med `bar`, valgt i `src/app/[brandSlug]/layout-client.tsx`), så "Åbn menukortet" og bundnavigationen altid kan ses. Linjen har brandets cookie-overskrift (fx "Vi bruger cookies", på op til to linjer, også ved 320 px) og de samme tre valg: tilpas (brandets `customize_button`-tekst), "Afvis valgfrie" og "Accepter alle". Så længe linjen vises, starter hele menukortet (også forhåndsvisnings-banneret og den faste titellinje) under den. Resten af webshoppen beholder sit banner nederst.

## Sprog

- Dansk er standard. `?lang=en` åbner kortet på engelsk.
- Er telefonen sat til engelsk, og er sproget ikke valgt i linket, vises forslaget "Your phone is in English. Show the menu in English?" med "Yes" og luk. Gæsten skiftes aldrig automatisk.
- Sprogknappen (DA/EN) på forsiden og kategorioversigten skifter med det samme; man kommer tilbage til den samme kategori. Valget huskes, mens siden er åben.
- Tekster på siden står i `menuCardCopy` (`src/lib/menu-card/presentation.ts`). Retter, kategorier og allergener vises på engelsk: en tekst skrevet af en person, ellers den engelske tekst, Orderfly har lagt på kortet i en release (`brands/{brandId}/menuCardTranslations/{locationId}`, se `admin.md`), ellers den danske tekst. Siden kalder aldrig AI og skriver intet (1.11.1). Test: `tests/unit/menu-card.cjs` og `tests/unit/menu-card-public.cjs`.
- Sidens rod får `lang="da"` eller `lang="en"`.

## Tilgængelighed

Alle handlinger er rigtige knapper på mindst 44 × 44 px, ikonknapper har et navn (fx "Forrige kategori", "Kategorier", "Skift sprog til engelsk"); næste-knappen hedder "Næste: {kategori}", og bundlinjen er et `nav`-område med navnet "Bladr i menukortet". Ret-arket er en `dialog` med fokus i arket, Tab bliver i arket, og fokus går tilbage til retten, når det lukkes. Ved skift af skærm flyttes fokus til skærmens overskrift.

## Cache og ydelse

- Kortdokumentet caches med `unstable_cache` i højst 60 sekunder, nøglet på brand og afdeling, med tagget `storefront`. Et publiceret eller ændret kort vises derfor senest efter et minut (admin-modulet revaliderer ikke, se `admin.md`).
- Katalog og allergener bruger webshoppens egne caches (60 sekunder, tag `storefront`). Forhåndsvisning læser kortet uden cache. De gemte engelske tekster læses uden cache ved hvert besøg (ét dokument): en cache, der fornyes i baggrunden, bliver afbrudt på App Hosting, når svaret er sendt, så gæster så dansk, selvom oversættelsen var gemt (1.11.1).
- Kategorisiderne bruger den lille billedstørrelse (`thumb`, 192 px for Esmeraldas billeder uden baggrund) med `loading="lazy"`; arket bruger den store. Kun forsidens billede hentes med det samme.
- Ingen nye biblioteker. Overskrifterne bruger Playfair Display, hvis den findes på enheden, ellers Georgia; der hentes ingen eksterne skrifttyper.

## SEO

Siden har titlen "Menukort – {brand} {afdeling}", en beskrivelse og må indekseres (`index, follow`), så den består SEO-tjekket i Lighthouse/PageSpeed (`is-crawlable`; ejerens ønske, release 1.9.0). Dens canonical er afdelingens webshop-menu (`https://{brand}.orderfly.dk/{afdeling}`, samme som `storefrontMenuMetadata`), så søgemaskiner (canonical er et hint) samler signalerne på én side pr. restaurant, og kortet konkurrerer ikke med webshoppen. Den står ikke i `sitemap.xml`. Forhåndsvisning (`?preview=1`) og ugyldige adresser er `noindex, nofollow`. Metadata dannes af `menuCardMetadata` i `src/lib/storefront-seo.ts` og testes i `tests/unit/storefront-seo.cjs`.

**Linkvisning ved deling (#961, release 1.14.0).** Et delt link til kortet (WhatsApp, Messenger, sms) viser kortets titel, beskrivelse og et stort billede (`og:*`, `twitter:card` `summary_large_image`) med kortets egen adresse som `og:url`. Billedet er det første brugbare af forsidebilledet og rettenes billeder i kortets rækkefølge: en https-adresse eller en sti på sitet (Esmeraldas egne billeder, `/images/...`), som gøres absolut med kortets værtsnavn; inline-billeder springes over, og uden brugbart billede er visningen kun tekst. Forhåndsvisning og ugyldige adresser får ingen linkvisning. Felterne dannes af `menuCardShareMetadata` i `src/lib/menu-card/presentation.ts` (testet i `tests/unit/menu-card-public.cjs`); siden og metadata deler én indlæsning af kortet pr. forespørgsel (React `cache`).

## Test

- `tests/unit/menu-card-public.cjs`: indlæseren (upubliceret giver 404, forhåndsvisning kræver rettighed og går uden om cachen, forkert brand/afdeling og ugyldigt dokument giver 404), menuer (vises uden for ugedag og tidsrum; inaktive, udløbne, fremtidige, testdata, andre brands og afdelingers og ufuldstændige menuer vises ikke; pris, indholdslinjer, forside og engelsk: person-skrevet før gemt oversættelse før dansk, læst uden cache og uden AI; en menu to steder eller to forsider er ugyldigt; kort fra før menuer indlæses), kort uden billeder (ingen billeder på retter, menuer og kategorier på dansk og engelsk, også i forhåndsvisning; forsiden beholder sit), tidslinjens tekster på dansk og engelsk, pris- og antalstekster samt omskrivningen af `/menukort/{afdeling}`.
- `tests/unit/menu-card.cjs`: synlighed for retter og menuer (`menuCardComboVisible`), visningen og kortets skema (også `comboIds`, `coverComboId` og `showImages`, der som standard er sand), visningen uden billeder.
- `tests/unit/menu-card-browser.cjs`: den rigtige klient-komponent med visninger bygget af `buildMenuCardView` ved 320 og 390 px: fuldskærms-forside med knappen i bunden (både billede uden baggrund og foto under toning), kategorier med antal retter, én side pr. kategori med alle retter, titellinjen der bliver stående ved scroll (også under forhåndsvisnings-banneret og cookie-linjen), bundnavigationen der altid står nederst (også ved 320 px med hele næste kategorinavn), skift med knapper, "Næste", swipe og taster, fokus på den nye kategori, "Tilbage" til samme sted på siden, ingen sideminiaturer, ret-ark med fokus og Escape, intet allergenfelt uden allergener, ret uden billede, sprogskift, engelsk forslag, `?lang=en`, forhåndsvisnings-banner, reduceret bevægelse og ingen bestillingsknapper; en kategori med menuer ved 320 og 390 px (menu som forside, tidslinje i listen, ark med indholdslinjer der ombrydes, engelske retnavne); et kort uden billeder ved 320 og 390 px (forsiden beholder sit foto, ingen billeder eller tomme billedfelter i kategorier, lister og ark, teksten lover ikke billeder på dansk og engelsk). Server-siden selv (Firestore og session) dækkes af unit-testen, ikke af browsertesten.
