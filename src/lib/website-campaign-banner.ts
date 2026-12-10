// Campaign banner "3 retter · 149 kr." inserted on the homepage at response time,
// right after the hero. Images are served from preview/esmeralda/campaign (see web-design-preview-server.ts).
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
  const marker = '<div class="es-club-presentation">', at = html.indexOf(marker);
  if (at < 0) throw new Error('Homepage hero boundary not found');
  const section = `<section id="es-campaign" aria-labelledby="es-campaign-heading"><div class="es-campaign-inner"><p class="es-campaign-when">Fredag–søndag fra kl. 15</p><h2 id="es-campaign-heading">3 retter <span class="es-campaign-dot" aria-hidden="true">·</span> <em>149 kr.</em></h2><img src="/_campaign/3-retter-149-1200.webp" srcset="/_campaign/3-retter-149-640.webp 640w, /_campaign/3-retter-149-1200.webp 1200w" sizes="(max-width: 1200px) 100vw, 1200px" width="1200" height="360" loading="lazy" decoding="async" alt="Tomatsuppe og bruschetta, pepperonipizza og pasta, og hjemmelavet tiramisu"><ul class="es-campaign-courses">${courses.map(([k, v]) => `<li><strong>${k}</strong>${v}</li>`).join('')}</ul><p class="es-campaign-price">149 kr. pr. person · Spar op til 33 %</p><p class="es-campaign-note">Kun i restauranten · Alt er halal</p><a class="es-campaign-cta" href="/bordbooking" data-campaign="3-retter-149">Book bord</a><p class="es-campaign-tagline">Restaurantmad til hverdagspriser</p></div></section><style>
#es-campaign{background:#000;color:#fff;padding:72px 24px;text-align:center;font-family:Brandon Text Office Regular,Arial,sans-serif}#es-campaign *{box-sizing:border-box}.es-campaign-inner{max-width:1200px;margin:auto}.es-campaign-when{color:#FFBD00;font-size:clamp(18px,2.2vw,26px);margin:0 0 8px}#es-campaign-heading{font-family:Bourton Base,Impact,sans-serif;font-weight:400;font-size:clamp(40px,7vw,88px);letter-spacing:.08em;line-height:1.05;text-transform:uppercase;margin:0 0 32px;color:#fff}#es-campaign-heading em{font-style:normal;color:#FFBD00}#es-campaign img{display:block;width:100%;height:auto}.es-campaign-courses{list-style:none;display:grid;grid-template-columns:repeat(3,1fr);gap:24px;padding:0;margin:24px 0 40px}.es-campaign-courses li{font-size:clamp(17px,1.8vw,22px);line-height:1.35}.es-campaign-courses strong{display:block;font-family:Bourton Base,Impact,sans-serif;font-weight:400;color:#FFBD00;letter-spacing:.18em;text-transform:uppercase;font-size:clamp(20px,2.4vw,30px);margin-bottom:6px}.es-campaign-price{font-size:clamp(20px,2.4vw,28px);margin:0 0 6px}.es-campaign-note{color:#bbb;font-size:17px;margin:0 0 28px}.es-campaign-cta{display:inline-block;background:#FFBD00;color:#000;font-family:Bourton Base,Impact,sans-serif;letter-spacing:.12em;text-transform:uppercase;font-size:20px;text-decoration:none;border-radius:999px;padding:16px 44px;min-height:44px}.es-campaign-cta:hover{background:#fff}.es-campaign-cta:focus-visible{outline:2px solid #fff;outline-offset:4px}.es-campaign-tagline{color:#999;font-size:15px;margin:28px 0 0}@media(max-width:767px){#es-campaign{padding:48px 20px}#es-campaign-heading{font-size:clamp(34px,11vw,48px);margin-bottom:24px}#es-campaign-heading em{display:block}.es-campaign-dot{display:none}.es-campaign-courses{grid-template-columns:1fr;gap:18px;margin:20px 0 32px}}
</style>`;
  return html.slice(0, at) + section + html.slice(at);
}
