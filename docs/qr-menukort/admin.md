# QR-menukort: administration

Driftsvejledning til modulet **QR-menukort** i Orderfly-admin (`/superadmin/menu-cards`, i menuen under Promotions ved siden af QR-koder). Planen står i `analyse-og-plan.md` (C1, C2 og C4).

## Adgang

| Handling | Kræver |
|---|---|
| Se modulet og et menukort | `orderfly.menu_cards:view` på brand og afdeling |
| Oprette, ændre, publicere og skjule | `orderfly.menu_cards:edit` på brand og afdeling |
| Knappen "Lav QR-kode" | `orderfly.qr_codes:create` på afdelingen |

Rettigheden `orderfly.menu_cards` er ikke tildelt nogen ved udrulning. En administrator tilføjer den til roller i mPanel. En bruger, hvis første tilladte modul er QR-menukort, lander her fra mPanel. Serveren tjekker alle rettigheder igen ved hver handling; knapper, der skjules i browseren, er kun præsentation.

## Sådan bruges modulet

1. **Oversigten** (`/superadmin/menu-cards`) er en tabel som de øvrige oversigter i admin, med én række pr. aktiv afdeling, du har adgang til. Kolonnerne er afdeling, brand, status, antal retter, sidst gemt (dansk tid) og **Åbn**. Status er **Udgivet**, **Ikke udgivet** eller **Ikke oprettet** med en kort forklaring under mærket (fx at QR-koden viser "siden findes ikke", indtil kortet udgives). Har du ingen afdelinger, står det i tabellen. Tryk **Åbn** for at bygge afdelingens kort.
   Afdelingens side (`/superadmin/menu-cards/{brandId}/{locationId}`) hentes på serveren, så kortet er klar, når siden åbner. Knappen **Alle menukort** over overskriften fører tilbage til oversigten.
2. Har afdelingen intet kort, står der "Intet menukort for denne afdeling endnu". Tryk **Opret menukort**.
3. Byg kortet:
   - **Tilføj kategori**: dansk titel. Den engelske titel oversættes automatisk; skriv kun en, hvis du vil rette oversættelsen.
   - **Tilføj hel kategori**: vælg en kategori fra afdelingens katalog. Der oprettes en kategori med samme navn og de synlige retter i katalogets rækkefølge. Retter, der allerede står på kortet, springes over.
   - I en kategori: **Tilføj retter** åbner en søgning i afdelingens synlige retter med navn, afhentningspris, menukort-pris og billede. Retter kan flyttes op og ned og fjernes. Kategorier kan omdøbes, flyttes og slettes.
   - En ret kan kun stå ét sted på kortet.
4. Vælg **Ret på forsiden** og slå **Publicér menukortet** til eller fra.
5. Tryk **Gem menukort**. Intet gemmes før. Under knapperne står, om kortet er udgivet, eller om der er ændringer, der ikke er gemt. Forlader du siden med ændringer, der ikke er gemt, spørger siden først.

Retter, der senere bliver inaktive, slettes eller flyttes til en anden afdeling, står med mærket "Vises ikke". De bliver i opsætningen, men vises ikke for gæsterne. De kan fjernes og gemmes som normalt.

## Mangler og oversættelser

Panelet **Mangler** viser retter på kortet uden billede eller med en menukort-pris under afhentningsprisen.

**Engelsk er automatisk** (ejerbeslutning 2026-12-14, 1.10.0; erstatter de manuelle forslag fra 1.6.0). Kategorititler, retternes navne og beskrivelser og allergenernes navne på kortet oversættes af Gemini (`src/lib/menu-card/translations.ts`, samme prompt som produktarket; modellen er aliaset `gemini-flash-latest` i `src/ai/genkit.ts`, som Google selv flytter til den aktuelle Flash-model, så en udfaset modelversion ikke stopper oversættelserne – 1.10.1):

- **Når kortet gemmes**, oversættes alle tekster på kortet, der endnu ikke har engelsk. Beskeden siger "Menukortet er gemt og oversat til engelsk." Fejler oversættelsen helt eller delvist, er kortet stadig gemt, beskeden siger det, og gæsterne ser dansk tekst, indtil det lykkes. Det sikre tidspunkt for oversættelse er gem.
- **Når en gæst åbner kortet** og der mangler engelsk (fx en ret, der er omdøbt i kataloget), oversættes det, mens siden indlæses (højst 8 sekunder), højst én gang pr. kort hvert 10. minut. Tager det længere eller fejler Gemini, vises den danske tekst, og et senere besøg prøver igen.
- En tekst, der ikke kan sendes (tom eller over 120/1000 tegn), gemmes som den danske og prøves ikke igen. Fejler en portion, gemmes de andre, og kun de fejlede prøves igen.
- Oversættelserne gemmes pr. kort i `brands/{brandId}/menuCardTranslations/{locationId}`, nøglet på den danske tekst: ændres den danske tekst, oversættes den igen, og tekster, der ikke længere står på kortet, ryddes væk (kun hvis kortet ikke er gemt igen undervejs, så en nyere version aldrig mister sine oversættelser). En person-skrevet engelsk beskrivelse vises, også når den danske mangler. Produkterne skrives aldrig.
- **Rette en oversættelse:** skriv den engelske tekst på produktarket ("Engelsk (menukort)"), i kategoriens felt "Engelsk titel" eller på allergenet. En tekst skrevet af en person bruges altid før den automatiske.

## Links

- **Åbn forhåndsvisning** åbner `/{brand}/menukort/{afdeling}?preview=1` på admin-domænet (orderfly.dk) i en ny fane, fordi login-cookien kun gælder dér og ikke på brandets underdomæne. Forhåndsvisningen viser også et kort, der ikke er publiceret, for brugere med adgang.
- **Lav QR-kode** kan først bruges, når kortet er gemt. Den åbner QR-modulet med adresse (`https://{brand}.orderfly.dk/menukort/{afdeling}`), navn ("QR-menukort {afdeling}"), brand og afdeling udfyldt. Koden gemmes først, når man trykker Gem i QR-modulet. Lav én kode pr. bord, hvis der skal måles pr. bord.
- Mangler brandet eller afdelingen en webadresse (slug), vises ingen links.

## Data og samtidige ændringer

Kortet gemmes i `brands/{brandId}/menuCards/{locationId}` (se `docs/firestore-schema.md`). Det indeholder kun produkt-id'er. Ved hver gem tjekker serveren, at afdelingen er aktiv og hører til brandet, og at hver ret (også forsidens) findes i brandet og sælges i afdelingen. Ellers afvises gem med en dansk fejl, og intet ændres.

Hver gem tæller `revision` op. Har en anden gemt kortet, siden du åbnede det, afvises din gem med "Menukortet er ændret af en anden …". Dine ændringer bliver i formularen; genindlæs for at se den nyeste version.

Gem rydder ikke storefront-cachen: en revalidering inde i en server action sender hele den genberegnede side med tilbage i svaret, og det gav "network error" i produktion (1.6.0). Den offentlige side viser derfor ændringerne senest efter et minut; nye oversættelser vises straks, fordi siden læser dem uden cache.

## Test

- `tests/unit/menu-card-admin.cjs`: rettigheder (se/redigér, andet brand og anden afdeling), produktejerskab og afdeling, inaktiv afdeling, samtidige ændringer; gem oversætter de tekster, der mangler engelsk (navne og beskrivelser hver for sig, i portioner), bruger tekster skrevet af en person, skriver aldrig produkter, genoversætter en ændret dansk tekst og fjerner gamle, og en fejlet oversættelse fortryder ikke gem.
- `tests/unit/menu-card-admin-browser.cjs`: oversigtens tabel (én række pr. afdeling, status, retter, sidst gemt og link til afdelingens side ved 390 og 1440 px), tom oversigt, ingen adgang, login-omstilling og læsefejl (`MENU_CARD_SCREENSHOT_DIR=<mappe>` gemmer skærmbilleder af oversigten); opret kort ud fra en kategori, flyt og fjern retter, publicér og gem ved 390 og 1440 px, gem med og uden lykkedes oversættelse (ingen oversættelsesknapper), konflikt og læseadgang (alle serverkald opsnappes).
- `tests/unit/qr-manager-browser.cjs` og `tests/unit/qr-workspace-browser.cjs`: QR-modulets udfyldning fra et link.
