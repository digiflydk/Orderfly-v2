const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTs}=require('../helpers/load-ts.cjs');
const policy=loadTs('src/lib/esmeralda-public-host.ts');
const preview=loadTs('src/lib/web-design-preview.ts');
function directives(path){return Object.fromEntries(policy.esmeraldaPublicHeaders(path)['Content-Security-Policy'].split(';').map(x=>x.trim().split(/\s+/)).filter(x=>x[0]).map(([k,...v])=>[k,v]));}
test('website loader/config/beacon destinations are narrowly evidenced',()=>{
 const d=directives('/');
 assert.deepEqual(d['script-src'],["'self'","'unsafe-inline'","'unsafe-eval'",'https://omnisnippet1.com/inshop/launcher-v2.js','https://omnisnippet1.com/forms/main.js','https://omnisnippet1.com/monitoring/monitoring.js','https://connect.facebook.net','https://www.facebook.com','https://www.googletagmanager.com','https://www.googleadservices.com','https://googleads.g.doubleclick.net']);
 assert.deepEqual(d['connect-src'],["'self'",'https://www.facebook.com','https://graph.facebook.com','https://connect.facebook.net','https://www.googletagmanager.com','https://www.google.com','https://www.google-analytics.com','https://region1.google-analytics.com','https://region1.analytics.google.com','https://www.analytics.google.com','https://stats.g.doubleclick.net','https://www.googleadservices.com','https://googleads.g.doubleclick.net','https://ad.doubleclick.net','https://pagead2.googlesyndication.com','https://google.com','https://www.google.dk','https://wt.omnisendlink.com/REST/inShop/v1/getSettings','https://wt.omnisendlink.com/REST/webTracking/v1/event','https://forms.soundestlink.com/REST/forms/v1/renderedForms','https://forms.soundestlink.com/REST/forms/v1/renderedForms/','https://forms.soundestlink.com/REST/forms/v2/subscribe']);
 for(const endpoint of ['https://www.facebook.com','https://static.xx.fbcdn.net','https://www.googletagmanager.com','https://www.google-analytics.com','https://region1.google-analytics.com','https://region1.analytics.google.com','https://www.analytics.google.com','https://stats.g.doubleclick.net'])assert.ok(d['img-src'].includes(endpoint));
 // GA4 destinations (#947) are whole exact hosts; the earlier /g/collect paths are gone.
 assert.ok(!policy.esmeraldaPublicHeaders('/')['Content-Security-Policy'].includes('/g/collect'));
 assert.deepEqual(d['form-action'],["'none'"]);
 // Meta's Event Setup Tool (PO decision 2026-11-10): its overlay iframe and stylesheet hosts, on every public page.
 for(const path of ['/','/menu','/kontakt'])assert.ok(directives(path)['frame-src'].includes('https://www.facebook.com'),path);
 assert.ok(d['style-src'].includes('https://static.xx.fbcdn.net'));
});
test('no wildcard, debug, unrelated Google/Meta host or unrelated Omni API permission',()=>{
 const csp=policy.esmeraldaPublicHeaders('/')['Content-Security-Policy'];
 for(const forbidden of ['*','tagmanager.google.com','tagassistant.google.com','instagram.com','conversionsapigateway.com','fbcdn.net/'])assert.ok(!csp.includes(forbidden),forbidden);
 // Google Ads through GTM (PO decision 2026-11-10) and GA4's stats.g.doubleclick.net (#947) by exact host only.
 assert.deepEqual([...new Set(csp.match(/https:\/\/[a-z0-9.-]*(?:doubleclick\.net|googleadservices\.com|googlesyndication\.com)/g))].sort(),['https://ad.doubleclick.net','https://bid.g.doubleclick.net','https://googleads.g.doubleclick.net','https://pagead2.googlesyndication.com','https://stats.g.doubleclick.net','https://td.doubleclick.net','https://www.googleadservices.com']);
 // GA4 collection hosts (#947) by exact host only.
 assert.deepEqual([...new Set(csp.match(/https:\/\/[a-z0-9.-]*(?:google-analytics\.com|analytics\.google\.com)/g))].sort(),['https://region1.analytics.google.com','https://region1.google-analytics.com','https://www.analytics.google.com','https://www.google-analytics.com']);
 assert.deepEqual(directives('/')['frame-src'].filter(x=>x.includes('doubleclick')),['https://bid.g.doubleclick.net','https://td.doubleclick.net']);
 // Meta is allowed by exact origin only; no other Facebook/Meta subdomain is opened.
 assert.deepEqual([...new Set(csp.match(/https:\/\/[a-z0-9.-]*(?:facebook\.(?:com|net)|fbcdn\.net)/g))].sort(),['https://connect.facebook.net','https://graph.facebook.com','https://static.xx.fbcdn.net','https://www.facebook.com']);
 assert.ok(!csp.includes('https://api.omnisend.com'));
 assert.ok(!csp.includes('https://pn.soundestlink.com'));
 // Omnisend web tracking (#947) only at its exact event path; the launcher is marketing-consent gated.
 assert.deepEqual(csp.match(/https:\/\/wt\.omnisendlink\.com\/\S*/g),['https://wt.omnisendlink.com/REST/inShop/v1/getSettings','https://wt.omnisendlink.com/REST/webTracking/v1/event']);
 assert.ok(directives('/')['font-src'].includes('https://fonts.soundestlink.com/fonts/static/'));
 assert.ok(directives('/')['style-src'].includes('https://fonts.soundestlink.com/fonts/css/'));
});
test('preview stays offline/noindex and production still requires release switch',()=>{
 assert.equal(preview.WEB_PREVIEW_HEADERS['X-Robots-Tag'],'noindex, nofollow, noarchive');
 assert.match(preview.WEB_PREVIEW_HEADERS['Content-Security-Policy'],/connect-src 'self'; form-action 'none'; frame-src 'none'/);
 assert.doesNotMatch(preview.WEB_PREVIEW_HEADERS['Content-Security-Policy'],/google|facebook|omni/);
 const old=process.env.ESMERALDA_PUBLIC_ENABLED;delete process.env.ESMERALDA_PUBLIC_ENABLED;assert.equal(policy.esmeraldaPublicEnabled(),false);if(old!==undefined)process.env.ESMERALDA_PUBLIC_ENABLED=old;
});
test('tracking addition preserves route-specific booking/contact and exact public host boundaries',()=>{
 const home=directives('/'),contact=directives('/kontakt'),booking=directives('/bordbooking');
 assert.ok(!home['connect-src'].some(x=>x.includes('supabase')));
 assert.ok(contact['connect-src'].includes('https://bdemvarwpfcxyczunchx.supabase.co/functions/v1/website-contact'));
 assert.ok(booking['connect-src'].includes('https://bdemvarwpfcxyczunchx.supabase.co/functions/v1/booking-api'));
 assert.ok(!booking['connect-src'].some(x=>x.includes('website-contact')));
 assert.ok(contact['script-src'].includes('https://challenges.cloudflare.com/turnstile/v0/api.js'));
 assert.ok(contact['frame-src'].includes('https://www.google.com/maps/embed'));
 for(const h of ['web.orderfly.dk','esmeralda.orderfly.dk','mpanel.esmeraldapizza.dk','www.esmeraldapizza.dk.evil'])assert.equal(policy.isEsmeraldaPublicHost(h),false);
});
