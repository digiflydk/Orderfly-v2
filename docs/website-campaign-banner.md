# Homepage campaign banner (www.esmeraldapizza.dk)

The homepage shows the campaign "3 retter · 149 kr." right after the hero (before the Pizza Club section).

- `src/lib/website-campaign-banner.ts` inserts the section at response time, like the customer reviews (`website-reviews-section.ts`); the pinned payload is unchanged. The served homepage hash in `tests/helpers/website-served-sha.cjs` includes the insertion.
- Content: Fredag–søndag fra kl. 15, forret (bruschetta eller tomatsuppe), hovedret (valgfri stenovnspizza eller pasta), dessert (hjemmelavet tiramisu), 149 kr. pr. person, spar op til 33 %, kun i restauranten, alt er halal. The CTA "Book bord" links to `/bordbooking` on the same site.
- Design follows the Esmeralda design manual: black `#000000`, yellow `#FFBD00`, Bourton for headings and Brandon for body text (fonts already in the payload).
- Images: `preview/esmeralda/campaign/3-retter-149-{640,1200}.webp`, cropped from the approved newsletter banner (Dropbox `Esmeralda/Kampagner/2026-12-11-3-retter-149-kr/nyhedsbrev-banner-1200x600.jpg`), served same-origin at `/_campaign/…` (CSP `img-src 'self'`).
- Test: `tests/unit/website-campaign-banner.cjs` (placement after the hero, CTA, idempotent insertion, image sizes).
- Removing the campaign: delete the module, its call in `web-design-preview-server.ts` and the served-hash helper, the images, the test and this file in one change.
