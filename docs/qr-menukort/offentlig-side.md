# QR-menukort: den offentlige side

Del C5 i [analyse og plan](analyse-og-plan.md). Gæsten scanner en QR-kode ved bordet og bladrer i afdelingens menukort på mobilen. Siden er kun til at læse i: ingen bestilling, ingen kurv og ingen "Bestil online".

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

1. **Forside:** brandnavn, "Menukort", forsidens ret og "Åbn menukortet".
2. **Kategorier:** én række pr. kategori med billede, titel og sidetal ("Side 1–3" eller "Side 4"). Et tryk åbner kategoriens første side.
3. **Bladring:** topbjælke med luk, sidens titel, "Side x af y", sprogknap og kategori-knap. Papirsiden viser højst 5 retter (drikkevarer uden beskrivelse kompakt, op til 7). Man bladrer med swipe, pilene ved siden af papiret, piletasterne eller de 5 miniaturer nederst; en streg viser, hvor langt man er. Side-animationen er slået fra ved "reducér bevægelse".
4. **Ret:** et tryk åbner et ark med stort billede (billeder uden baggrund vises hele på en mørk baggrund, fotos fylder feltet), navn, pris, beskrivelse, "Vegetar" og allergener. Er der ingen allergener registreret, står der "Allergener er endnu ikke registreret for denne ret. Spørg venligst personalet." Arket har én "Tilbage"-knap og lukkes også med Escape, krydset eller et tryk udenfor.

Retter uden billede vises uden billede. Prisen skrives "95 kr."; en pris på 0 skrives "Inkl." ("Incl." på engelsk).

## Sprog

- Dansk er standard. `?lang=en` åbner kortet på engelsk.
- Er telefonen sat til engelsk, og er sproget ikke valgt i linket, vises forslaget "Your phone is in English. Show the menu in English?" med "Yes" og luk. Gæsten skiftes aldrig automatisk.
- Sprogknappen (DA/EN) skifter med det samme og bliver på samme side. Valget huskes, mens siden er åben.
- Tekster på siden står i `menuCardCopy` (`src/lib/menu-card/presentation.ts`). Retter, kategorier og allergener vises på engelsk, hvor der er en godkendt oversættelse, ellers på dansk.
- Sidens rod får `lang="da"` eller `lang="en"`.

## Tilgængelighed

Alle handlinger er rigtige knapper på mindst 44 × 44 px, ikonknapper har et navn (fx "Næste side", "Kategorier", "Skift sprog til engelsk"). Ret-arket er en `dialog` med fokus i arket, Tab bliver i arket, og fokus går tilbage til retten, når det lukkes. Ved skift af skærm flyttes fokus til skærmens overskrift.

## Cache og ydelse

- Kortdokumentet caches med `unstable_cache` i højst 60 sekunder, nøglet på brand og afdeling, med tagget `storefront`. Et publiceret eller ændret kort vises derfor senest efter et minut, eller med det samme, hvis admin-modulet revaliderer tagget `storefront`.
- Katalog og allergener bruger webshoppens egne caches (60 sekunder, tag `storefront`). Forhåndsvisning læser kortet uden cache.
- Siderne bruger den lille billedstørrelse (`thumb`, 192 px for Esmeraldas billeder uden baggrund) med `loading="lazy"`; arket bruger den store. Kun forsidens billede hentes med det samme.
- Ingen nye biblioteker. Overskrifterne bruger Playfair Display, hvis den findes på enheden, ellers Georgia; der hentes ingen eksterne skrifttyper.

## SEO

Siden har titlen "Menukort – {brand} {afdeling}" og `noindex, nofollow`, og den står ikke i `sitemap.xml`. Kortet er til gæster ved bordet; webshoppen er den side, der skal findes.

## Test

- `tests/unit/menu-card-public.cjs`: indlæseren (upubliceret giver 404, forhåndsvisning kræver rettighed og går uden om cachen, forkert brand/afdeling og ugyldigt dokument giver 404), pris- og sidetekster samt omskrivningen af `/menukort/{afdeling}`.
- `tests/unit/menu-card-browser.cjs`: den rigtige klient-komponent med visninger bygget af `buildMenuCardView` ved 320 og 390 px: forside, kategorier, bladring med pile, swipe, taster og miniaturer, ret-ark med fokus og Escape, ret uden billede, sprogskift, engelsk forslag, `?lang=en`, forhåndsvisnings-banner, reduceret bevægelse og ingen bestillingsknapper. Server-siden selv (Firestore og session) dækkes af unit-testen, ikke af browsertesten.
