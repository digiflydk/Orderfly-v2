// Light design info pages (src/lib/website-light-info.ts): every text and link of the pinned pages is kept on the
// test host, the newsletter sign-up mount and consent fallback stay byte for byte, production serves the same light pages.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),zlib=require('node:zlib');
const {loadTs}=require('../helpers/load-ts.cjs');
const {lightPage,currentHours}=loadTs('src/lib/website-light-design.ts');
const {seoSource,currentChefs,withoutBlackAngus}=loadTs('src/lib/website-light-seo.ts');
const manifest=require('../../preview/esmeralda/manifest.json'),discovery=require('../../preview/esmeralda/production-discovery.json');
const server=loadTs('src/lib/web-design-preview-server.ts',{'../../preview/esmeralda/manifest.json':{default:manifest},'../../preview/esmeralda/production-discovery.json':{default:discovery}});
const payload=JSON.parse(zlib.gunzipSync(Buffer.concat([0,1,2].map(i=>fs.readFileSync(`preview/esmeralda/payload.json.gz.part-00${i}`)))));
// The pinned page with today's opening hours (currentHours is the light design's only text change).
const pinned=p=>currentHours(Buffer.from(payload[p].data,'base64').toString());
const req=(p,host)=>new Request('https://backend.internal'+p,{headers:{host,'x-forwarded-proto':'https'}});
const live=async p=>{process.env.ESMERALDA_PUBLIC_ENABLED='true';try{return await server.webDesignPreviewResponse(req(p,'www.esmeraldapizza.dk'));}finally{delete process.env.ESMERALDA_PUBLIC_ENABLED;}};
const between=(html,from,to)=>{const a=html.indexOf(from);assert.ok(a>=0,from);return html.slice(a,html.indexOf(to,a));};
const richText=html=>between(html,html.match(/<div class="[^"]*\bw-richtext">/)[0],'</div>');
// The visible content of each pinned page: what the old design showed between its header and footer.
const REGIONS={
 '/om-esmeralda-pizza':h=>between(h,'<main class="about-esmeralda-page">','</main>'),
 '/kontakt':h=>between(h,'<section class="contact-sunset-section">','<section class="section_policy contact-old-hidden">')+between(h,'<section class="contact-integrated-section">','<section class="section_footer">'),
 '/faq':richText,
 '/nyhedsbrev':h=>richText(h)+between(h,'<div class="w-embed"><div id="omnisend-embedded','</p></div>'),
 '/handelsbetingelser':richText,'/privatlivspolitik':richText,'/pages/spin-og-vind-med-esmeralda':richText,
};
const text=html=>html.replace(/<!--.*?-->/gs,'').replace(/<[^>]+>/g,' ').replace(/\u200d/g,'').replace(/\s+/g,' ').trim();
const links=html=>[...html.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)].map(m=>m[1]);
const main=html=>{const at=html.indexOf('<main id="lh-main"');return html.slice(at,html.indexOf('</main>',at));};

for(const [path,region] of Object.entries(REGIONS))test(`${path}: light page keeps all text and links on both hosts`,async()=>{
 const r=await server.webDesignPreviewResponse(req(path,'web.orderfly.dk'));assert.equal(r.status,200);
 const html=await r.text(),old=region(withoutBlackAngus(currentChefs(pinned(path)))),now=main(html);
 assert.ok(html.includes('class="lh-root"')&&html.includes('/_light/site.css'),'light frame');
 assert.equal(text(now),text(old),'same text in the same order');
 assert.deepEqual(links(now),links(old),'same links in the same order');
 assert.doesNotMatch(now,/class="(?!lh-|w-embed")[^"]*"/,'no Webflow classes left in the new main');
 for(const kept of ['flowappz-cookie-consent-container="true"','flowappz-cookie-command="manage-settings"'])assert.ok(html.includes(kept),kept);
 // Only the structured data may differ from the pinned head (tests/unit/website-light-seo.cjs checks its facts).
 const headOf=h=>h.slice(0,h.indexOf('<body')),noLd=h=>h.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g,'');
 const head=headOf(seoSource(path,pinned(path)));
 assert.equal(noLd(head),noLd(headOf(pinned(path))),'pinned head kept outside the structured data');
 assert.ok(html.startsWith(head.slice(0,head.indexOf('</head>'))),'pinned head kept');
 const prod=await live(path);assert.equal(prod.status,200);
 assert.equal(await prod.text(),html,'production serves the same light page');
});

test('the newsletter mount and consent fallback, the FAQ questions as headings and the contact anchor are kept',()=>{
 const news=lightPage('/nyhedsbrev',pinned('/nyhedsbrev'));
 assert.ok(news.includes('<div class="w-embed"><div id="omnisend-embedded-v2-69676d920d7f53dc4d707a29"></div><p data-newsletter-consent-fallback=""><span data-newsletter-consent-message="">Tilmeldingsformularen er ikke indlæst uden marketingcookies.</span> <button type="button" flowappz-cookie-command="manage-settings">Åbn cookieindstillinger</button></p></div>'));
 const faq=lightPage('/faq',pinned('/faq'));
 assert.equal((faq.match(/<details class="lh-faq__item"><summary><h2>/g)||[]).length,(pinned('/faq').match(/class="booking-faq-question"/g)||[]).length);
 assert.ok(faq.includes('<h1>FAQ</h1>'));
 const contact=lightPage('/kontakt',pinned('/kontakt'));
 assert.ok(contact.includes('id="kontaktformular"')&&contact.includes('href="#kontaktformular"')&&contact.includes('src="https://www.google.com/maps/embed?'));
 assert.doesNotMatch(contact,/<form\b(?![^>]*flowappz)|contact-old-hidden/,'no contact form and not the hidden old section');
});

test('a changed pinned page fails closed instead of serving half a page',()=>{
 assert.throws(()=>lightPage('/faq',pinned('/faq').replaceAll('class="booking-faq-question"','class="q"').replaceAll('<h2','<h3')),/source changed/);
 assert.throws(()=>lightPage('/kontakt',pinned('/kontakt').replace('class="contact-sunset-card"','class="new-card"')),/source changed: class new-card/);
 assert.throws(()=>lightPage('/om-esmeralda-pizza',pinned('/om-esmeralda-pizza').replace('<main class="about-esmeralda-page">','<main>')),/source changed/);
 assert.throws(()=>lightPage('/nyhedsbrev',pinned('/nyhedsbrev').replace('<div class="w-embed"><div id="omnisend','<div><div id="omnisend')),/source changed/);
 assert.throws(()=>lightPage('/handelsbetingelser',pinned('/handelsbetingelser').replace('w-richtext','x')),/source changed/);
});
