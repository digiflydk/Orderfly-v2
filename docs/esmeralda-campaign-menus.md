# Esmeralda campaign menus (Amager, 2026-12-14)

Migration: `scripts/migrations/esmeralda-campaign-menus-2026-12-14.mjs`, released with 1.11.0. It runs automatically after the merge through **Firestore data migration** (`firestore-migration.yml`, see `firestore-operations.md`). Scope: brand `oeypKaMyYcQjIwaa1PtV`, location Amager `eibiesSbluQTmp3mUqly`. Owner answers A–M (project chat, 2026-12-14) define the contents.

## What it creates

All documents get new deterministic ids ending in `-20261214` and `setupMigration: 'esmeralda-campaign-menus-2026-12-14'`. Nothing existing is changed.

| Document | Content |
|---|---|
| `products/esmeralda-cheese-burger-20261214` | "Cheese burger", burger category, 99 kr pickup and delivery, active, also sold alone, short description "Burger med cheddarost.", no options or image (the owner adjusts text and adds a photo in admin), sorted right after the existing burgers |
| `products/esmeralda-entrecote-200g-20261214` | "Entrecote 200 g", steak category, `comboOnly` (only inside menus), 149 kr, photo of 43. Entrecote, options "Tilberedning af kød" (`hS2ETBOgQ5kPiN9PvEAn`) and "Sauce til steak" |
| `topping_groups/esmeralda-sauce-til-steak-20261214` + three `toppings` | "Sauce til steak", choose exactly one: Champignonsauce, Pebersauce, Bearnaise (0 kr) |
| `comboMenus/esmeralda-frokost-pizza-20261214` | "Frokost: Pizza + sodavand", 70 kr, pickup, every day 11–15: pizza 1–5 + 0,33 l soda (7 choices) |
| `comboMenus/esmeralda-frokost-burger-20261214` | "Frokost: Burgermenu", 90 kr, pickup, 11–15: Cheese burger or Crispy Fried Chicken burger + Pommes frites + soda |
| `comboMenus/esmeralda-frokost-pasta-20261214` | "Frokost: Pasta + sodavand", 90 kr, pickup, 11–15: Penne al Pollo, Bolognese or Carbonara + soda |
| `comboMenus/esmeralda-pizza-pasta-3-retter-20261214` | "Pizza & pasta-menu – 3 retter", 149 kr, **Kun i restauranten**, from 15: Zuppa del Giorno or Bruschetta, any of the 14 pizzas or 3 pastas, Hjemmelavet Tiramisu |
| `comboMenus/esmeralda-steak-fries-20261214` | "Steak & fries", 149 kr, pickup, from 15: Entrecote 200 g with fries and sauce |
| `comboMenus/esmeralda-steak-3-retter-20261214` | "Steak-menu – 3 retter", 199 kr, **Kun i restauranten**, from 15: starter, Entrecote 200 g, Tiramisu |

Menus: every day (`activeDays` all seven), lunch `11:00–15:00`, evening `15:00–23:59` (the QR menu card reads it as "fra kl. 15"), `orderTypes: ['pickup']` and no delivery price (delivery was not agreed), `storefrontVersions: ['v1','v2']`, no tags, no upgrades, no supplements, every group "choose 1". The restaurant price is the pickup price (owner answer F). `calculatedNormalPrice*` and `priceDifferencePickup` use the combo admin rule (dearest choice per group × minimum). Pictures are bundled files under `public/images/esmeralda-v2/combos/` (`frokost-pizza|burger|pasta.webp`, 1200 px, and `pizza-pasta-3-retter.webp`); the steak menus use the Entrecote photo. The combo admin accepts these local paths (`optionalComboImageUrl`), so the menus can be edited and saved as usual.

The menus are not placed on the QR menu card automatically; staff add them under "Tilføj menuer" and may pick one as the cover.

## Safety

- `plan` reads only and verifies every source: location, seven categories, name, brand, Amager, active, not test data, not combo-only, price (delivery price equal or absent) and category of all 31 source products, the Entrecote photo and its cooking group (1/1). Drinks may be named with or without " 0,33 l". Any difference stops the run with a clear error.
- It returns nothing when all eleven targets exist from this migration (later merchant edits and deactivation are kept). A target from another origin, or only some targets, stops the run; nothing is ever overwritten.
- `applyItem` re-reads targets and sources in one transaction, rejects any change since the preview (source hash and rebuilt manifest) and creates all eleven documents atomically.
- The plan holds catalog ids, names and prices only, no personal data.

Tests: `node --test tests/unit/esmeralda-campaign-menus-migration.cjs` (creates everything once, prices and normal prices, images exist, rerun plans nothing, changed/missing/foreign sources, foreign or partial targets, stale preview, tampered manifest, no personal data).

## Steak-menu: billede og forretter (2026-12-30)

Migreringen `scripts/migrations/esmeralda-steak-menu-photo-2026-12-30.mjs` (release 1.28.2) giver "Steak-menu – 3 retter" ejerens foto (tomatsuppe, entrecote med pommes og tiramisu, `public/images/esmeralda-v2/combos/steak-menu-3-retter.webp`) og teksten "Tomatsuppe eller bruschetta, 200 g entrecote med pommes og sauce samt hjemmelavet tiramisu. Kun i restauranten." Forretvalget i menuen var allerede Zuppa del Giorno eller Bruschetta. Den engelske tekst lægges i kortets oversættelser; eksisterende oversættelser bevares. Migreringen ændrer kun menuen, når teksten stadig er den oprindelige, og planlægger intet, når den har kørt. Test: `tests/unit/esmeralda-steak-menu-photo-migration.cjs`.

## Menuerne som i nemPOS og Sandwich menu (2027-01-02)

Migreringen `scripts/migrations/esmeralda-menus-pos-align-2027-01-02.mjs` (release 1.35.0) retter menuerne til, så de svarer til kassen (nemPOS), i webshoppen og på QR-menukortet:

- De tre frokostmenuer har sodavandsvalget Pepsi, Pepsi Max, Faxe Kondi eller Faxe Kondi free 0,33 l (skal vælges, præcis én). Appelsin, Eksotisk og Pink er taget ud.
- "Pizza & pasta-menu – 3 retter", "Steak-menu – 3 retter" og "Steak & fries" får gruppen `dip` "Vælg dip" (Mayo, Chili mayo, Remoulade, Ketchup; valgfri, højst én, inkluderet i prisen) efter hovedretten, og teksterne nævner dip. Steak-menuen hedder nu "Steak & Fries 3 retters".
- Ny menu `comboMenus/esmeralda-sandwich-menu-20270102` "Sandwich menu", 120 kr., **Kun i restauranten** (`dineInOnly`, `orderTypes: ['pickup']`), alle dage uden tidsrum (kortet viser ingen tidslinje): 34. Husets sandwich eller 35. Kylling og bacon (+5 kr., så begge koster normalprisen + 35 kr.), Pommes frites, valgfri dip og en af de fire sodavand. Billedet er Husets sandwichs foto. Den lægges på kortet lige efter frokost-burgermenuen (kortets revision tælles op som ved en gemning i admin). Kortet viser kun menuprisen, så teksten nævner begge priser (120 kr. og 125 kr.).
- "Pizza & pasta-menu – 3 retter" deles i to som i kassen: den hedder nu "Pizza 3 retters" og har kun kampagnens pizzaer i gruppen `main` "Vælg pizza". Den nye menu `comboMenus/esmeralda-pasta-3-retter-20270102` "Pasta 3 retters" har kampagnens pastaer ("Vælg pasta"), samme pris (149 kr.), tidsrum, forret, dessert og dip, og teksten nævner, at Penne al Pollo fås med eller uden parmesan (i kassen to valg, så salget kan følges). Den lægges på kortet lige efter pizzamenuen; billedet er Penne al Pollos foto.
- `calculatedNormalPrice*` og `priceDifferencePickup` regnes igen med kampagnereglen, hvor menuen stadig har dem (admin fjerner dem ved gemning, se `combo-menu-upsell.md`); den nye menu får dem ikke. Den valgfri dip og de ens prissatte sodavand ændrer ikke normalprisen.
- Engelsk tekst for de nye navne, beskrivelser og gruppenavne lægges i kortets oversættelser; eksisterende oversættelser bevares.

Sikkerhed: begge nye menuer oprettes i samme transaktion; findes kun den ene, eller har et af id'erne en anden oprindelse, stopper kørslen. Hovedretsgruppen skal være kampagnens pizzaer og pastaer eller allerede kun pizzaerne. Hver menu skal være kampagnens (brand, Amager, ikke testdata) med det forventede navn og tekst (eller allerede den nye), sodavandsgruppen skal være kampagnens syv eller allerede de fire, og en dipgruppe må kun findes, hvis den er præcis denne. Alle nye produkter kontrolleres (navn, pris, kategori, aktiv, brand, Amager). Alt skrives i én transaktion; når Sandwich menu findes fra denne migrering, planlægges intet, så senere ændringer i admin bevares. `applyItem` læser alt igen og afviser enhver ændring siden preview. Test: `tests/unit/esmeralda-menus-pos-align-migration.cjs`.
