# QR-menukort: analyse og plan

Status: **til godkendelse** (2026-12-14). Der bygges ikke, før planen er godkendt.

Prototype af gæsteoplevelsen (Esmeralda Amager, rigtige retter, dansk/engelsk/tysk): <https://claude.ai/artifact/Hej48JxGNaSMYKwaktN3B2>

## Formål

> Ændret i release 1.8.0 efter ejerens ønske: kortet føles som en app med fuldskærms-forside, én scrollende side pr. kategori (ingen 5-retters sider, ingen sideminiaturer) og en fast menulinje. Den gældende beskrivelse står i [offentlig-side.md](offentlig-side.md).

Gæsten scanner en QR-kode på bordet og får restaurantens menukort på mobilen. Kortet er bygget som et blad (iPaper-agtigt), som man kan bladre i, og det kan vises på dansk og engelsk. Retter, billeder og priser hentes fra produktkataloget i Orderfly, så kortet altid er opdateret. Første version er kun til at læse i; der kan ikke bestilles fra kortet.

## Del A – Beslutninger (ejeren, 2026-12-13/14)

| # | Spørgsmål | Beslutning |
|---|---|---|
| 1 | Data-drevet kort eller PDF | Data-drevet: kortet bygges af produktkataloget. |
| 2 | Hvor vælges retterne | I et nyt modul "QR-menukort". Retterne hentes fra produktsektionen. |
| 3 | Menukort-pris | Defineres på produktarket. |
| 4 | Pris forskellig pr. afdeling | Nej. Én menukort-pris pr. produkt. |
| 5 | Flere kort pr. afdeling (fx frokost/aften) | Nej. Ét kort pr. afdeling. |
| 6 | Retter uden billede | Vises, men uden billede. |
| 7 | Sprog fra start | Dansk og engelsk. |
| 8 | Bestilling fra kortet | Ikke i første version. |
| 9 | Første side | "Åbn menukortet" fører til en kategorioversigt med sidetal, hvorfra man bladrer videre. |
| 10 | Billeder | Billeder uden baggrund, de samme som webshoppen bruger, hvor de findes. |

## Del B – Analyse af koden (main @ `6bf7c26`, release 1.5.0)

### B1. Produkter og produktarket

- Produktarket er `src/components/superadmin/product-form-page.tsx`. Det gemmes af `createOrUpdateProduct` i `src/app/superadmin/products/actions.ts:106`, valideret med zod (`baseFields`, linje 34–58).
- Skemaet er ikke `strict`, så et nyt felt gemmes kun, hvis det tilføjes til zod-skemaet.
- Den valgfrie leveringspris `priceDelivery` har allerede mønstret for "tomt felt = slet værdien" (`clearPriceDelivery` → `FieldValue.delete()`, linje 129/271). Det genbruges til menukort-prisen.
- `Product` er defineret to steder, `src/types.ts` og `src/types/index.ts`. Begge skal opdateres.
- Feltlister, der projicerer produkter, er `menuProduct()` (`src/lib/server/menu-products.ts`) og `productFields` (`src/lib/server/menu-payload.ts`). De skal **ikke** have de nye felter: webshoppen bruger dem ikke, og pris-beregningen i checkout (`price`/`priceDelivery`) ændres ikke.

### B2. Priser i dag

- Prototypen viser `price` (afhentningsprisen) for Esmeralda Amager. `priceDelivery` er lig med `price` for alle retter på kortet.
- Der findes ingen "spis her"-pris i dag.

### B3. Menu-data til den offentlige side

- `getMenuForRender({brandId, locationId})` (`src/lib/server/catalog.ts:30`) indlæser kategorier og produkter for en afdeling. Den filtrerer inaktive produkter, testprodukter og andre afdelinger, cacher i 60 sekunder (tag `storefront`) og kan genbruges direkte.
- `comboOnly` filtreres først i komponenterne. Menukortet skal selv springe `comboOnly` over.

### B4. Offentlig adresse og layout

- Middleware omskriver `{brand}.orderfly.dk/X` til `/{brandSlug}X`, så en ny side under `src/app/[brandSlug]/` virker uden ændringer i middleware.
- Layoutet under `[locationSlug]` tilføjer webshoppens bestillingshoved (`MenuHeader`). Menukortet må derfor ikke ligge der.
- Valgt adresse: `https://{brand}.orderfly.dk/menukort/{afdeling}`, fx `esmeralda.orderfly.dk/menukort/amager`. Siden ligger i `src/app/[brandSlug]/menukort/[locationSlug]/`.
- `menukort` tilføjes til `RESERVED_LOCATION_SLUGS` (`src/lib/brand-subdomain.ts:48`), så en afdeling ikke kan hedde "menukort".
- Brand-layoutet giver cookie-banner, analytics, brandfarver og 404 eller lukket-side for ukendte og suspenderede brands. Det ønsker vi.

### B5. Billeder uden baggrund

- De findes som filer i repoet (`public/images/esmeralda-v2/menu/`) og vælges af `esmeraldaProductImage` (`src/lib/esmeralda-menu-images.ts:270`).
- Kun for Esmeralda, og kun når produktets nuværende foto er præcis det, udskæringen blev lavet af. Uploades et nyt foto, bruges det nye automatisk.
- Menukortet genbruger samme funktion. Andre brands får deres almindelige foto.
- Mangler i dag hos Esmeralda:
  - Uden baggrund mangler for forretter, salater, à la carte, børnemenu og kildevand. De vises med almindeligt foto.
  - Intet billede overhovedet for "8. Salat pizza" og fire Galvanina-sodavand.

### B6. Sprog og oversættelse

- Der er ingen oversættelser på produkter, kategorier eller allergener i dag. `allergenName` er kun dansk.
- Feedback-modulet har allerede dansk/engelsk UI-tekster (`src/lib/feedback/presentation.ts`) og `?lang=en`. Samme mønster bruges.
- Der er allerede en AI-model i Orderfly: Gemini via Genkit (`src/ai/genkit.ts`, nøglen `GEMINI_API_KEY` i `apphosting.yaml`), brugt til menu-import. Den kan lave oversættelsesforslag uden en ny leverandør eller ny nøgle.

### B7. Allergener

- Ingen produkter hos Esmeralda Amager har allergener registreret. Kortet viser derfor "Spørg personalet", indtil de er udfyldt.
- Allergen-navne skal have en engelsk tekst for at kunne vises på engelsk.

### B8. QR-koder

- QR-modulet laver dynamiske koder med én https-adresse. `esmeralda.orderfly.dk/menukort/amager` er en tilladt adresse.
- Koden har navn, afdeling, kampagne og tags, men intet bordfelt. Måling pr. bord kræver én kode pr. bord, adskilt med navn eller tag.
- Der findes ingen færdig funktion til "find eller opret kode for denne adresse". Menukort-modulet bygger derfor ikke sin egen QR-logik; det sender brugeren til QR-modulet med adresse og navn udfyldt.

### B9. Rettigheder

- Nye rettigheder tilføjes i `FEATURES` (`src/lib/access/policy.ts`). mPanel får kataloget automatisk.
- I mPanel (esmeralda-restaurant-operations) skal den nye rettighed have et dansk navn i `featureNames` (`supabase/functions/mpanel-ui/browser.js:1370`). Bundlen genbygges med `npm run build:mpanel-ui` (paritetstjek).
- Fund uden for scope: `orderfly.qr_codes` mangler også et dansk navn i mPanel og vises som "Funktion".

### B10. Firestore

- Reglerne nægter al adgang fra browseren (`firestore.access.rules`). En ny samling, som kun serveren læser og skriver, kræver ingen regelændring.
- Forbilledet er `brands/{brandId}/qrCodes`.

## Del C – Plan

### C1. Datamodel

**Produkt** (`products/{id}`), nye valgfrie felter:

| Felt | Type | Betydning |
|---|---|---|
| `priceMenuCard` | number ≥ 0, valgfri | Pris på menukortet (spis her). Tom = afhentningsprisen `price` bruges. |
| `translations.en.productName` | string ≤ 120, valgfri | Engelsk navn. Tom = det danske vises. |
| `translations.en.description` | string ≤ 1000, valgfri | Engelsk beskrivelse. Tom = den danske vises. |

**Allergen** (`allergens/{id}`): `translations.en.allergenName` (valgfri).

**Menukort** (`brands/{brandId}/menuCards/{locationId}`). Ét dokument pr. afdeling, så der aldrig kan være to.

| Felt | Type |
|---|---|
| `brandId`, `locationId` | string (skal matche stien og en aktiv afdeling i brandet) |
| `published` | boolean (upubliceret = siden giver 404) |
| `coverProductId` | string \| null (retten på forsiden) |
| `sections` | liste (højst 30) af `{ id, title: { da, en? }, productIds: string[] (højst 60) }` |
| `updatedAt`, `updatedBy` | tidsstempel, medarbejder-id |

Dokumentet er højst nogle få KB. Det gemmer kun produkt-id'er, aldrig kopier af navn, pris eller billede.

Sider dannes automatisk:
- Højst 5 retter pr. side.
- En kategori med flere retter fylder flere sider, fx Pizza side 2–4.
- Drikkevarer uden beskrivelse vises kompakt, op til 7 pr. side.

### C2. Forretningsregler (rene funktioner, unit-testet)

`buildMenuCardPages(card, menu, lang)`:
- Viser kun produkter, der er aktive, hører til brandet og afdelingen, og ikke er testdata eller `comboOnly`. Inaktive eller slettede retter forsvinder fra kortet med det samme, men bliver stående i kortets opsætning.
- Prisen er `priceMenuCard ?? price`. Ingen pris (0) skrives som "Inkl.", ligesom i prototypen.
- Teksten er den engelske, hvis den findes og sproget er engelsk; ellers den danske.
- Billedet er det uden baggrund (`esmeraldaProductImage`), ellers `imageUrl`, ellers intet billede (beslutning 6).
- Vegetar-mærket vises ud fra "(V)" i navnet. Det gælder kun til mærket kommer på produktet.
- Allergener vises med navn på det valgte sprog. Ingen registreret giver teksten "Spørg personalet".

### C3. Produktarket (rettighed: `orderfly.catalog:edit`, som i dag)

- Nyt felt **"Pris på menukort"** under prisfelterne. Tomt felt fjerner værdien, efter samme mønster som leveringsprisen.
- Ny sektion **"Engelsk"** med navn og beskrivelse og knappen **"Foreslå oversættelse"**. Den kalder Gemini og udfylder felterne som forslag. Først når man gemmer, er teksten godkendt. *Ændret 2026-12-14 (1.10.0): ejeren besluttede, at oversættelse ikke er en manuel proces, og menukortet blev oversat automatisk af Gemini. Ændret igen 2026-12-14 (1.11.1): menukortet kalder ikke AI; Work oversætter kortets tekster og gemmer dem via gennemgåede migrationer i releases, uden AI-omkostning (`admin.md`, "Mangler og oversættelser"). Produktarkets felter vinder over den gemte tekst, og forslagsknappen bruger stadig Gemini.*
- Allergen-arket får feltet "Engelsk navn".

### C4. Admin-modulet "QR-menukort" (`/superadmin/menu-cards`)

- **Ny rettighed:** `orderfly.menu_cards` med `view` og `edit`. Den er ikke tildelt nogen ved udrulning; en administrator tilføjer den til roller i mPanel.
- **Afgrænsning:** Brand- og afdelingsvalg som i QR-modulet. Alle læsninger og skrivninger tjekkes på brand og afdeling (`requireOrderflyAccess`). Produkt-id'er afvises, hvis de tilhører et andet brand eller ikke sælges i afdelingen.
- **Indhold:** Vælg produkter. "Tilføj hel kategori" tager en eksisterende kategori med ét klik. Retter kan fjernes og flyttes op og ned. Kategorier kan omdøbes, samles og flyttes, med dansk og engelsk titel.
- **Opsætning:** Vælg forsidens ret og "Publicér/Skjul".
- **Mangler-liste:** Viser retter på kortet uden engelsk tekst, uden billede eller med en menukort-pris, der er lavere end afhentningsprisen. Knappen "Foreslå alle oversættelser" laver forslag i en tabel (dansk og engelsk side om side). Når de gemmes, skrives de på produkterne med samme server-funktion som produktarket.
- **Forhåndsvisning** på mobilformat og et link til den offentlige side.
- **QR-kode:** Knappen "Lav QR-kode" åbner QR-modulet med adresse og navn udfyldt; der kræves `orderfly.qr_codes:create`. Én kode pr. bord, hvis man vil måle pr. bord.

Filer følger mønstret fra upsells og QR:
- `src/app/superadmin/menu-cards/` med `page.tsx`, `client-page.tsx` og `actions.ts`
- `src/lib/menu-card/` med `schema.ts`, `pages.ts` og `store.ts`
- sidebar og `navigation.ts`

### C5. Den offentlige side (`/menukort/{afdeling}`)

- **Kilde:** En server-side indlæser kortet og bruger `getMenuForRender` (cachet). Kun publicerede kort for aktive afdelinger vises; alt andet giver 404.
- **Gæsteflow** som i prototypen: forside, så "Åbn menukortet", så kategorier med sidetal, så bladring (swipe og pile, side-animation slået fra ved "reducér bevægelse"), så tryk på en ret for stort billede, pris, beskrivelse, vegetar-mærke og allergener.
- **Sprog:**
  - Dansk er standard.
  - Er telefonen sat til engelsk, vises et forslag om at skifte. Gæsten skiftes aldrig automatisk.
  - `?lang=en` giver et direkte link.
  - Valget huskes, mens siden er åben.
- **Ingen bestilling, ingen kurv.** Webshoppens bestillingshoved vises ikke.
- **SEO:** ikke i sitemap; webshoppen er den side, der skal findes. (Oprindeligt `noindex`; fra 1.9.0 må kortet indekseres med webshoppens menu som canonical, se offentlig-side.md.)
- **Ydelse:** Billederne i den lille størrelse (192 px) på siderne og den store i ret-visningen, lazy-loaded. Mål: første side vises på under 1 sekund på 4G.

### C6. mPanel (parret PR i esmeralda-restaurant-operations)

- `featureNames` får `orderfly.menu_cards: 'QR-menukort'`. Rettigheden bliver i modulgruppen Orderfly.
- Bundlen genbygges (`npm run build:mpanel-ui`), og `docs/modules/platform-administration.md` opdateres.
- Det manglende navn for `orderfly.qr_codes` ('QR-koder') rettes i samme PR, fordi det er samme linje og samme bundle. Vil I hellere holde det adskilt, udelades det.
- Esmeraldas platform-release og mPanels modulversion bumpes efter reglerne dér.

### C7. Test

- **Unit:**
  - `buildMenuCardPages`: pris-fallback, filtrering af inaktive, testdata, comboOnly og andre afdelinger, sprog-fallback, ret uden billede, sideopdeling.
  - Zod-skema og server-handlinger: afvisning af andet brands produkter, afdelinger uden adgang og for store lister.
  - "Tom pris fjerner værdien".
  - `menukort` som reserveret afdelingsadresse.
  - Middleware-omskrivning af `/menukort/amager`.
- **Browser (Playwright):**
  - Offentlig side ved 320 og 390 px: kategorier, bladring, ret-visning, sprogskift, ret uden billede.
  - Upubliceret kort giver 404.
  - Admin: opret kort, tilføj kategori, fjern og flyt ret, publicér.
  - Produktarket: menukort-pris og engelske felter gemmes og ryddes.
  - Gemini-kaldet mockes i alle tests.
- **Fuld kørsel:** `npm run ci` på den endelige version, og i esmeralda-repoet preflight for mPanel-PR'en.

### C8. Udrulning, release og live-verifikation

- **Ét release:** Orderfly 1.6.0 (ny funktion), plus den parrede mPanel-release i esmeralda-repoet.
- **Firestore:** Ingen migration. Felterne er valgfrie, og eksisterende produkter virker uændret. Ingen nye indekser, fordi menukortet læses med et direkte dokumentopslag.
- **Live-verifikation** (kun læsning):
  - `/api/health` viser 1.6.0.
  - `/menukort/amager` giver 404, så længe intet kort er publiceret.
  - Webshoppen og checkout-priserne er uændrede.
- **Efter release:** Ejeren opretter og publicerer Amager-kortet i admin. Derefter verificeres den offentlige side på mobil.

### C9. Byggerækkefølge og parallelle agenter

1. **Fælles fundament (først, alene):** typer, zod-skemaer, `buildMenuCardPages` og rettigheden.
2. **Tre agenter parallelt** på samme branch, fordi delene er uafhængige, når fundamentet ligger:
   - **a)** Produktarket og allergen-arket: pris, engelsk og "Foreslå oversættelse".
   - **b)** Admin-modulet.
   - **c)** Den offentlige side.
3. **mPanel-PR'en** i esmeralda-repoet, parallelt med 2.
4. Samlet test, uafhængig review, merge, deploy, live-verifikation og release-mail.

### C10. Uden for første version

- Bestilling og kurv fra kortet.
- Flere kort pr. afdeling.
- Afdelingspriser.
- Flere sprog end dansk og engelsk.
- PDF-upload.
- Vegetar- og stærk-mærker som rigtige produktfelter.
- Statistik pr. side.

Datamodellen kan bære flere sprog senere: `translations.{sprog}`.

### C11. Det skal I gøre, før kortet går live

- Udfylde allergener på retterne.
- Godkende de engelske tekster i modulet.
- Evt. sætte menukort-priser.
- Lave QR-koderne til bordene.
