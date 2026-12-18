# Google feedback import

Automatic import (release 1.24.0): an editor connects the restaurant's Google Business Profile once in Superadmin; afterwards the up to 100 most recently updated five-star reviews are fetched every day. Google content is shown on www.esmeraldapizza.dk only when publication is turned on for the location, and only reviews written in Danish or without text. Google data never enters internal feedback statistics.

## Administration

Feedback settings links to `/superadmin/feedback/google`. Each active, authorized brand/location shows the Google connection, last import, last outcome, whether the reviews are shown on the website, and the imported rows (original text, author, date, optional Google-hosted avatar; anonymous reviewers stay anonymous). Only brand-wide feedback editors can connect, import, choose a Google location or change publication. Every server action repeats permission and location-ownership checks; inactive brands/locations are rejected.

1. **OAuth client (platform administrators only).** "Google OAuth-klient" stores the Google Cloud OAuth client ID and secret. The secret is sealed with AES-256-GCM (`src/lib/sealed-secret.ts`) under a key derived from the existing server secret `ORDERFLY_FEEDBACK_TOKEN_SECRET`, stored in `googleFeedbackClient/oauth` and never returned to a browser. The page shows the redirect URI to register: `https://orderfly.dk/superadmin/feedback/google/callback`.
2. **Connect.** "Forbind Google-profil" (only on orderfly.dk, so the state cookie and callback share a host) starts Google consent for scope `business.manage` with offline access. The state is `<locationId>.<random nonce>`; the nonce is held in the host-only, HTTP-only cookie `__Host-google-feedback-state` and its SHA-256 hash in `googleFeedbackConnections/{locationId}` for ten minutes. The callback route (`src/app/superadmin/feedback/google/callback/route.ts`) requires a matching cookie, unexpired single-use hash and the editor's access again, exchanges the code, and lists the profiles the Google user manages (Account Management and Business Information APIs; first page: 20 accounts, 100 locations each). The refresh token is stored sealed in the connection document; the browser only receives a status code.
3. **Choose location.** With exactly one Google location it is selected and imported at once. With several, the editor picks one of the listed locations; any other value is rejected.
4. **Publication.** "Vis danske femstjernede Google-anmeldelser på hjemmesiden" sets `showPublicly` on the import. Every import keeps the choice.

Revoking the app's access in the Google account, or rotating `ORDERFLY_FEEDBACK_TOKEN_SECRET`, stops imports until the profile is connected again (rotation also requires saving the client again). The former environment configuration (`GOOGLE_FEEDBACK_CLIENT_ID`, `GOOGLE_FEEDBACK_CLIENT_SECRET`, `GOOGLE_FEEDBACK_CONNECTIONS`, `GOOGLE_FEEDBACK_PUBLIC_ENABLED`) is removed.

## Google Cloud setup (owner, once)

Create a Google Cloud project, enable "My Business Account Management API", "My Business Business Information API" and "Google My Business API" (v4 reviews), and request Business Profile API access (Google approves it in a few days; until then calls return 403 or 429). Configure the OAuth consent screen and create an OAuth client of type Web application with the redirect URI above. Save the client in Superadmin, then connect the profile with a Google user that manages the Esmeralda profile.

## Import semantics

GET v4 accounts.locations.reviews.list, 50 rows per page, updateTime descending. Fetch all pages, with 100-page bound and repeated-token detection; retain at most 100 unique five-star reviews. Do not partially commit on failures. No review text rewriting. A snapshot above 800 KB fails closed. Tokens, Google response errors and client secrets are never returned to the UI or logged.

`googleFeedbackImports/{locationId}` stores a separate private snapshot, status, actor (`system` for the daily run), attempt and import timestamps, expiry and the publication choice. A transaction lease prevents overlapping imports for 30 minutes. Success atomically replaces the snapshot, removing reviews no longer in the selected source set. A failed attempt retains the original content and expiry. Fresh content expires after 29 days and expired content is never returned. Existing Firestore rules deny direct client access to all three collections.

**Daily refresh.** The authenticated worker heartbeat `/api/internal/feedback/send` runs `runGoogleReviewSync`: a connected location is imported again when its last successful import is more than 20 hours old; after a failure it is retried at most once an hour. A connection whose brand or location is no longer active is recorded as status `FORBIDDEN` (only on that brand's own import document) and makes no Google call. The content therefore never reaches the 29-day expiry while Google access works, which stays within Google's 30-day caching limit.

Before relying on TTL, configure Firestore TTL for `googleFeedbackImports.expiresAt` in data project `orderfly-39325` and exclude this transient collection from durable exports/backups. Read-time expiry is enforced regardless.

## Website: Danish only

`/_reviews/customer-reviews.json` (`src/lib/feedback/website-reviews.ts`) adds Google reviews after the restaurant's own five-star feedback when `showPublicly` is on and the import has not expired. Google may append a machine translation; only the reviewer's own text is used (the text after "(Original)", otherwise the text before "(Translated by Google)"). A review is shown when it has no text, or when its text uses only Danish letters (a–z, æ, ø, å, é; any ä, ö, ü, ñ, à and similar skips it), contains at least one typically Danish word (or a lower-case word with æ/ø, so names such as Ørestad or Søren do not count) and no common word of English, German, Dutch, French, Spanish, Italian or Swedish. The rule fails closed: short or mixed texts such as "Super!" or "Nice pizza og god service" are skipped. Norwegian shares many Danish words and can pass. Foreign-language reviews are skipped, never translated.

## Verification

Run `npm run typecheck` and `node --test tests/unit/feedback-google-client.cjs tests/unit/feedback-google-import.cjs tests/unit/feedback-google-manual.cjs`. The unit tests execute the production modules with synthetic Firestore, access and Google I/O: sealed storage of secret and refresh token, platform-only client, cookie-bound single-use consent state, tenant checks, location choice, import authorization, publication kept across imports, failure retention, daily/hourly heartbeat scheduling, expiry, lease, manual import and the Danish-only website filter. Live import needs the owner's Google Cloud setup above.

Reference: https://developers.google.com/my-business/reference/rest/v4/accounts.locations.reviews/list
Storage: https://developers.google.com/my-business/content/policies

## Homepage carousel (follow-up in this PR; replaced in 1.23.0)

Since the light design went live (1.23.0, `docs/website-light-design.md`) the homepage shows the approved reviews in the light design's own rotating row; the dark carousel below, its adapter and its test are deleted. The text is kept as history.

The existing Orderfly website response inserts a scoped section immediately after the recommendation section, after verifying the original payload hash. Original packed assets and page inventory stay unchanged. The client adapter is included in standalone file tracing and served at the exact `/_reviews/rotation.js` route. `/_reviews/customer-reviews.json` returns a public projection of approved five-star Esmeralda/Amager feedback (up to 1,000); imported Google content is additionally opt-in through server environment `GOOGLE_FEEDBACK_PUBLIC_ENABLED=true`. This flag must stay unset until API access, public-display conditions, attribution and retention have been verified. No internal notes, customer contacts or OAuth credentials are exposed. The page hides the section on empty data or an unavailable feed.

Three cards appear on desktop, one on mobile. The supplied screenshot informs the card layout; Esmeralda's black background is retained. An eight-second timer pauses outside the viewport, on hover/focus, in hidden tabs and for reduced-motion preference. Explicit pause and next controls remain available. The client maintains a shuffled queue and seen IDs in sessionStorage, retaining progress across reloads within the same tab. Every available item is drawn once before reshuffling. The final batch may contain fewer than three items. Changed datasets remove missing IDs and incorporate new IDs; round boundaries avoid immediately repeating the last cards when alternatives exist. No fake reviews or verification badges are included.

Validation: `tests/unit/website-review-rotation.cjs` covers 3/3/3/1, fresh cycles, persistence, mobile, changing datasets, small/empty lists and exact insertion against the real homepage. Runtime/browser and live visual verification are still pending; do not claim this section is live.

## Manual first import (6 November 2026)

History. The reviewed Danish texts for the 44 manually imported reviews lived in the old carousel adapter and were removed with it in 1.23.0; since 1.24.0 the automatic Danish-only rule above applies and manual imports remain a fallback while API access is pending. The daily import replaces a manual snapshot once a profile is connected.
The Google page can be read while OAuth project setup is pending. Authorized editors may paste a JSON array in Feedback > Google-anmeldelser > Manuel Google-import. Required fields: reviewId, starRating FIVE, reviewer.displayName, optional googleusercontent profilePhotoUrl, comment, dateLabel (Danish absolute date or relative days/weeks), reviewUrl (HTTPS www.google.com/maps/). Up to 100 unique reviews, 800 KB maximum; duplicates, other ratings and invalid links/dates are rejected. Import uses the same brand/location access checks and transaction lease as API import. The explicit publication checkbox activates this location's snapshot. Replacement records importer/time, expires in 29 days and stays separate from internal feedback statistics. Relative Google dates are marked approximate on the website. No real review dataset is committed to git. Google links lead to the original review.

Release requested by PM: merge/deploy, import the first 100 five-star Google reviews, and publish selected existing internal feedback for the live section. Production publication remains a deliberate authenticated admin action.

Validation at release: TypeScript passed; 14 targeted unit tests passed; browser carousel test passed on desktop/mobile (including reload/no-repeat, HTML-safe comments, empty feed); 36 existing feedback browser regressions passed. Tests used the installed headless Chromium shell.

### Live contrast verification
Review paragraphs explicitly use dark text inside the light review cards. The browser regression test includes the site's global white paragraph styling and checks the resulting computed text colour.

### Danish website presentation (history, replaced in 1.23.0/1.24.0)
The 44 approved 2025–2026 Google reviews have reviewed Danish display text; 14 foreign-language comments are translated and visibly labelled. Original imported text remains unchanged. New Google IDs require Danish text review before appearing. Native Danish comments are shuffled before translations, then ratings without text, without repeating any review until the round finishes. Pause button removed; hover/focus, hidden-page and reduced-motion safeguards remain.

### Source icons and explanation
The homepage subtitle is removed. Google reviews use the Google G mark; internal feedback uses the website's existing Esmeralda favicon. A blue information control opens a source explanation with native keyboard/touch support and Escape dismissal. This is source attribution, not Trustindex verification; no third-party verification badge or claim is displayed.

### Rotation and placement correction
Reviews follow the Club benefits section headed LIDT MERE AT GLÆDE SIG TIL. Pointer hover (including sticky mobile hover) and focus on Next no longer suppress automatic rotation. Open source details and keyboard focus within a review card still pause it; closing/leaving resumes it. Hidden-page, offscreen and reduced-motion protections remain. The blue scalloped check icon opens source attribution, not Trustindex verification.

### Mobile autoplay correction
Reviews change discretely every four seconds, without sliding or fading, including when reduced motion is enabled. Touch focus remaining on a closed source badge no longer pauses autoplay; keyboard-visible focus and an open explanation still pause it. The script URL is versioned to invalidate previously cached clients.

### Four-second rotation (9 November 2026)
The automatic interval is four seconds on desktop and mobile. Existing no-repeat ordering and pause conditions are unchanged. Browser timing checks wait 4.5 seconds to detect regressions back to eight seconds.
