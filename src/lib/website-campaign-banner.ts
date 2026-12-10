// Campaign "3 retter · 149 kr." inserted as the first slide of the homepage hero at response time.
// Images are served from preview/esmeralda/campaign (see web-design-preview-server.ts).
export const CAMPAIGN_IMAGES: Record<string, string> = {
  '/_campaign/3-retter-149-640.webp': '3-retter-149-640.webp',
  '/_campaign/3-retter-149-1200.webp': '3-retter-149-1200.webp',
};
const courses: [string, string][] = [
  ['Forret', 'Bruschetta eller tomatsuppe'],
  ['Hovedret', 'Valgfri stenovnspizza eller pasta'],
  ['Dessert', 'Hjemmelavet tiramisu'],
];
export function insertCampaignBanner(html: string) {
  if (html.includes('id="es-campaign"')) return html;
  const marker = '<div role="list" class="swiper-wrapper w-dyn-items">', at = html.indexOf(marker);
  if (at < 0 || at > html.indexOf('id="pizza-club"')) throw new Error('Homepage hero slides not found');
  const slide = `<div role="listitem" id="es-campaign" aria-labelledby="es-campaign-heading" class="es-club-hero es-campaign swiper-slide"><div class="es-campaign-inner"><div class="es-campaign-copy"><p class="es-campaign-when">Fredag–søndag fra kl. 15</p><h2 id="es-campaign-heading">3 retter <span aria-hidden="true">·</span> <em>149 kr.</em></h2><ul class="es-campaign-courses">${courses.map(([k, v]) => `<li><strong>${k}</strong> ${v}</li>`).join('')}</ul><p class="es-campaign-price">149 kr. pr. person · Spar op til 33 %<br>Kun i restauranten · Alt er halal</p><a class="es-campaign-cta" href="/bordbooking" data-campaign="3-retter-149">Book bord</a></div><img class="es-campaign-art" src="/_campaign/3-retter-149-1200.webp" srcset="/_campaign/3-retter-149-640.webp 640w, /_campaign/3-retter-149-1200.webp 1200w" sizes="(max-width: 991px) 100vw, 55vw" width="1200" height="360" loading="eager" decoding="async" alt="Tomatsuppe og bruschetta, pepperonipizza og pasta, og hjemmelavet tiramisu"></div><style>
#es-campaign{background:#000;font-family:Brandon Text Office Regular,Arial,sans-serif}#es-campaign *{box-sizing:border-box}.es-campaign-inner{display:flex;align-items:center;gap:40px;max-width:1360px;min-height:inherit;margin:0 auto;padding:40px 84px}.es-campaign-copy{flex:0 0 42%}.es-campaign-art{flex:1;min-width:0;width:100%;height:auto}.es-campaign-when{color:#FFBD00;font-size:20px;margin:0 0 12px}#es-campaign-heading{font-family:Bourton Base,Impact,sans-serif;font-weight:400;font-size:clamp(40px,4.4vw,64px);letter-spacing:.06em;line-height:1.05;text-transform:uppercase;color:#fff;margin:0 0 24px}#es-campaign-heading em{font-style:normal;color:#FFBD00;display:block}#es-campaign-heading span{display:none}.es-campaign-courses{list-style:none;padding:0;margin:0 0 20px;font-size:18px;line-height:1.5;color:#fff}.es-campaign-courses strong{font-family:Bourton Base,Impact,sans-serif;font-weight:400;color:#FFBD00;letter-spacing:.12em;text-transform:uppercase;margin-right:6px}.es-campaign-price{color:#ddd;font-size:17px;line-height:1.5;margin:0 0 24px}.es-campaign-cta{display:inline-flex;align-items:center;min-height:54px;padding:0 40px;border-radius:999px;background:#FFBD00;color:#000;font-family:Bourton Base,Impact,sans-serif;letter-spacing:.12em;text-transform:uppercase;font-size:20px;text-decoration:none}.es-campaign-cta:hover{background:#fff;color:#000}.es-campaign-cta:focus-visible{outline:2px solid #fff;outline-offset:4px}@media(max-width:991px){.es-campaign-inner{flex-direction:column-reverse;justify-content:center;gap:16px;padding:24px 20px;text-align:center}.es-campaign-copy{flex:none}}@media(max-width:767px){.es-campaign-when{font-size:16px;margin-bottom:6px}#es-campaign-heading{font-size:clamp(30px,9vw,40px);margin-bottom:12px}.es-campaign-courses{font-size:15px;margin-bottom:10px}.es-campaign-price{font-size:14px;margin-bottom:14px}.es-campaign-cta{min-height:48px;font-size:17px}}
</style></div>`;
  return html.slice(0, at + marker.length) + slide + html.slice(at + marker.length);
}
