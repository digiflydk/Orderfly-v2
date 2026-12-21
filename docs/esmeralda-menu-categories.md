# Esmeralda menu categories clean-up (Amager, 2026-12-21)

Migration: `scripts/migrations/esmeralda-menu-categories-2026-12-21.mjs`, released with 1.26.0 and applied automatically after the merge by **Firestore data migration** (`firestore-migration.yml`, see `firestore-operations.md`). Scope: brand `oeypKaMyYcQjIwaa1PtV`, location Amager `eibiesSbluQTmp3mUqly` and its QR menu card.

The owner asked (project chat, 2026-12-21) for the same menu everywhere (Orderfly webshop and QR menu card, nemPOS and the Dully/Mealo webshop):

- **Tilbehør & dip:** category Tilbehør is renamed and gets every product of Dyppelse (also the three menu dip choices, which are only sold inside menus); Dyppelse is switched off (`isActive: false`, not deleted). On the QR menu card the two sections become one, "Tilbehør & dip" / "Sides & dips", with Tilbehør's dishes first.
- **Vand & Sodavand:** category Sodavand is renamed and gets Kildevand 0,5 l; Vand is switched off. The card section gets the same title ("Water & soft drinks" in English).
- **Italian sodas:** the nine Galvanina products are switched off. The six San Pellegrino and the three Depanneur sodas (Sportivo, Aranciata, Limonata) were "Kun i restauranten"; they can now also be ordered online (`dineInOnly: false`).
- **Desserts:** the three gelato products (1, 2 and 3 scoops) are switched off.

The Esmeralda image catalog (`src/lib/esmeralda-menu-images.ts`) links each photo to its category, so the five dips now point at Tilbehør & dip.

## Safety

- `plan` reads only and checks every document: categories belong to Amager, products to the brand and Amager, are not test data and have the expected name and old value; the card's three sections have their old titles. Anything else stops the run. Already applied changes are skipped, so a second run plans nothing.
- `applyItem` re-reads each document in a transaction and writes only the listed fields plus `updatedAt` (the card also gets a new `revision` and `updatedBy`); a change made after the preview stops it. Nothing is deleted. No personal data.

Undo: switch the categories and products back in admin (Produkter / Kategorier) and edit the card in QR-menukort.

Tests: `node --test tests/unit/esmeralda-menu-categories-migration.cjs`.
