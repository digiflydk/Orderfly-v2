# Kodegennemgang 2: resten af katalog og kampagner – 2026-12-16

Gennemgangen dækker de sektioner, som den første gennemgang ikke tog med:
- Brands og lokationer
- Combo-menuer
- Upsells
- Rabatkoder og standardrabatter
- QR-menukort

Den indeholder også et nyt gennemsyn af produkter, kategorier, tilvalg og allergener efter release 1.15.0, plus status på de tests, der fejler. Første gennemgang står i `docs/catalog-code-review-2026-12-16.md`.

Gennemgangen er read-only på `main` @ `af74246` (release 1.15.0). Linjenumre henviser til den version.

**Det, der holder:**
- Checkout regner alle priser ud igen på serveren fra katalogets priser. Kunden kan ikke sænke en combo-, upsell- eller rabatpris.
- Beløb er i øre, og en rabat er højst 100 % eller subtotalen.
- Brugsgrænser på rabatkoder sikres i transaktioner.
- Brand- og lokationsgrænser holder ved alle skrivninger. Der er ikke fundet nogen vej til at ændre et andet brands data.

## Høj

1. **Sletning af en lokation låser alle katalogposter, der nævner den.**
   - `deleteLocation` (`locations/actions.ts:165`) sletter kun lokationsdokumentet.
   - Adgangskontrollen afviser derefter alle poster, der stadig peger på den slettede lokation (`orderfly-session.ts:46-47`, `scoped-data.ts:93`, `location-catalog.ts:21`). Det gælder produkter, combo-menuer, rabatter, kategorier og tilvalgsgrupper. Ingen kan redigere eller slette dem, heller ikke superbrugere.
   - Kategorier og tilvalgsgrupper forsvinder samtidig fra admin, men vises stadig i webshoppen.
   - **Ret:** afvis sletning, så længe noget bruger lokationen, og tilbyd "deaktivér" i stedet.
2. **Flytning af en lokation til et andet brand låser på samme måde.**
   - Brand-feltet kan ændres ved redigering (`location-form-page.tsx:460`), og serveren skriver værdien direkte (`locations/actions.ts:143`).
   - Alle det gamle brands poster bliver låst, og terminalen mister adgang.
   - **Ret:** brandet kan kun sættes, når det mangler.
3. **Omdøbning af en lokation ændrer stille dens adresse (slug).**
   - Hvert tastetryk i navnefeltet overskriver slug, også ved redigering (`location-form-page.tsx:516-531`).
   - Det bryder printede QR-menukort, webshoplinks og betalingslinks.
   - Danske bogstaver forsvinder: "Nørrebro" bliver til "nrrebro".
   - **Ret:** dan kun slug ved oprettelse, genbrug `slugifyBrandName`, og kræv samme bekræftelse som for brand-slugs.

## Mellem

4. **Lokations-slug valideres ikke på serveren og behøver ikke være unik** (`locations/actions.ts:30-33`).
   - To lokationer med samme slug gør den ene uopnåelig (`brand-location.ts:49`).
   - Opslag skelner mellem store og små bogstaver i menuen, men ikke i checkout.
   - **Ret:** brug samme regel som for brand-slugs, og tjek unikhed pr. brand i transaktionen.
5. **Én lokation uden slug får checkout til at fejle for hele brandet** (`locations/actions.ts:191`, `slug.toLowerCase()` på hver lokation).
6. **Sletning af et brand efterlader alt.**
   - Lokationer, produkter, ordrer og adgang bliver liggende, mens dialogen lover at slette "alle tilknyttede data" (`brands/actions.ts:234`, `brands/client-page.tsx:140`).
   - Sletningen bliver ikke logget.
   - **Ret:** afvis sletning, mens noget refererer til brandet, eller brug blød sletning (suspendér).
7. **Checkout afviser ikke et suspenderet brand** (`checkout/actions.ts:801`). Webshoppen skjuler det, men en åben fane kan stadig bestille.
8. **Brands-siden og lokationssøgningen crasher for butiksbrugere.**
   - Brands-siden og "Brandindstillinger" kræver superbruger, men vises for alle med katalogadgang (`brands/page.tsx:14`, `brands/actions.ts:257`).
   - Søgning i lokationslisten fejler på manglende `address` (`locations/client-page.tsx:52`).
9. **Upsell-rabatten gælder et vilkårligt antal.**
   - "Pizza → cola 50 %" giver 100 colaer til halv pris (`checkout-price-validation.ts:31-41`, `upsell-rules.ts:8-15`). Det er gengivet med serverens egen validering.
   - **Ret:** begræns de rabatterede stk. Antallet kræver en PO-regel.
10. **En combo, hvis minimum ikke kan opfyldes, vælter hele lokationens menu.**
    - Skemaet tjekker ikke, at minimum er højst antallet af produkter i gruppen.
    - `comboMinimumAdjustments` kaster en fejl under rendering (`combo-pricing.ts:31`, `combo-card.tsx:33`), og fejlsiden erstatter menuen.
    - **Ret:** valider ved gem, og spring kombinationer over, der ikke kan gennemføres.
11. **En combos start- og slutdato samt afhentnings- og leveringspris kan ikke ryddes.**
    - En tom værdi sendes ikke, og den gamle værdi beholdes (`combo-form-page.tsx:695`, `combos/actions.ts:108-111, 207`).
    - **Ret:** brug upsell-mønstret, hvor en tom værdi gemmes som `null`.
12. **Regression fra 1.15.0: combo-menuer og linkede tilvalg forsvinder, når en komponent ligger i en skjult kategori.**
    - Browseren får ikke `offMenuProducts`, så `comboProductsAvailable` (`menu-client.tsx:86`) og `resolveToppingOptions` (`product-dialog.tsx:82`) kan ikke finde komponenten.
    - Serveren accepterer stadig bestillingen.
    - **Ret:** send de off-menu-produkter, som combo-menuer og tilvalg peger på, med til browseren.
13. **m3pizza-landingssiden viser combo- og restaurant-retter og sender rå produktdata, inklusive admin-felter, til browseren** (`brand-site/m3pizza/page.tsx:38`).
    - **Ret:** filtrer med `orderableOnline`, og send dem gennem `menuProduct`.
14. **En påkrævet tilvalgsgruppe kan stå uden aktive tilvalg.** Produktet vises stadig, men kan aldrig bestilles (`toppings/actions.ts:155-168`).
    - **Ret:** afvis ændringen i admin.
15. **Gratis levering afgøres forskelligt.**
    - Kurven og den almindelige levering bruger subtotalen før rabat, mens den administrerede levering bruger subtotalen efter rabat (`checkout/actions.ts:680` vs. `:714`).
    - Kunden kan få vist "Gratis levering" og alligevel blive opkrævet.
    - **Ret:** brug én fælles hjælper. PO vælger, hvilket grundlag der gælder.
16. **En rabatkode, der ikke længere er gyldig, blokerer betalingen, mens den stadig vises som anvendt.**
    - Det sker, når kunden fjerner varer, så minimumsbeløbet ikke længere er nået (`basket-totals.ts:22`, `checkout-client.tsx:713`, `checkout/actions.ts:648`).
    - **Ret:** fjern eller genvalider koden, når kurven ændres.
17. **Billedupload på standardrabat får hver gemning til at fejle, og kortet "Marketing Display" bruges ingen steder** (`standard-discount-form-page.tsx:185`). **Ret:** fjern kortet og felterne.
18. **En bruger med kun rabat-læseadgang kan læse brandets fulde kundeliste med navne og e-mails** (`discounts/actions.ts:176`).
    - **Ret:** kræv kundeadgang, og brug søgning med en grænse.

## Lav

- **Rabatter:**
  - En kode med mellemrum før eller efter afvises; ret med `trim`.
  - Fejl i rabatreservationen vises på engelsk for kunden.
  - En standardrabat accepterer en slutdato, der ligger før startdatoen.
  - Tidsvinduer over midnat virker ikke.
  - Rabatskemaet er kopieret mellem klient og server.
- **Test- og valideringssider:**
  - Siderne `discount-validation` og `offers-combos-validation` tester deres egne kopier af logikken, og 11 af 24 scenarier fejler.
  - De mangler adgangskontrol. **Ret:** slet dem.
  - `getActiveStandardDiscounts` er en offentlig server action med en testparameter, der omgår filtrene.
- **Combo og upsell:**
  - `calculatedNormalPrice*` og `priceDifference*` læses ingen steder: død data og en ekstra læsning.
  - Upsell-listen viser "visninger" (altid 0).
  - Sletning af en combo tjekker ikke upsells eller QR-menukort, der bruger den.
  - Planlægningstjekket (dato, ugedag, tid) findes i tre kopier, der allerede er uenige.
- **Brand og lokation:**
  - `cookiesUrl` kan ikke sættes.
  - Klient- og serverskemaerne er kopieret og er glidt fra hinanden.
  - `revalidateTag` kaldes to gange.
  - Død kode: `getAllergens`, `getLocationBySlug`, dobbelt `getBrandBySlug`.
  - Brands-siden læser hele `users`-samlingen.
- **Katalog:**
  - Inaktive lokationer tæller med i "alle lokationer".
  - Duplikeringsdialogen husker lokationerne fra sidste kopi.
  - Sletning af et tilvalg afvises, selv om intet produkt bruger netop det tilvalg.
  - Lokationstjek og "sælges her"-tjek er stadig kopieret flere steder: `cart-restore`, `checkout-items`, `combo-modifiers`, `menu-card/pages` og `restoreCartAction` (som slet ikke tjekker lokationen).
  - Produkt- og kategorilisterne er stadig på engelsk.

## Kræver beslutning fra PO

- Hvor mange stk. må en upsell-rabat gælde? Forslag: samme antal som de varer, der udløser den.
- Skal gratis levering regnes før eller efter rabat?
- Skal en combo skjules, når én valgmulighed er udsolgt, eller skal kun den valgmulighed skjules?
- Skal en deaktiveret allergen skjules på produkterne? Det gør den i dag, og det er et fødevaresikkerhedsspørgsmål. Alternativet er, at den bare ikke kan vælges på nye produkter.
- Skal brandoprettelse i produktion være mulig? Den gamle vej er spærret, men knappen vises stadig.
- Et brand med status "pending" har en åben webshop, men terminalen kan ikke logge ind.
- Skal gamle slugs omdirigeres efter navneskift?
- Data, der skal tjekkes, før checkout kan stole på dem: standardrabatter med det gamle felt `referenceId`, og upsells uden `locationIds` eller `orderTypes`. Begge kan give en fejl i checkout for hele brandet.

## Tests

| Fil | Årsag | Vurdering |
|---|---|---|
| `upsell-form-data` (3) | `@/lib/server/upsell-request-cache` er ikke mocket | Forældet test |
| `superadmin-promotion-pages` (3) | `@/lib/promotion-eligibility` mangler i listen over tilladte imports, og `server-only` er ikke mocket | Forældet test |
| `cart-browser` (2) | Uret er låst til 2026-11-13, men `savedAt` er sat til `Date.now()`, så kurven ligner en kurv fra fremtiden | Tidsbombe i testen |
| `order-flow-71` #20–21 | Mangler `server-only` og mocker en forkert funktion | Forældet test |
| `delivery-native-checkout` #11 | Mocker selve den vagt, der skulle testes | Forældet test |
| `location-header-browser`, `delivery-method-labels-browser` | Webpack-testopsætningen trækker server-moduler med ind i browserens bundle | Forældet opsætning |
| `storefront-static-assets` m.fl. | Stien `/opt/node22/bin/node` er hardkodet | Miljø; filen er med i CI |

Hovedårsagen er, at **186 af 522 unit-testfiler aldrig køres af `npm run ci`**, herunder upsell-, rabat-, kurv-, checkout- og adgangstests. Derfor gik fejlene ubemærket hen.

## Plan

Rettelserne samles i én release, bygget af parallelle agenter.

- **A. Brand og lokation:**
  - Sletning afvises, mens poster refererer til brandet eller lokationen.
  - Brandet på en lokation er låst.
  - Slug bevares ved omdøbning og valideres og tjekkes for unikhed.
  - Checkout afviser suspenderede brands.
  - Crashene for butiksbrugere rettes.
  - Død kode fjernes.
- **B. Combo og upsell:**
  - Combo-skemaet valideres, og menuen crasher ikke.
  - Datoer og priser kan ryddes.
  - Upsell-antallet begrænses.
  - Regressionen med off-menu-komponenter rettes.
  - Døde felter og valideringssiden fjernes.
  - Sletning af en combo tjekker referencer.
- **C. Rabatter:**
  - Én regel for gratis levering.
  - En ugyldig kode ryddes.
  - Marketingkortet fjernes.
  - Kundelisten kræver kundeadgang.
  - Koder trimmes, og fejlbeskeder vises på dansk.
  - Datoer valideres.
  - Valideringssiden fjernes, og skemaet deles mellem klient og server.
- **D. Katalog og tests:**
  - Påkrævede tilvalgsgrupper beskyttes.
  - m3pizza-landingssiden filtreres og projiceres.
  - De resterende kopier af "sælges her"-tjekket erstattes med læsemodellen.
  - Listerne oversættes til dansk.
  - De forældede tests rettes, og alle relevante, grønne testfiler kommer med i `npm run ci`.
