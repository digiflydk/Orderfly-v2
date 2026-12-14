# QR-menukort: produktark og allergener

Felterne, som QR-menukortet bruger fra produkt- og allergenarket. Rettighed: `orderfly.catalog:edit` (produkter) og platform-superbruger (allergener), som før.

## Produktarket (`/superadmin/products`)

| Felt | Gemmes som | Regel |
|---|---|---|
| Pris på menukort | `priceMenuCard` (tal ≥ 0) | Tom = afhentningsprisen (`price`) bruges. Vises kun på QR-menukortet og påvirker aldrig bestilling, kurv eller betaling. |
| Navn på engelsk | `translations.en.productName` (højst 120 tegn) | Tom = det engelske navn, Orderfly har lagt på menukortet (se `admin.md`), ellers det danske. |
| Beskrivelse på engelsk | `translations.en.description` (højst 1000 tegn) | Tom = den engelske beskrivelse, Orderfly har lagt på menukortet, ellers den danske. |
| Kun i menuer | `comboOnly` (sand/falsk) | Slået til = retten vises ikke i webshoppen eller som ret på QR-menukortet og kan kun vælges i menuer (Combo Deals), hvor den også står i menuens indholdslinjer på kortet. Et gem uden feltet lader værdien stå. |
| Kun i restauranten | `dineInOnly` (sand/falsk) | Slået til = retten vises kun på QR-menukortet og kan ikke bestilles i webshoppen (kategorier, tilbud, søgning, produktlinks, mersalg, kurv og checkout springer den over eller afviser den). Til fx kaffe, øl og is i kugler (1.12.0). Et gem uden feltet lader værdien stå. |

- Et tømt felt fjerner værdien ved gem. Er begge engelske felter tomme, fjernes `translations.en` helt.
- Et gem uden de engelske felter (fx fra et ældre skema) lader de gemte oversættelser stå.

## Oversættelsesforslag

- Knappen **Foreslå oversættelse** sender det danske navn og den danske beskrivelse, som de står i formularen lige nu, til serverhandlingen `suggestProductTranslation` (`src/app/superadmin/products/translation-actions.ts`).
- Serveren kræver `orderfly.catalog:edit` på produktets brand og afdelinger og afviser tom eller for lang dansk tekst, før Gemini kaldes.
- Forslaget udfylder kun de engelske felter, med noten "Forslag – gennemse og gem for at godkende." Intet gemmes af forslaget.
- **Godkendelse = gem.** Først når medarbejderen gemmer produktet, er den engelske tekst godkendt og vises på kortet.
- Fejler oversættelsen, vises "Oversættelsen kunne ikke laves. Prøv igen." og felterne er uændrede.

## Allergenarket (`/superadmin/allergens/new` og `/superadmin/allergens/edit/{id}`)

| Felt | Gemmes som | Regel |
|---|---|---|
| Engelsk navn | `translations.en.allergenName` (højst 60 tegn) | Tom = feltet slettes, og menukortet viser det engelske navn, Orderfly har lagt på kortet, ellers det danske. |

Den offentlige allergen-API (`/api/public/allergens`) er uændret.

## Test

`tests/unit/menu-card-product-sheet.cjs` (gem og ryd pris, oversættelser og "Kun i menuer", for lang tekst, forslagets adgangskontrol og at det aldrig skriver) og `tests/unit/product-save-browser.cjs` (produktarket i browseren, også "Kun i menuer" slået til, genindlæst og slået fra). Gemini er mocket i alle tests.
