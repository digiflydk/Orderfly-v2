// Campaign slides inserted first in the homepage hero at response time: "Frokost fra 70 kr." then "3 retter · 149 kr.".
// Images are served from preview/esmeralda/campaign (see web-design-preview-server.ts).
export const CAMPAIGN_IMAGES: Record<string, string> = Object.fromEntries(
  ['frokost-70', '3-retter-149'].flatMap((name) => [640, 1200].map((w) => [`/_campaign/${name}-${w}.webp`, `${name}-${w}.webp`])),
);
type Slide = { id: string; when: string; heading: [string, string]; items: [string, string][]; note: string; cta: [string, string]; art: string; alt: string };
const slides: Slide[] = [
  {
    id: 'frokost-70', when: 'Hver dag kun til kl. 15', heading: ['Frokost', 'fra 70 kr.'],
    items: [['70 kr.', 'Pizza nr. 1–5 + dåsesodavand'], ['90 kr.', 'Burgermenu med pommes og sodavand'], ['90 kr.', 'Pasta + dåsesodavand']],
    note: 'I restauranten, take away og bestilling til afhentning · Alt er halal',
    cta: ['https://esmeralda.dully.io/?utm_source=website&utm_medium=hero&utm_campaign=frokost-2026-12', 'Bestil frokost'],
    art: 'frokost-70', alt: 'Pepperonipizza med Pepsi, cheeseburger med pommes og pasta bolognese med Faxe Kondi',
  },
  {
    id: '3-retter-149', when: 'Fredag–søndag fra kl. 15', heading: ['3 retter', '149 kr.'],
    items: [['Forret', 'Bruschetta eller tomatsuppe'], ['Hovedret', 'Valgfri stenovnspizza eller pasta'], ['Dessert', 'Hjemmelavet tiramisu']],
    note: '149 kr. pr. person · Spar op til 33 %<br>Kun i restauranten · Alt er halal',
    cta: ['/bordbooking', 'Book bord'],
    art: '3-retter-149', alt: 'Tomatsuppe og bruschetta, pepperonipizza og pasta, og hjemmelavet tiramisu',
  },
];
const slide = (s: Slide, i: number) => `<div role="listitem" id="es-campaign-${s.id}" aria-labelledby="es-campaign-${s.id}-heading" class="es-club-hero es-campaign swiper-slide"><div class="es-campaign-inner"><div class="es-campaign-copy"><p class="es-campaign-when">${s.when}</p><h2 id="es-campaign-${s.id}-heading">${s.heading[0]} <span aria-hidden="true">·</span> <em>${s.heading[1]}</em></h2><ul class="es-campaign-courses">${s.items.map(([k, v]) => `<li><strong>${k}</strong> ${v}</li>`).join('')}</ul><p class="es-campaign-price">${s.note}</p><a class="es-campaign-cta" href="${s.cta[0]}" data-campaign="${s.id}">${s.cta[1]}</a></div><img class="es-campaign-art" src="/_campaign/${s.art}-1200.webp" srcset="/_campaign/${s.art}-640.webp 640w, /_campaign/${s.art}-1200.webp 1200w" sizes="(max-width: 991px) 100vw, 55vw" width="1200" height="360" loading="${i ? 'lazy' : 'eager'}" decoding="async" alt="${s.alt}"></div></div>`;
export function insertCampaignBanner(html: string) {
  if (html.includes('class="es-club-hero es-campaign ')) return html;
  const marker = '<div role="list" class="swiper-wrapper w-dyn-items">', at = html.indexOf(marker);
  if (at < 0 || at > html.indexOf('id="pizza-club"')) throw new Error('Homepage hero slides not found');
  const css = `<style>
#es-campaign-style,.es-campaign{background:#000;font-family:Brandon Text Office Regular,Arial,sans-serif}.es-campaign *{box-sizing:border-box}.es-campaign-inner{display:flex;align-items:center;gap:40px;max-width:1360px;min-height:inherit;margin:0 auto;padding:40px 84px}.es-campaign-copy{flex:0 0 42%}.es-campaign-art{flex:1;min-width:0;width:100%;height:auto}.es-campaign-when{color:#FFBD00;font-size:20px;margin:0 0 12px}#es-campaign-X{font-family:Bourton Base,Impact,sans-serif;font-weight:400;font-size:clamp(40px,4.4vw,64px);letter-spacing:.06em;line-height:1.05;text-transform:uppercase;color:#fff;margin:0 0 24px}#es-campaign-X em{font-style:normal;color:#FFBD00;display:block}#es-campaign-X span{display:none}.es-campaign-courses{list-style:none;padding:0;margin:0 0 20px;font-size:18px;line-height:1.5;color:#fff}.es-campaign-courses strong{font-family:Bourton Base,Impact,sans-serif;font-weight:400;color:#FFBD00;letter-spacing:.12em;text-transform:uppercase;margin-right:6px}.es-campaign-price{color:#ddd;font-size:17px;line-height:1.5;margin:0 0 24px}.es-campaign-cta{display:inline-flex;align-items:center;min-height:54px;padding:0 40px;border-radius:999px;background:#FFBD00;color:#000;font-family:Bourton Base,Impact,sans-serif;letter-spacing:.12em;text-transform:uppercase;font-size:20px;text-decoration:none}.es-campaign-cta:hover{background:#fff;color:#000}.es-campaign-cta:focus-visible{outline:2px solid #fff;outline-offset:4px}@media(max-width:991px){.es-campaign-inner{flex-direction:column-reverse;justify-content:center;gap:16px;padding:24px 20px;text-align:center}.es-campaign-copy{flex:none}}@media(max-width:767px){.es-campaign-when{font-size:16px;margin-bottom:6px}#es-campaign-X{font-size:clamp(30px,9vw,40px);margin-bottom:12px}.es-campaign-courses{font-size:15px;margin-bottom:10px}.es-campaign-price{font-size:14px;margin-bottom:14px}.es-campaign-cta{min-height:48px;font-size:17px}}
</style>`;
  return html.slice(0, at + marker.length) + slides.map(slide).join('') + css + html.slice(at + marker.length);
}
