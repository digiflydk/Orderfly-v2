# QR-menukort: administration

Driftsvejledning til modulet **QR-menukort** i Orderfly-admin (`/superadmin/menu-cards`, i menuen under Promotions ved siden af QR-koder). Planen står i `analyse-og-plan.md` (C1, C2 og C4).

## Adgang

| Handling | Kræver |
|---|---|
| Se modulet og et menukort | `orderfly.menu_cards:view` på brand og afdeling |
| Oprette, ændre, publicere og skjule | `orderfly.menu_cards:edit` på brand og afdeling |
| Foreslå alle oversættelser | `orderfly.menu_cards:edit` og `orderfly.catalog:edit` på afdelingen |
| Gemme oversættelser på produkterne | `orderfly.catalog:edit` på produktets afdelinger (som på produktarket; et produkt for hele brandet kræver adgang til hele brandet) |
| Knappen "Lav QR-kode" | `orderfly.qr_codes:create` på afdelingen |

Rettigheden `orderfly.menu_cards` er ikke tildelt nogen ved udrulning. En administrator tilføjer den til roller i mPanel. En bruger, hvis første tilladte modul er QR-menukort, lander her fra mPanel. Serveren tjekker alle rettigheder igen ved hver handling; knapper, der skjules i browseren, er kun præsentation.

## Sådan bruges modulet

1. **Oversigten** (`/superadmin/menu-cards`) er en tabel som de øvrige oversigter i admin, med én række pr. aktiv afdeling, du har adgang til. Kolonnerne er afdeling, brand, status, antal retter, sidst gemt (dansk tid) og **Åbn**. Status er **Udgivet**, **Ikke udgivet** eller **Ikke oprettet** med en kort forklaring under mærket (fx at QR-koden viser "siden findes ikke", indtil kortet udgives). Har du ingen afdelinger, står det i tabellen. Tryk **Åbn** for at bygge afdelingens kort.
   Afdelingens side (`/superadmin/menu-cards/{brandId}/{locationId}`) hentes på serveren, så kortet er klar, når siden åbner. Knappen **Alle menukort** over overskriften fører tilbage til oversigten.
2. Har afdelingen intet kort, står der "Intet menukort for denne afdeling endnu". Tryk **Opret menukort**.
3. Byg kortet:
   - **Tilføj kategori**: dansk titel og valgfri engelsk titel.
   - **Tilføj hel kategori**: vælg en kategori fra afdelingens katalog. Der oprettes en kategori med samme navn og de synlige retter i katalogets rækkefølge. Retter, der allerede står på kortet, springes over.
   - I en kategori: **Tilføj retter** åbner en søgning i afdelingens synlige retter med navn, afhentningspris, menukort-pris og billede. Retter kan flyttes op og ned og fjernes. Kategorier kan omdøbes, flyttes og slettes.
   - En ret kan kun stå ét sted på kortet.
4. Vælg **Ret på forsiden** og slå **Publicér menukortet** til eller fra.
5. Tryk **Gem menukort**. Intet gemmes før. Under knapperne står, om kortet er udgivet, eller om der er ændringer, der ikke er gemt. Forlader du siden med ændringer, der ikke er gemt, spørger siden først.

Retter, der senere bliver inaktive, slettes eller flyttes til en anden afdeling, står med mærket "Vises ikke". De bliver i opsætningen, men vises ikke for gæsterne. De kan fjernes og gemmes som normalt.

## Mangler og oversættelser

Panelet **Mangler** viser retter på kortet uden engelsk navn eller beskrivelse, uden billede, eller med en menukort-pris under afhentningsprisen.

**Foreslå alle oversættelser** laver engelske forslag (Gemini) til de manglende felter, højst 200 retter ad gangen. Eksisterende engelske tekster genoversættes ikke. Forslagene vises i en tabel med dansk og engelsk side om side og kan rettes. Først **Gem oversættelser** skriver dem på produkterne, og kun felterne `translations.en.productName` og `translations.en.description`. Et tomt felt fjerner den engelske tekst. **Kassér forslag** gemmer intet.

## Links

- **Åbn forhåndsvisning** åbner `/{brand}/menukort/{afdeling}?preview=1` på admin-domænet (orderfly.dk) i en ny fane, fordi login-cookien kun gælder dér og ikke på brandets underdomæne. Forhåndsvisningen viser også et kort, der ikke er publiceret, for brugere med adgang.
- **Lav QR-kode** kan først bruges, når kortet er gemt. Den åbner QR-modulet med adresse (`https://{brand}.orderfly.dk/menukort/{afdeling}`), navn ("QR-menukort {afdeling}"), brand og afdeling udfyldt. Koden gemmes først, når man trykker Gem i QR-modulet. Lav én kode pr. bord, hvis der skal måles pr. bord.
- Mangler brandet eller afdelingen en webadresse (slug), vises ingen links.

## Data og samtidige ændringer

Kortet gemmes i `brands/{brandId}/menuCards/{locationId}` (se `docs/firestore-schema.md`). Det indeholder kun produkt-id'er. Ved hver gem tjekker serveren, at afdelingen er aktiv og hører til brandet, og at hver ret (også forsidens) findes i brandet og sælges i afdelingen. Ellers afvises gem med en dansk fejl, og intet ændres.

Hver gem tæller `revision` op. Har en anden gemt kortet, siden du åbnede det, afvises din gem med "Menukortet er ændret af en anden …". Dine ændringer bliver i formularen; genindlæs for at se den nyeste version.

Gem og oversættelser rydder ikke storefront-cachen: en revalidering inde i en server action sender hele den genberegnede side med tilbage i svaret, og det gav "network error" i produktion (1.6.0). Den offentlige side viser derfor ændringerne senest efter et minut.

## Test

- `tests/unit/menu-card-admin.cjs`: rettigheder (se/redigér, andet brand og anden afdeling), produktejerskab og afdeling, inaktiv afdeling, samtidige ændringer, oversættelser skriver kun `translations.en`, forslag kræver begge rettigheder og skriver intet.
- `tests/unit/menu-card-admin-browser.cjs`: oversigtens tabel (én række pr. afdeling, status, retter, sidst gemt og link til afdelingens side ved 390 og 1440 px), tom oversigt, ingen adgang, login-omstilling og læsefejl (`MENU_CARD_SCREENSHOT_DIR=<mappe>` gemmer skærmbilleder af oversigten); opret kort ud fra en kategori, flyt og fjern retter, publicér og gem ved 390 og 1440 px, forslag og gem af oversættelser, konflikt og læseadgang (alle serverkald opsnappes).
- `tests/unit/qr-manager-browser.cjs` og `tests/unit/qr-workspace-browser.cjs`: QR-modulets udfyldning fra et link.
