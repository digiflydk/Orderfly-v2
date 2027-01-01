# Esmeralda menu card from nemPOS (Amager, 2026-12-14)

Migration: `scripts/migrations/esmeralda-menu-card-nempos-2026-12-14.mjs`, released with 1.12.0. It runs automatically after the merge through **Firestore data migration** (`firestore-migration.yml`, see `firestore-operations.md`). Scope: brand `oeypKaMyYcQjIwaa1PtV`, location Amager `eibiesSbluQTmp3mUqly`, and its QR menu card `brands/oeypKaMyYcQjIwaa1PtV/menuCards/eibiesSbluQTmp3mUqly`.

The owner asked (project chat, 2026-12-14) for everything sold in nemPOS but missing from the QR menu card, at nemPOS prices, shown on the card only (not in the webshop). The list was compared on 2026-12-14 against all 384 nemPOS products; offers, take-away gelato boxes, cutlery and modifiers were left out.

## What it changes

- Creates 63 products (`NEW_PRODUCTS`, ids `esmeralda-<name>-20261214`, `setupMigration: 'esmeralda-menu-card-nempos-2026-12-14'`): name, nemPOS price (pickup = delivery = price), nemPOS description where there is one, existing Amager category, `dineInOnly: true` ("Kun i restauranten"), active, no options, allergens or photo (staff add photos in admin; the card's "Mangler" panel lists them). Coffee, tea, mocktails, juice and beer use the brand's Drikkevare category; the flag keeps them out of the webshop.
- Adds them to the card's existing sections (Pizza, Pasta, Forretter, A la Carte, Burgere, Salat, Børnemenu, Desserter, Dyppelse) and to five new sections: Sides (after Tilbehør), Italiensk sodavand, Mocktails, Juice og øl and Varme drikke (after Sodavand).
- Also places six existing products on the card: Cheese burger, Galvanina BIO Gassoa, Ingefær and Lemonade, Faxe Kondi 1,5 l and Pepsi Max 1,5 l.
- Adds Work-written English (no AI, `ENGLISH`) for every new name, description and section title, and for the five existing drinks, to `brands/oeypKaMyYcQjIwaa1PtV/menuCardTranslations/eibiesSbluQTmp3mUqly` (`entries`, keyed by the exact Danish text). English already stored, by Work or a person, is kept.
- Increases the card's `revision` (an editor with the card open gets "Menukortet er ændret af en anden") and sets `updatedBy: 'migration:esmeralda-menu-card-nempos-2026-12-14'`. 

## Safety

- `plan` reads only. It verifies the location, the 13 categories (active at Amager), the six existing products (brand, Amager, active, not test data, not combo-only, exact name), the card (brand, location, the 11 section ids with their titles), the translation document (absent or this card's), that none of the products is on the card yet and that no new section id exists. Any difference stops the run.
- It plans nothing once all 63 products exist from this migration (later edits in admin are kept); a target from another origin or only some targets stop the run.
- `applyItem` re-reads everything in one transaction, rejects any change since the preview (source, card and translation hash and rebuilt plan) and creates the products, updates the card and adds the English atomically. No personal data.

Tests: `node --test tests/unit/esmeralda-menu-card-nempos-migration.cjs`.

## Costata di Manzo fjernet (2027-01-01)

Esmeralda serverer ikke Black Angus steak (ejerbeslutning 2027-01-01). Migreringen `scripts/migrations/esmeralda-remove-costata-2027-01-01.mjs` (release 1.32.4) deaktiverer produktet "47. Costata di Manzo (240 g)" (`esmeralda-47-costata-di-manzo-240-g-20261214`, beholdes for historikken) og tager det af Amagers QR-menukort. Intet andet på kortet ændres.

- `plan` læser kun. Den kræver Esmeraldas brand, Amager, ikke testdata, det præcise navn og at produktet er oprettet af denne migrering; kortet skal høre til Amager, og produktet må ikke være kortets forside. Den planlægger intet, når produktet er inaktivt og ikke på kortet, og færdiggør en halvt udført tilstand.
- `applyItem` læser igen i én transaktion, afviser enhver ændring af produktet eller kortet siden forhåndsvisningen og tæller kortets `revision` op som en gemning i admin, så en redaktør med kortet åbent får "ændret af en anden" i stedet for at lægge retten tilbage.

Tests: `node --test tests/unit/esmeralda-remove-costata-migration.cjs`.
