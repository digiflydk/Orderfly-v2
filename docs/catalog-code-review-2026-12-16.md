# Kodegennemgang: Catalog (produkter, kategorier, tilvalg, allergener) – 2026-12-16

**Status:** fase 1–4 er løst i release 1.15.0 (#970). Esmeralda-specialtilfældet i `combo-builder-dialog` og de nye funktioner (tidsvinduer, udsolgt, levering/afhentning pr. produkt) er bevidst ikke med.

Dette er en read-only gennemgang, der skal danne grundlag for videreudvikling. Ingen kode er ændret.
Linjenumre henviser til `main` @ `d3c903d` (release 1.14.0).

## 1. Overblik over arkitekturen

| Område | Placering |
|---|---|
| Admin, produkter | `src/app/superadmin/products/*` (liste, `actions.ts`), formular `src/components/superadmin/product-form-page.tsx` (1.569 linjer) |
| Admin, kategorier | `src/app/superadmin/categories/*`, `category-form-page.tsx` |
| Admin, tilvalg | `src/app/superadmin/toppings/*`, skema `src/lib/superadmin/topping-catalog-schema.ts` |
| Admin, allergener og køkkentyper | `src/app/superadmin/allergens/*`, `src/app/superadmin/food-categories/*` |
| Adgangskontrol | `src/lib/access/policy.ts` (rettigheder som `orderfly.catalog:view/create/edit/delete`), `orderfly-session.ts` (`requireOrderflyAccess`), `scoped-data.ts` (`listScopedDocuments`, `authorizeTransaction`), `location-catalog.ts` (kategorier og tilvalg) |
| Menu i webshoppen | `src/lib/server/catalog.ts` (`getMenuForRender`, cache 60 s, tag `storefront`) → `menu-payload.ts` → `[brandSlug]/[locationSlug]/BrandPageClient.tsx` / `menu-client.tsx` |
| Tilvalg i webshoppen | `src/app/api/public/product-options/route.ts`, allergener `api/public/allergens` |
| Typer | `src/types.ts` (`Product` L260, `Category` L305, `ToppingGroup` L339) |
| Tests | `tests/unit/product-save*.cjs`, `product-page-*.cjs`, `product-topping-editor-browser.cjs`, `topping-*.cjs`, `menu-products.cjs`, `location-catalog-access.cjs`, `tilvalg-catalog-719.cjs`. Kør fokuseret med `node --test tests/unit/product-save.cjs` eller `npm run ci -- --only product` |

Datamodellen:
- Et produkt hører til ét brand (`brandId`) og en liste af lokationer (`locationIds`). En **tom liste betyder "alle brandets lokationer"**.
- Kategorier og tilvalgsgrupper hører kun til lokationer. Brandet udledes af lokationerne.
- Visningen bestemmes af flagene `isActive`, `comboOnly`, `dineInOnly` og `isTestData`.
- Der er **ingen** tidsvinduer, ingen begrænsning til levering eller afhentning og ingen "udsolgt" på produkter eller kategorier. "Udsolgt" findes kun pr. tilvalg (`toppingOverrides[...].isAvailable`).

Sikkerhedsmodellen er stærk. Skrivninger sker i transaktioner, rettigheder kontrolleres både før og efter ændringen, og brandet udledes af de gemte lokationer, ikke af klienten. Jeg fandt ingen handling, der stoler på et `brandId` fra klienten.

## 2. Fejl (prioriteret)

### Høj
1. **Sletning af kategori fra listen gør ingenting.**
   - Hver rækkes `confirmDelete` åbner en skjult dialog (`categories/client-page.tsx:75`).
   - Dialogens "Continue" kalder `handleDelete()`, som returnerer straks, fordi `categoryToDelete` aldrig bliver sat (`:168-170`).
   - Forælderens `confirmDelete` (`:164`) kaldes aldrig.
2. **En deaktiveret eller manglende kategori skjuler ikke sine produkter.**
   - `getMenuForRender` lægger produkter, hvis kategori ikke er aktiv, ind i den *første* kategori (`src/lib/server/catalog.ts:72`).
   - Eksempel: deaktiverer man "Drikkevarer", vises drikkevarerne under "Pizza" og kan stadig bestilles.
3. **Sortering med træk og slip går i stykker ved mange rækker og nummererer på tværs af brands.**
   - Produkter: `handleDragEnd` sender *alle* produkter, også dem, der er skjult af filteret, med `sortOrder = index` (`products/client-page.tsx:212`).
   - Serveren afviser over 400 rækker (`products/actions.ts:365`), og hvert træk skriver hele kataloget i én transaktion.
   - Kategorier har samme fejl med en grænse på 100 (`categories/client-page.tsx:193`, `location-catalog.ts:65`).
   - Rækkefølgen er ét globalt indeks på tværs af brands og kategorier.
4. **Sletning efterlader døde referencer.**
   - `deleteProduct` tjekker kun tilvalg, der linker til produktet (`products/actions.ts:344`). Den tjekker ikke combo-menuer, rabatter eller upsells, selvom `getProductBrandReferences` allerede findes og kan genbruges.
   - `deleteCategory` og `deleteAllergen` tjekker slet ikke referencer.
   - En slettet allergen giver et produkt, der ikke kan gemmes: "A selected allergen no longer exists". Id'et ligger skjult i `allergenIds`, så brugeren ikke kan fjerne fluebenet.
   - Produktbilleder slettes ikke fra Storage, når produktet slettes.
5. **Duplikering til et andet brand virker reelt ikke.**
   - `duplicateProducts` beholder kildens `categoryId` og tilvalgsgrupper og kræver, at de dækker målbrandets lokationer (`products/actions.ts:449-455`). Det gør de aldrig.
   - Dialogen tilbyder alligevel frit valg af brand.
   - Kopien kopierer `toppingGroupConditions` uden validering og arver `isActive` og navn uden "(kopi)".
6. **Menuen vises for en inaktiv lokation.**
   - `layout.tsx` og `page.tsx` tjekker ikke `location.isActive`. Det gør metadata, QR-menukortet og product-options.
   - Kunden kan derfor lægge produkter uden tilvalg i kurven, mens produkter med tilvalg fejler. Det er ikke verificeret, om checkout afviser.

### Mellem
7. **Validering i produktformularen kører aldrig på klienten.**
   - Formularen bruger `onSubmit={submitProduct}` uden `form.handleSubmit`/`trigger`, så zod-skemaerne i `product-form-page.tsx:100-208` er døde.
   - Fejl vises kun som én tekststreng fra serveren ("Validation failed: productName: ...") og ikke ved felterne.
   - Skemaerne er desuden en kopi af serverens.
8. **Tomme `locationIds` betyder forskellige ting.**
   - Produkter: "alle lokationer".
   - Combo-menuer: vises aldrig, fordi `storefrontRows` kræver `array-contains`. Samtidig behandler `comboEligible` og genskabelse af kurven tom som "alle".
   - Kategorier: vises aldrig.
9. **Ændringer på tilvalgsgrupper og kategorier tjekkes ikke mod produkter.**
   - Fjerner man lokationer fra en tilvalgsgruppe, mister produkterne gruppen stille, også påkrævede grupper (`toppings/actions.ts:66-74`).
   - Fjerner man lokationer fra eller deaktiverer en kategori, kan produktet ikke længere gemmes. Fejlteksten er misvisende.
10. **Tilvalgsgrupper kan ikke deaktiveres.** `ToppingGroup` har ingen `isActive`, og ingen læser filtrerer på det. En gruppe med enkeltvalg kan have flere standardvalg, og feltet "Rækkefølge" gemmes, men admin sorterer efter navn.
11. **Combo-menuer er ikke synkroniseret med produkterne.**
    - Combo-menuer validerer ikke, at produkterne er aktive eller sælges på combo-menuens lokationer.
    - `calculatedNormalPrice*` og `priceDifference*` gemmes ved oprettelse og bliver forældede, når produktprisen ændres.
12. **Skadelige ops-/diag-endpoints.**
    - `api/ops/catalog/ensure-menu` og `api/diag/seed/catalog` opretter kategorier i det gamle skema (`name`, `order`, uden `locationIds`/`isActive`). Webshoppen kan ikke vise dem.
    - De kan flytte produkter ind i den usynlige kategori.
    - De skriver produktionsdata uden for en release, hvilket strider mod AGENTS.md regel 3.
13. **Hardkodede Esmeralda-id'er** i den fælles `combo-builder-dialog.tsx:121-124`.

### Lav
- Køkkentyper (food categories) kalder ikke `revalidateTag('storefront')`, selvom brandets offentlige data viser dem.
- Allergen- og køkkentype-actions validerer ikke id-mønsteret.
- Allergener kan kun administreres af platform-superbrugere.
- `getProductsByIds` henter dokumenter ét ad gangen (N+1, op til 500 læsninger).
- Oprettelse af produkter læser tilvalgsgrupper og allergener sekventielt i stedet for med `db.getAll`.
- `src/lib/server/catalog.ts` har `'use server'`. Det gør `getMenuForRender` til en server action uden adgangskontrol. Brug kun `server-only`.

## 3. Ydelse

- `getMenuForRender` læser **hele brandets produkter** ved hver cache-miss pr. lokation (`catalog.ts:37`) og filtrerer lokation i hukommelsen. QR-menukortets admin og stempelkortets admin gør det samme, uden filter på `isActive`.
- Adminlisterne for produkter og kategorier henter alt uden paginering og filtrerer på klienten. Kun tilvalgsmodulet har paginering og statusfilter.
- Produktlisten renderer én skjult `AlertDialog` pr. produkt og åbner dem via `document.getElementById(...).click()`. Kategorilisten gør det samme. Det giver unødigt mange DOM-noder og er det mønster, der har skabt fejl nr. 1.

## 4. Duplikering og død kode

| Emne | Fund |
|---|---|
| "Sælges på lokationen" | Samme tjek kopieret mindst 6 steder: `catalog.ts:49`, `menu-products.ts:31`, `cart-restore.ts:15`, `checkout/actions.ts:511, 587`, `topping-options.ts:35` og `soldAt` i `menu-card/admin.ts`. Det samme gælder filteret for testprodukter |
| Projektion til klient | `productFields` (`menu-payload.ts:5`) og `menuProduct()` (`menu-products.ts:9`). `publicMenuProducts` kalder ikke `storefrontMedia` |
| Zod-skemaer | Produkt (klient og server), kategori (klient og server, uenige om `brandIds`/`brandId` og standardværdien for `isActive`), køkkentype (klient og server) |
| Vælger af brand og lokation | Tre egne implementeringer: kategori-, tilvalgsgruppe- og tilvalgsformular |
| Listemønstre | Tre forskellige: shadcn med engelsk tekst (produkter, kategorier), native med dansk tekst og paginering (tilvalg), uden søgning (allergener) |
| Død kode | `src/components/catalog/{product-grid,category-tabs,product-card}.tsx`, `src/components/product/menu-client.tsx`, `src/lib/data/catalog.ts`, `getCatalogCounts`, `src/lib/menu-helpers.ts`, det meste af `catalog-display.ts`, `updateToppingSortOrder`, `topping-form-page.tsx`, `getCategoriesForLocation`, `getActiveCombosForLocation`, menu-import i `admin/menu` (+ `ai/flows/menu-import.ts`, `menu-import-client.tsx`), ubrugte imports i `[brandSlug]/page.tsx:3-13` |
| Typer | `src/types/index.ts` (1.055 linjer) er en forældet kopi af `src/types.ts` og importeres ingen steder |
| Navngivning | `upsellClientData` bruges som generel tidsstempel-serializer i 63 filer. Den bør hedde fx `toClientData` og ligge i `lib/serialization.ts` |

## 5. Andre fund i kodebasen

- Mappen `src/api/` ligger uden for `app/` og bliver aldrig routet.
- Der er to loggere og to rettighedskataloger: `lib/permissions.ts` (legacy) og `access/policy.ts`.
- Der er gamle ruter (`m3/`, `mapp/`, `admin/menu`) og legacy-mapper (`developer/`, `developer-specs/`, `attached_assets/`, Replit-filer).
- Superadmin-sider importerer hinandens `actions.ts` for at hente data. Der er intet fælles repository-lag.
- `docs/firestore-collections-overview.md` og `docs/firestore-schema.md` er forældede:
  - De bruger `combos` i stedet for `comboMenus`.
  - `topping_groups` mangler.
  - Kategoriens `isActive`/`brandId` og betydningen af tomme `locationIds` er ikke beskrevet.
- Playwright-filerne `tests/*.spec.ts` køres ikke af `npm run ci`. Catalog er dækket af `tests/unit/*.cjs`, inklusive browsertests.

## 6. Anbefalet plan for videreudvikling

Hver fase er én release. Fase 1 og 2 kan bygges af parallelle agenter (admin-UI og læsemodel er uafhængige).

**Fase 1: fejlrettelser (patch)**
1. Ret sletning af kategorier, og flyt én fælles slettedialog op i forælderen (også for produkter).
2. Reorder kun inden for det synlige og relevante udsnit (brand + kategori). Send kun de flyttede rækker.
3. Tjek referencer ved sletning af produkt (genbrug `getProductBrandReferences`), kategori og allergen. Tilbyd "deaktivér" som alternativ.
4. Skjul produkter, hvis kategori er inaktiv eller mangler, i stedet for at bruge `categories[0]`. Afvis dem også i checkout.
5. Afvis inaktive lokationer i menu-layoutet.
6. Kør `form.handleSubmit` i produktformularen, så fejl vises ved felterne. Del zod-skemaet mellem klient og server.

**Fase 2: én læsemodel for kataloget**
- Opret `src/lib/catalog/read-model.ts` med rene prædikater (`soldAtLocation`, `isListable`, `optionGroupInScope`) og én cachet loader `loadLocationCatalog(brandId, locationId)`.
- Menu, QR-menukort, product-options, kurv og checkout skal bruge den, så det, kunden ser, og det, der kan bestilles, ikke kan glide fra hinanden.
- Fastlæg betydningen af tomme `locationIds` for alle typer, og dokumentér det i `docs/firestore-schema.md`.

**Fase 3: admin-UX (minor)**
- Lav en fælles listekomponent (søgning, filtre for brand/lokation/kategori/status, paginering) og en fælles vælger af brand og lokation. Brug tilvalgsmodulet som skabelon.
- Del `product-form-page.tsx` op i sektioner: grunddata, priser, billede, oversættelse, synlighed, lokationer, allergener, tilvalg.
- Ret duplikering: kortlæg kategori og tilvalgsgrupper ved kopi til et andet brand, eller begræns kopi til samme brand.

**Fase 4: oprydning (patch)**
- Slet den døde kode fra afsnit 4 og `src/types/index.ts`.
- Pensionér `ensure-menu`/`diag/seed/catalog`, eller erstat dem med migrationer.
- Flyt Esmeralda-id'erne fra `combo-builder-dialog` til data.

**Nye funktioner, som modellen mangler i dag** (kræver beslutning fra PO):
- tilgængelighed pr. tidsrum og ugedag for produkter og kategorier;
- "udsolgt i dag" pr. lokation;
- levering/afhentning pr. produkt;
- deaktivering af tilvalgsgrupper;
- automatisk genberegning af combo-priser.
