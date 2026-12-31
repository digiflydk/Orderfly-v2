# Website mobile performance follow-up

The migrated homepage constructed its final campaign order after DOMContentLoaded,
marked the eventual first hero image lazy/low priority, loaded carousel layout
asynchronously and rotated content automatically after three seconds. This delayed
useful paint and replaced the largest visible element during initial loading.

The captured HTML now starts with the same final Club then brunch order produced
by the existing scripts. Campaign prices, dates, copy, legal identity and links are
preserved. The first Club artwork is eager/high priority. Small scoped layout rules
reserve the horizontal carousel before its library loads. Autoplay is disabled;
manual previous/next, pagination and swipe remain. Mobile previous/next controls
are visible44px targets. A real browser regression exercises next via an ordinary
click and verifies stable first slide, next campaign and no horizontal overflow.

All104cookie settings forms are owned by the local consent adapter and never submit
to Webflow. Their stale exported data-turnstile-sitekey attributes caused Webflow's
forms module to access an absent turnstile global on the menu page. Removing only
those attributes fixes that error. The real contact adapter's own CAPTCHA guard,
backend validation and disabled activation remain intact. No blanket script-error
suppression or fake CAPTCHA object is introduced.

The existing route adapter negotiates gzip for website text responses only, with
correct Content-Length and Vary:Accept-Encoding. Unsupported/disabled gzip keeps
identity bytes; images are untouched. Host boundaries, consent gating, CSP, route
inventory, authentication and production activation switches remain unchanged.

## Verification boundary

The previous local worktree was lost to transient storage cleanup. This candidate
reconstructs the changes on current main rather than claiming a surviving agent or
commit. Tests are rerun against this candidate. Unit tests pin all payload entries
and verify encoding negotiation; browser tests intercept every provider and use
synthetic requests only. Existing consent tests must also pass.

The last supplied public PageSpeed mobile result remains62/LCP10.8s (28October2026).
A fresh unauthenticated PageSpeed API request on29October2026 returned429
RESOURCE_EXHAUSTED; it did not produce a measurement. Historical localhost
Lighthouse results are not public PageSpeed evidence. This candidate does not claim
90+. After exact-head build/review and coordinator-controlled serial deployment,
verify the release SHA, representative public pages, cookie/hero/menu behavior,
then obtain a new public mobile PageSpeed report. Continue optimization until90+
is documented. No deployment or live acceptance is implied by local passing tests.

## Second delivery pass after public mobile71

The official public report created29October2026 at02:09CET measured71, LCP6.4s,
FCP2.2s, TBT30ms and CLS0 on release8e4cde4a. This improved on62/LCP10.8s but
has not met the90 target. The report identifies render-blocking CSS/scripts,
281KiB of avoidable image delivery and the Club artwork as LCP.

The homepage now embeds the exact two pinned stylesheet bytes instead of making
render-blocking stylesheet roundtrips. Their font/image URLs are already absolute
`/_assets/` paths, so document-base resolution is unchanged. The existing source
CSS routes remain available and every deep HTML page is unchanged. Only the three
legacy body script tags defer, in their original order: the independent loader,
jQuery, then Webflow. Inline consumers use DOMContentLoaded or idle callbacks.
The consent bootstrap stays first and synchronous in the head, with optional
providers denied by default. No provider, CSP, authentication or contact activation
rule changes.

A regression holds all legacy runtime and stylesheet responses and checks that the
real hero paints while those responses remain pending. It also proves that the
native mobile `details` navigation opens and closes before runtime is released.
The same test then releases scripts, exercises both carousel directions, checks
list/listitem semantics after Swiper initialization, checks absence of console
errors and confirms no horizontal overflow. Mobile arrows have a separate60px
control row, with44px targets outside the signup CTA both before and after
initialization. Desktop arrow positioning is retained. The two inline arrow SVGs
now have valid24px intrinsic dimensions; their existing paths are unchanged.

Thirty content-addressed responsive derivatives come from the existing ten
photographs and one logo, using the repository's Sharp version. Original assets
remain byte-identical for deep pages, existing URLs and metadata. Homepage images
have intrinsic width/height, srcset and sizes. The mobile brunch candidate is9,916
bytes compared with189,751 bytes for the original JPEG; a1024px Club AVIF is57,351
bytes compared with151,420 bytes for the original artwork. These file sizes are
not a public performance score or a visual-quality guarantee. Desktop/mobile
screenshots are inspected before release. No text, prices, dates, legal identity,
links or image framing is changed.

`scripts/preview-performance-90.cjs` applies this delivery pass to its unpatched
base payload and records provenance/dimensions in the manifest. It fails if the
homepage already contains the pass. `website-home-delivery-baseline.json` pins all
376base routes; tests require every original route except `/` to retain exact
bytes and permit only the30declared derivatives. Total inventory is406routes,
including104HTMLpages. Rebuilding the original historical source archive alone
still requires the earlier documented migration/consent/performance patches too.

Public mobile90+ must be measured again after coordinator release. Isolated
first-paint timings, passing local tests and these byte reductions do not establish
that public goal.

## Critical bootstrap and matched hero discovery

Release35c80e48 had three predeclared public mobile measurements:94,80and92,
with median92. The80result is retained; this is not a claim that every load is90+.
Headline simulated Lighthouse LCP differs from the observed raw LCP breakdown,
so the slower simulated result alone does not establish a5second image-render
stall. This follow-up addresses concrete source/network findings instead.

The previous homepage delivery pass updated the real hero image to responsive
AVIF but left two media-specific preloads pointing to its original151,420byte
WebP. A request-level reproduction downloaded both the old WebP and selectedAVIF.
Those obsolete preloads are removed. The real image stays eager/high-priority;
no mismatched fallback preload is added. Mobile390px, PSI-like412px/DPR1.75and
desktop1348px tests require exactly one selected responsive hero request and no
original-WebP request during initial hero/controls verification. The old asset
remains available for the existing later Club popup and deep-page compatibility.

The homepage's first synchronous consent bootstrap now embeds the complete
byte-identical pinned adapter. Its external route remains unchanged for all103
other HTMLpages. Ownership tests require exactly one owner per page, pin the
complete inlinebytes/SHA256, reject duplicate/tampered/deferred/relocated owners,
and retain forbidden-vendor checks for every other script. This removes the
remaining parser-blocking adapter fetch without deferring consent. The adapter
contains neither a currentScript dependency nor a literal closing-script delimiter.
Actual intercepted homepage and newsletter browser flows verify default denial,
grant, withdrawal/reload and no duplicate provider initialization at390/1440px.

The Club listitem is now a labelleddiv rather than an incompatible section.
Its classes, heading association, layout and content stay the same. Browser axe
checks cover both allowed-role compatibility and required children after Swiper
initialization. NCF is unchanged: an isolated comparison found its two requests
and35,332rawJSbytes unnecessary for the observed homepage UI, but its removal is
not needed for these concrete corrections and was left outside this change.

Only the homepage entry changes. A golden digest pins all405non-home manifest
entries against35c80e48, with individual payload-size/hash verification. All406
routes remain present. `scripts/preview-critical-bootstrap.cjs` applies this pass
once after deliveryv2, verifies its input payload and original adapter, and fails
closed on unexpected owner/wrapper/preload counts. After a fresh exact-head build,
review and coordinator release, public mobile measurements must be repeated and
all results disclosed. Local paint timings are not a public score.

## Cold start (1.30.2)

App Hosting runs with `minInstances: 0`, so the server stops when there is no traffic and the first guest
after a pause waits for a new one. Next.js loaded every page of the platform at start, in the same thread
as the first request. `experimental.preloadEntriesOnStart: false` in `next.config.js` loads a page on its first
visit instead. Measured on a local production build, server ready to first homepage response: 3.2-3.9 s before,
about 0.4 s after. The container's own start time still applies.
