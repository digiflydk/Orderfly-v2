# Public website tracking policy (#24 / #47)

This is a bounded CSP repair for **esmeraldapizza.dk**, not Orderfly merchant tracking. Base main `7a5a2fb40ae593783b616cee92ccc5b239745a99`. Consent/payload changes belong to the separate #47 agent. The production release switch stays disabled; no deployment, provider configuration, event, subscription, secret, DNS or production-data change is made here.

## Source inventory

The captured104-page website payload SHA256 `abf960936b1e791fdab8b7bfaae64fa5600136cec040a8bf7c6536b4286cca2b` contains GTM `GTM-52G3QF76` and Meta pixel `773544982454626` on104pages. Homepage Club measurement targets website GA4 `G-F9XCDW2586`; no merchant property is substituted. The captured Meta loader runs early with revoked consent and queued PageView; captured GTM starts without waiting for consent. Those payload defects are owned by #47, not fixed by allowing network sources.

Read-only retrieval on2026-10-28 of the exact public GTM container returned resource version22. Its13tags include GA4 configuration, `analytics_consent_granted`, `order_click`, `booking_click`, booking widget events, conversion linker20 and **Google Ads AW-17906276961**. The `gtm.init` rule adds GA4tag5, conversionlinker20 and AdsGoogleTag23. The linker enables cross-domain linking to `dully.io, esmeraldapizza.dk` and URL passthrough. Consent-init template22 reads `fa-consent-*` cookies and sets optional states denied absent grants. This is source inspection, not runtime execution or account receipt. Hashes/structured inventory are in `website-tracking-evidence.json`; downloaded copyrighted SDK bodies are not committed.

## Added permission and evidence

| CSP directive/source | Evidence and boundary |
| --- | --- |
| script/img/connect `https://www.googletagmanager.com` | Google's official CSP guide specifies this exact origin for GTM. A loader-path-only policy prevented Google tag/destination scripts under the same origin. No Tag Assistant/debug origin allowed. |
| connect `https://www.google.com` | Official GTM baseline requirement; this is shared infrastructure and must **not** be called an Ads-blocking boundary. |
| img/connect `https://www.google-analytics.com/g/collect` and `https://region1.google-analytics.com/g/collect` | Retrieved website container/GA SDK construct `/g/collect` using configured region1 (DK/DK-83), with www fallback. Only these concrete hosts/path are added, not all Analytics subdomains. |
| script `https://connect.facebook.net/signals/config/773544982454626` | Retrieved Meta SDK constructs its per-pixel configuration script under this exact path. The captured website pixel identifies the only permitted ID. |
| img `https://www.facebook.com/tr/` and connect same | Retrieved Meta SDK defines this beacon endpoint and uses sendBeacon. Existing noscript `/tr` image permission remains. No general Facebook/Instagram/network wildcard added. |

Official primary references checked2026-10-28: [Google CSP guide](https://developers.google.com/tag-platform/security/guides/csp) (updated2026-09-18) and [Google consent-mode overview](https://developers.google.com/tag-platform/security/concepts/consent-mode). Google distinguishes blocking tags until consent from loading them with denied storage: the latter can send cookieless measurements. Therefore denied flags alone cannot establish no network traffic. Meta documentation retrieval was unavailable; Meta endpoint findings above come from the actual public SDK body, not third-party documentation.

## Concrete unresolved release gates

1. **Mixed Google categories.** Loading this GTM container on analytics-only consent also initializes Ads/linker tags. No known evidence yet proves the desired category-specific network boundary or appropriate link decoration. Root/#47 must verify or explicitly configure the published container and test denied, analytics-only, marketing-only, combined and revoked choices. No remote configuration changed here. CSP is not a consent manager.
2. **Dynamic destinations.** Ads-specific domains, country-specific Google domains, alternative GA collection destinations, Meta plugin/config-driven endpoints and Omnisend downstream assets/API remain unapproved. The SDKs contain optional paths; their presence alone does not justify allowing every endpoint. No wildcard is added. A successfully loaded SDK is not complete tracking acceptance.
3. **Provider/browser proof.** Root must observe actual resource requests and CSP violations on an authorized host, confirm IDs and one-event behavior after the selected consent, and verify revocation. Provider receipt/dedup is separate from command queues and HTTP200 script retrieval. No events were submitted during this investigation.
4. **Omnisend.** Prior #24 account-read evidence confirms embedded form configuration, not dynamic origin inventory. Prior launcher403 is not retried here. Existing homepage documentation also records a competing-popup/manual-trigger release step; inspect actual provider settings/behavior before claiming only one popup.

Existing preview CSP remains offline/noindex. Public booking/contact permissions remain path-scoped. mPanel policy and merchant code are untouched. Existing unsafe-inline/eval allowances are unchanged; this PR does not claim a nonce migration. No new CSP reporting endpoint is introduced.

## Verification and ownership

`node --test tests/unit/website-tracking-policy.cjs tests/unit/esmeralda-public-host.cjs` checks exact directives, rejected unapproved origins, preview isolation, route scopes and disabled release default. `npm run typecheck` is required. These are local code checks, not browser or service acceptance. Independent current-head review and root's serial release gates remain required. #24 stays blocked on the named runtime/provider/consent conditions even if this bounded code PR passes review.

## Follow-up: embedded newsletter CSP, 2026-10-28

The combined consent repair is live at `7055f5a4`; the release switch is enabled. This follow-up addresses the observed newsletter loading failure. Omnisend's public `inshop/launcher-v2.js` version4.0.1 calls `wt.omnisendlink.com/REST/inShop/v1/getSettings` and loads `omnisnippet1.com/forms/main.js`. That forms SDK uses `forms.soundestlink.com/REST/forms/v1/renderedForms` (list and form-specific/targeting subpaths) and `/REST/forms/v2/subscribe`. These exact script/API paths are now allowed. The current embedded form `69676d920d7f53dc4d707a29`, read through the connected brand account, renders an Inter stylesheet at `fonts.soundestlink.com/fonts/css/`; that stylesheet references font files at `/fonts/static/`. Only those stylesheet/font path prefixes are added. No broad Omnisend origin wildcard, monitoring script, push service, general API, or web-tracking endpoint is added.

Source responses were read on2026-10-28 without subscribing a contact. The public brand settings report push disabled. Existing consent gates still apply to the initial loader and withdrawal reload; CSP permissions do not themselves load resources. A real-SDK isolated Chromium check intercepts every request and supplies downloaded public SDK/config/form bodies, so it sends no external tracking or subscription. Relevant committed consent browser tests and policy tests must also pass. Live form rendering remains a post-deployment check; successful rendering does not establish submission, provider receipt or CAPTCHA acceptance. No subscription test is authorized.

The earlier source inventory/release-gate notes describe the initial policy work. Google container access/category configuration, broader provider event delivery, and contact activation remain separate unresolved work.

## Follow-up: homepage review avatars, 2026-11-10 (removed in 1.23.0)

Since the light design went live (1.23.0) the homepage reviews show no photos, so the Google photo hosts below are no longer in the CSP; the text is kept as history.

The homepage review section (#859) shows Google reviewer photos. Its earlier CSP addition `https://*.googleusercontent.com` was a wildcard, which this policy and `tests/unit/esmeralda-public-host.cjs` / `tests/unit/website-tracking-policy.cjs` forbid. It is replaced by the exact Google profile-photo hosts `lh3`–`lh6.googleusercontent.com` (`REVIEW_PHOTO_HOSTS` in `src/lib/esmeralda-public-host.ts`), still only on `/`. All live review photos read on 2026-11-10 use `lh3`. `preview/esmeralda/adapters/website-reviews.js` renders a photo only from these hosts; any other photo URL falls back to the initials avatar, so the page never requests a blocked image.

Homepage hash checks: `/` is served with the review section inserted at response time, so `tests/helpers/website-served-sha.cjs` derives its expected bytes from the pinned manifest bytes plus `insertWebsiteReviews`. Every other route still compares directly with its manifest hash.

## Follow-up: Meta Event Setup Tool, 2026-11-10

Esmeralda's Meta marketing manager could not use Meta's Event Setup Tool (Events Manager → Hændelsesadministrator) on www.esmeraldapizza.dk. The tool injects its own Meta scripts, an overlay iframe from `www.facebook.com`, and API calls. The policy above allowed only the pixel loader, its config path and the `/tr` beacon, with `frame-src 'self'`, so the tool was blocked.

PO decision: allow the tool permanently. Meta is now allowed by exact origin instead of exact path, on every public page:

| Directive | Meta sources |
| --- | --- |
| script-src | `https://connect.facebook.net`, `https://www.facebook.com` |
| connect-src | `https://www.facebook.com`, `https://graph.facebook.com`, `https://connect.facebook.net` |
| img-src | `https://www.facebook.com`, `https://static.xx.fbcdn.net` |
| style-src | `https://static.xx.fbcdn.net` |
| frame-src | `https://www.facebook.com` |

- No wildcard and no other Facebook, Instagram or fbcdn host is added. Google Ads/DoubleClick stay blocked. `tests/unit/website-tracking-policy.cjs` pins the exact Meta origin set.
- The exact endpoints the tool uses could not be observed from the build environment (Meta hosts are not reachable there), so this set is based on Meta's public hosts. If the tool still reports a block, the browser console lists the refused URL ("Refused to … because it violates the Content Security Policy"). Add only that host.
- Consent is unchanged: the pixel and the tool's scripts load only after the visitor accepts marketing cookies. To use the tool, accept all cookies on the site first (or open the site in a window where that choice is saved), then start the tool from Events Manager.
- Events created in the tool are stored in Meta's account and are not in this repository.

## Follow-up: Google Ads through GTM, 2026-11-10

PO decision: GTM owns Google Ads. The website CSP therefore allows the Google Ads hosts from Google's tag-platform CSP guide for conversions and remarketing, plus `ad.doubleclick.net`, which the published GTM-PK4J8ZFD was observed to request. These hosts were blocked before. Exact hosts only, pinned by `tests/unit/website-tracking-policy.cjs`:

| Directive | Google Ads sources |
| --- | --- |
| script-src | `https://www.googleadservices.com`, `https://googleads.g.doubleclick.net` |
| img-src | `https://www.googleadservices.com`, `https://googleads.g.doubleclick.net`, `https://ad.doubleclick.net`, `https://pagead2.googlesyndication.com`, `https://google.com`, `https://www.google.dk`, `https://www.google.com` |
| connect-src | the same Ads request hosts (`www.google.com` was already allowed) |
| frame-src | `https://bid.g.doubleclick.net`, `https://td.doubleclick.net` |

Google's guide could not be fetched from the build environment on this date, so the host list follows the guide's published Ads entries; `www.google.dk` stands in for the visitor's country domain. If the browser console reports a refused Google host after release, add only that host. `tagmanager.google.com` and Tag Assistant stay blocked. Consent gating is described in [website consent](website-consent.md).

## Follow-up: GA4-destinationer og Omnisend, 2026-12-03

Issue #947. Admatic reported on 2026-12-03 that the website CSP blocked part of GA4 and Omnisend, and the live CSP header confirmed it: `connect-src` and `img-src` allowed only the paths `https://www.google-analytics.com/g/collect` and `https://region1.google-analytics.com/g/collect`, while GA4 also sends to `region1.analytics.google.com` and `stats.g.doubleclick.net`. GA4 data was partly lost and Google Tag Manager showed a warning, which hampers reconciling ad purchases with orders.

PO decision: fix GA4 measurement now with **exact hosts**, not the wildcards Admatic suggested (`https://*.google-analytics.com`, `https://*.analytics.google.com`, `https://*.googletagmanager.com`). Those match Google's CSP guide, but this policy and its tests forbid `*`. If the browser console still reports a refused GA4 host after release, add only that host.

| Directive | Sources added |
| --- | --- |
| connect-src and img-src | `https://www.google-analytics.com`, `https://region1.google-analytics.com`, `https://region1.analytics.google.com`, `https://www.analytics.google.com`, `https://stats.g.doubleclick.net` (`GA4_REQUESTS`; they replace the two `/g/collect` paths) |
| connect-src | `https://wt.omnisendlink.com/REST/webTracking/v1/event` (Omnisend web tracking) |
| script-src | `https://omnisnippet1.com/monitoring/monitoring.js` (Omnisend monitoring script) |

Omnisend consent: both Omnisend paths are requested by Omnisend's launcher, and `preview/esmeralda/adapters/website-consent.js` loads that launcher only when marketing (`ad_storage`) is granted, on the exact public origins, once per document; revoking marketing reloads the page without it (see [website consent](website-consent.md)). The eager Omnisend snippets were removed from the captured pages (`tests/unit/website-consent-payload.cjs`), and `tests/unit/website-consent.cjs` / `website-consent-browser.cjs` prove no Omnisend script before marketing consent. The CSP permission itself loads nothing.

`tests/unit/website-tracking-policy.cjs` pins the exact GA4 host set, the DoubleClick host set (now including `stats.g.doubleclick.net`), the two exact `wt.omnisendlink.com` paths and the absence of `/g/collect` paths and wildcards. Live check after release (read-only): the CSP header on www.esmeraldapizza.dk contains the new hosts and no `*`; after accepting cookies, the console shows no CSP block of GA4, and GA4 realtime shows page views.
