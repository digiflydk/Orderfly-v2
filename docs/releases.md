# Orderfly releases

Every release bumps `version` in `package.json` (semver: minor for features, patch for fixes) and adds a line here. The number is shown at the bottom of the SuperAdmin and admin sidebars and returned by `/api/health` as `version`, so the owner can see what is live. The newest release is first.

| Release | Date | Issue/PR | What changed |
|---|---|---|---|
| 1.11.2 | 2026-12-14 | Campaign menus | The photos of the new lunch menus and the pizza & pasta menu now show in the webshop and on the QR menu card; they were missing from the published site. |
| 1.11.1 | 2026-12-14 | QR-menukort | The English QR menu card shows English for every dish, campaign menu, category and description at Amager without any AI: Orderfly writes the English texts itself and adds them with the release, so translation has no running cost; new dishes show in Danish until they are added the same way or staff write English in the product sheet. |
| 1.11.0 | 2026-12-14 | QR-menukort | The QR menu card can show campaign menus (Combo Deals) next to dishes, with price, photo, contents and a short line such as "Fri–Sun from 15:00", a menu can be the cover picture, a dish can be marked "Kun i menuer" so it is only sold inside menus, a menu can be marked "Kun i restauranten" so it is shown on the QR menu card but cannot be ordered online, and Esmeralda Amager gets its new lunch, 3-course and Steak & fries menus with Cheese burger and a steak sauce choice. |
| 1.10.1 | 2026-12-14 | QR-menukort | The automatic English translation of the QR menu card works live: it used a Gemini model Google has retired, and now uses Google's current Flash model, which Google keeps up to date. |
| 1.10.0 | 2026-12-14 | QR-menukort | The QR menu card is translated into English automatically: category titles, dishes, descriptions and allergens are translated when the card is saved, and new or changed dishes are picked up on their own; staff only write English to correct a translation. |
| 1.9.0 | 2026-12-14 | QR-menukort | The QR-menukort overview in admin is a table like the other admin lists. On the QR menu card the categories, back and next buttons sit at the bottom of the screen and are always visible, the cookie banner is one slim line at the top, and the card passes the SEO check: it may be indexed and points search engines to the restaurant's webshop menu so the two never compete. |
| 1.8.0 | 2026-12-14 | QR-menukort | The QR menu card feels like an app: the cover dish fills the screen with "Åbn menukortet" at the bottom, each category is one scrolling page with all its dishes, a menu bar stays on top with the categories icon and back/forward buttons, the page thumbnails are gone and the allergen box is hidden when a dish has no allergen information. |
| 1.7.0 | 2026-12-14 | QR-menukort | QR-menukort opens on an overview of the restaurants with each menu card's status (published, not published, not created); clicking a restaurant opens its own menu card, which now loads with the page; saving no longer fails with "network error" and the guest page shows changes within a minute. |
| 1.6.0 | 2026-12-14 | Esmeralda #542 | New QR menu card: guests scan a QR code and flip through the restaurant's menu on their phone in Danish or English; staff choose the dishes, menu-card prices and English texts in admin. |
| 1.5.0 | 2026-12-13 | Esmeralda #536 | Roles can now be given Marketing rights (see, create, edit, delete and approve) for the new Marketing module in OPSFLY. |
| 1.4.1 | 2026-12-12 | Frost pizza | The top banner on the product page shows the new photos of all four halal frost pizzas: Kylling, Pepperoni, Sucuk and Kebab. |
| 1.4.0 | 2026-12-12 | Frost pizza | The product page shows all four halal frost pizzas: Sucuk and Kebab now have their own cards and product pages beside Pepperoni and Kylling, and all four are shown with the same kind of pack photo. |
| 1.3.1 | 2026-12-11 | Campaign | The "3 retter · 149 kr." campaign is now the first slide of the homepage's top banner instead of a separate section below it. |
| 1.3.0 | 2026-12-10 | Campaign | The Esmeralda homepage shows the "3 retter · 149 kr." weekend menu right after the top banner, with a "Book bord" button to table booking. |
| 1.2.3 | 2026-12-09 | Data fix | The duplicate Esmeralda Club member signed up with a mistyped e-mail address (hormail.com) is removed, so the customer has one membership. |
| 1.2.2 | 2026-12-03 | #947 | The website lets Google Analytics 4 send all its measurements and lets Omnisend web tracking run after marketing consent, so website visits and ad results can be measured fully. |
| 1.2.1 | 2026-11-29 | PR #943 follow-up | Checkout shows one consistent delivery time, survives a wrong device clock and never shows an outdated delivery price; long order details reach the courier marked as shortened. |
| 1.2.0 | 2026-11-28 | #944 | Epson TM-m30II and TM-m30III printers (80 mm) can print orders, reprints and test receipts through Epson Server Direct Print. |
| 1.1.1 | 2026-11-28 | PR #941 | The daily Dully import handles more than 100 orders (several batches) without timing out. |
| 1.1.0 | 2026-11-28 | PR #942 | Release number shown in the admin portals; new development process for every task. |

Releases before 1.1.0 were not numbered; see `docs/CHANGELOG-SUMMARY.md` and the merged pull requests.
