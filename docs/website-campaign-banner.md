# Homepage campaign slide (www.esmeraldapizza.dk)

The campaign "3 retter · 149 kr." is the first slide of the homepage hero carousel (before the Pizza Club slide). Release 1.3.0 showed it as a separate section under the hero; 1.3.1 moved it into the hero on the owner's request.

- `src/lib/website-campaign-banner.ts` inserts the slide at response time, like the customer reviews (`website-reviews-section.ts`); the pinned payload is unchanged. The served homepage hash in `tests/helpers/website-served-sha.cjs` includes the insertion.
- Content: Fredag–søndag fra kl. 15, forret (bruschetta eller tomatsuppe), hovedret (valgfri stenovnspizza eller pasta), dessert (hjemmelavet tiramisu), 149 kr. pr. person, spar op til 33 %, kun i restauranten, alt er halal. The CTA "Book bord" links to `/bordbooking` on the same site.
- Design follows the Esmeralda design manual: black `#000000`, yellow `#FFBD00`, Bourton for headings and Brandon for body text (fonts already in the payload).
- Images: `preview/esmeralda/campaign/3-retter-149-{640,1200}.webp`, cropped from the approved newsletter banner (Dropbox `Esmeralda/Kampagner/2026-12-11-3-retter-149-kr/nyhedsbrev-banner-1200x600.jpg`), served same-origin at `/_campaign/…` (CSP `img-src 'self'`).
- Test: `tests/unit/website-campaign-banner.cjs` (first hero slide, CTA, idempotent insertion, image sizes).
- Removing the campaign: delete the module, its call in `web-design-preview-server.ts` and the served-hash helper, the images, the test and this file in one change.
