# Esmeralda Amager: drikkevarepriser på QR-menukortet

Ejeren besluttede 2026-12-26, at QR-menukortet skal vise restaurantens priser fra nemPOS. Migreringen `esmeralda-menu-card-drink-prices-2026-12-26` sætter derfor menukort-prisen (`priceMenuCard`) på syv drikkevarer:

| Vare | Før | Nu (som nemPOS) |
|---|---|---|
| Pepsi, Pepsi Max, Faxe Kondi og Faxe Kondi free 0,33 l | 20 kr. | 25 kr. |
| Kildevand 0,5 l | 20 kr. | 25 kr. |
| Pepsi Max og Faxe Kondi 0,5 l | 30 kr. | 35 kr. |

Kun menukort-prisen ændres. Webshoppens priser og checkout (`price`, `priceDelivery`) er uændrede. San Pellegrino (29 kr.) og Depanneur (39 kr.) passede allerede. Varer, der ikke står på kortet, er ikke med.

Migreringen er idempotent og rører kun de syv produkter: Esmeraldas brand, Amager, uden testdata og med det forventede navn. Den stopper, hvis kortet viser en anden pris end forventet, og tjekker det igen i transaktionen. Test: `tests/unit/esmeralda-menu-card-drink-prices-migration.cjs`.
