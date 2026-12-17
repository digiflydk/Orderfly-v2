# "Udsolgt i dag" pr. lokation – analyse og plan

Status: godkendt af PO 2026-12-16. Personalet markerer i terminalen for deres egen lokation, markeringen
nulstilles automatisk ved næste åbning, varen vises grå som "Udsolgt i dag", en combo-menu vises så længe den kan
udfyldes, og en udsolgt vare er også spærret for forudbestilling (se "Beslutning").

## Mål

Personalet i en restaurant kan midt i travlheden markere en vare som udsolgt for resten af dagen på deres
egen lokation. Kunderne ser varen grå med teksten "Udsolgt i dag" og kan ikke bestille den. Markeringen
forsvinder af sig selv, når restauranten åbner næste gang, og personalet kan fjerne den tidligere.

## Hvad koden har i dag (analyse)

- Der findes ingen udsolgt-funktion. Tilvalg kan kun skjules pr. produkt i admin (`toppingOverrides.isAvailable`),
  og det gælder alle lokationer. Det er ikke det samme som "udsolgt i dag". Rettelse til mit tidligere svar:
  tilvalg har altså ikke funktionen i dag.
- Terminalen (`/terminal`), køkkenskærmen (`/kds`) og merchant-ordrevisningen bruger den samme
  `TerminalClient` med en indstillingsmenu (`KdsMenu`). Indstillinger gemmes sikkert via
  `saveKdsSettings`: lokationen tages fra terminalens session og kontrolleres i en transaktion, med
  revision, idempotent `requestId` og en audit-post i `auditLogs`. Det mønster genbruges.
- Menuen caches pr. lokation i 60 sekunder under det fælles mærke `storefront`. At tømme den cache ved hvert
  tryk ville ramme alle brands og stadig kunne vise gamle data. Udsolgt-listen holdes derfor uden for
  cachen og læses frisk (ét lille dokument) ved hver sidevisning.
- Produktkortet (`ProductCard`) har allerede en `disabled`-tilstand på hurtig-tilføj. Combo-menuer afgøres af
  `availableCombo`, som allerede skjuler en menu, der ikke kan udfyldes, når en vare mangler.
- Tilvalg, der er koblet til et produkt (`Topping.productId`), henter tilgængelighed fra produktet. Fjernes
  et udsolgt produkt fra produktlisten, forsvinder det koblede tilvalg automatisk.
- Kassen validerer varer i `resolveCheckoutLines` og `restoreCartItems` (`cart-restore.ts`), som også bruges
  ved gendannelse af kurven. Der hører udsolgt-kontrollen til, så serveren altid afviser.
- Åbningstider findes som `openingHours` pr. ugedag (dansk tid, også over midnat), men der er ingen funktion
  til "næste åbning". Den skal laves.

## Løsning

1. **Data**: nyt dokument pr. lokation, `locationSoldOut/{locationId}`:
   `{ brandId, locationId, items: { [productId]: { until, markedAt, markedBy } }, revision, changedAt }`.
   `until` er tidspunktet for næste åbning, beregnet når varen markeres, så markeringen udløber af sig selv
   uden et natligt job. Udløbne poster ignoreres ved læsning og ryddes ved næste skrivning. Højst ét lille
   dokument pr. lokation, så datamængden er ubetydelig.
2. **Næste åbning**: ny ren funktion `soldOutUntil(openingHours, now)` (dansk tid, sommertid, åbent over
   midnat). Markeres en vare i en åbningsperiode, udløber den ved næste åbning efter perioden (en periode over
   midnat hører til den dag, den startede). Markeres den før dagens åbning, gælder den hele dagen og udløber
   ved næste dags åbning. Markeres den efter dagens lukketid eller på en lukkedag, udløber den ved næste
   åbning. Mellem midnat og kl. 05 (dansk tid), uden en åbningsperiode i gang, tæller markeringen som efter
   gårsdagens lukketid og udløber ved næste åbning (fx åbent 11–21: 22.30 tirsdag og 00.30 onsdag udløber begge
   onsdag kl. 11, mens 09.00 onsdag gælder hele onsdagen). Har lokationen ingen åbningstider, gælder markeringen til næste midnat.
3. **Terminal**: ny side "Udsolgt i dag" i terminalens menu med lokationens bestilbare produkter grupperet
   efter kategori, søgning og én knap pr. vare (Udsolgt / Tilgængelig igen). Den virker i `/terminal`, `/kds`
   og merchant, med samme adgangskontrol som indstillingerne: terminalens egen lokation eller rettigheden
   `orderfly.orders:edit` på lokationen. Ny route `/api/{terminal,kds,merchant}/orders/sold-out` efter samme
   mønster som `settings` med audit-post `product_sold_out` / `product_back_in_stock`.
4. **Webshop**: siden læser udsolgt-listen frisk. Produktkortet vises gråt med mærket "Udsolgt i dag" og kan
   ikke åbnes eller lægges i kurven. Udsolgte varer fjernes fra combo-udvalg, upsell-forslag og koblede
   tilvalg. Combo-menuen vises, så længe den kan udfyldes (PO-beslutning 3).
5. **Kasse og kurv**: `restoreCartItems` og `resolveCheckoutLines` afviser udsolgte varer, også inde i
   combo-menuer og som koblede tilvalg, med beskeden "<vare> er udsolgt i dag." Ligger varen allerede i
   kundens kurv, fjernes den ved gendannelse med en besked, som det sker med andre varer, der ikke længere
   kan bestilles.
6. **Uden for denne release**: QR-menukortet ved bordet (det er ikke bestilling) og m3pizza-landingssiden.
   Selvstændige tilvalg uden kobling til et produkt (fx "bacon") kan ikke markeres som udsolgt i denne
   release.

## Beslutning (godkendt af PO 2026-12-16)

- **Forudbestilling**: en udsolgt vare er også spærret for bestillinger til senere (fx afhentning i morgen),
  indtil markeringen nulstilles ved næste åbning. Det holder menuen enkel og ens for alle kunder. Personalet kan
  fjerne markeringen, hvis det skal være anderledes.

## Test

- Enhedstest af `soldOutUntil`: almindelig dag, åbent over midnat, markering før åbning, lukkedag,
  sommertid og manglende åbningstider.
- Server-test af gem-funktionen: forkert lokation afvises, gentaget `requestId` giver samme resultat,
  forældet revision afvises, og audit-post skrives.
- Kurv/kasse: udsolgt produkt, udsolgt del af combo, udsolgt koblet tilvalg, udløbet markering og en anden
  lokations markering, der ikke må påvirke.
- Browser-test: terminalens udsolgt-side og webshoppens grå kort, der ikke kan lægges i kurven.
- Hele `npm run ci -- --base <main SHA>` på den endelige version.

## Arbejdsdeling (parallelle agenter)

Først bygger jeg den fælles kerne: datamodel, `soldOutUntil` og læse-/skrivefunktionen. Derefter kan to
uafhængige dele bygges samtidig af to agenter på samme branch:
(A) terminalside og API-routes, (B) webshop, kurv og kasse. Til sidst samler jeg, laver uafhængig review og
release.

## Release

Én release, 1.18.0 (ny funktion), med dokumentation i `docs/location-terminal-operations.md`,
`docs/catalog-read-model.md` og `docs/releases.md`. Live-verifikationen er kun læsning: versionen i
`/api/health`, menuen vises uændret, og den nye route afviser kald uden login. Ingen testmarkering i
produktion.
