# Esmeralda Amager: drikkevarepriser på QR-menukortet

Ejeren besluttede 2026-12-26, at QR-menukortet skal vise restaurantens priser fra nemPOS. Migreringen `esmeralda-menu-card-drink-prices-2026-12-26` sætter derfor menukort-prisen (`priceMenuCard`) på syv drikkevarer:

| Vare | Før | Nu (som nemPOS) |
|---|---|---|
| Pepsi, Pepsi Max, Faxe Kondi og Faxe Kondi free 0,33 l | 20 kr. | 25 kr. |
| Kildevand 0,5 l | 20 kr. | 25 kr. |
| Pepsi Max og Faxe Kondi 0,5 l | 30 kr. | 35 kr. |

Kun menukort-prisen ændres. Webshoppens priser og checkout (`price`, `priceDelivery`) er uændrede. San Pellegrino (29 kr.) og Depanneur (39 kr.) passede allerede. Varer, der ikke står på kortet, er ikke med.

Migreringen er idempotent og rører kun de syv produkter: Esmeraldas brand, Amager, uden testdata og med det forventede navn. Den stopper, hvis kortet viser en anden pris end forventet, og tjekker det igen i transaktionen. Test: `tests/unit/esmeralda-menu-card-drink-prices-migration.cjs`.

## Lille og stor sodavand (2026-12-26)

I restauranten sælges sodavand som lille (0,25 l, 35 kr.) og stor (0,5 l, 49 kr.) med valgfri smag, som i nemPOS (SV23/SV24). Migreringen `esmeralda-menu-card-soft-drinks-2026-12-26` ændrer derfor kategorien "Vand & Sodavand" på QR-menukortet:

1. **Lille sodavand 0,25 l**, 35 kr.
2. **Stor sodavand 0,5 l**, 49 kr.
3. **Vælg smag** (vises som "Inkl."): Pepsi · Pepsi Max · Faxe Kondi · Faxe Kondi free · Marinda Orange · Marinda Lemon · Dansk vand (smagene i nemPOS).
4. Kildevand og øvrige varer i kategorien bliver stående.

De tre varer oprettes som nye restaurantvarer (`dineInOnly`) og kan ikke bestilles online. Flaskesodavandene med størrelse i navnet (0,33/0,5/1,5 l) tages af kortet, men bliver i webshoppen. Engelsk tekst lægges i kortets oversættelser; en engelsk tekst, der allerede findes, bevares. Migreringen opretter intet, hvis den allerede har kørt, og stopper ved fremmede eller delvise mål og ved ændringer efter preview. Test: `tests/unit/esmeralda-menu-card-soft-drinks-migration.cjs`.
