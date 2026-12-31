// Light /bordbooking (src/lib/website-light-booking.ts): the inserted booking flow moves into the light page
// unchanged; production serves the same light page as the test host.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),zlib=require('node:zlib');
const {loadTs}=require('../helpers/load-ts.cjs');
const {insertWebsiteBooking}=loadTs('src/lib/website-booking-page.ts'),{lightPage,isLightRoute,currentHours}=loadTs('src/lib/website-light-design.ts'),{lightBooking}=loadTs('src/lib/website-light-booking.ts');
const server=loadTs('src/lib/web-design-preview-server.ts');
const payload=JSON.parse(zlib.gunzipSync(Buffer.concat([0,1,2].map(i=>fs.readFileSync(`preview/esmeralda/payload.json.gz.part-00${i}`)))));
const inserted=insertWebsiteBooking(Buffer.from(payload['/bordbooking'].data,'base64').toString());
const req=(p,host)=>new Request('https://backend.internal'+p,{headers:{host,'x-forwarded-proto':'https'}});
const STEPS=['/bordbooking','/bordbooking/informationer','/bordbooking/bekr%C3%A6ftelse'];
const mount=html=>{const start=html.indexOf('<main id="esmeralda-direct-booking" '),body=html.slice(start+'<main'.length,html.indexOf('</main>',start));
 // Weekend brunch is on hold: its box is the only part left out.
 const box=body.indexOf('<section class="eb-aside-section"><h2 class="heading-style-h4">Weekendbrunch</h2>');assert.ok(box>0);
 return body.slice(0,box)+body.slice(body.indexOf('</section>',box)+'</section>'.length);};

test('all three step URLs serve the light page with the booking flow moved unchanged',async()=>{
 assert.ok(isLightRoute('/bordbooking')&&!isLightRoute('/book-bord'));
 const expected=lightPage('/bordbooking',inserted),body=expected.slice(expected.indexOf('<body'));
 assert.ok(body.startsWith('<body class="lh">'));
 assert.ok(expected.includes('<main id="lh-main" class="lh-book">\n<div'+currentHours(mount(inserted))+'</div>\n</main>'),'mount, fields and status regions keep their exact bytes (only the opening hours are current)');
 assert.doesNotMatch(expected.slice(expected.indexOf('<main'),expected.indexOf('</main>')),/brunch/i);
 assert.throws(()=>lightBooking.main('/bordbooking',inserted.replace('>Weekendbrunch</h2>','>Andet</h2>')),/booking brunch box/);
 assert.equal(body.split('<main').length,2,'one main landmark');
 assert.equal(expected.split('<script src="/_booking/flow.js" defer></script>').length,2,'flow script kept once');
 assert.ok(expected.endsWith(inserted.slice(inserted.indexOf('<script',inserted.indexOf('flowappz-cookie-consent-container')+1))),'closing scripts kept byte for byte');
 assert.ok(expected.startsWith(inserted.slice(0,inserted.indexOf('</head>'))),'pinned head kept (title, canonical, booking styles)');
 assert.ok(expected.includes('flowappz-cookie-consent-container="true"')&&!body.includes('class="section_footer')&&!body.includes('es-header-v2'));
 for(const path of STEPS){
  const r=await server.webDesignPreviewResponse(req(path,'web.orderfly.dk'));
  assert.equal(r.status,200,path);assert.equal(r.headers.get('cache-control'),'no-store');
  if(path!=='/bordbooking')assert.match(r.headers.get('x-robots-tag'),/noindex/);
  assert.equal(await r.text(),expected,path);
 }
 const redirect=await server.webDesignPreviewResponse(req('/book-bord?x=1','web.orderfly.dk'));
 assert.equal(redirect.status,308);assert.equal(redirect.headers.get('location'),'/bordbooking?x=1');
});

test('production serves the same light booking page as the test host',async()=>{
 process.env.ESMERALDA_PUBLIC_ENABLED='true';
 try{for(const path of STEPS)assert.equal(await (await server.webDesignPreviewResponse(req(path,'www.esmeraldapizza.dk'))).text(),lightPage('/bordbooking',inserted),path);}
 finally{delete process.env.ESMERALDA_PUBLIC_ENABLED;}
});

test('a changed source page fails closed',()=>{
 assert.throws(()=>lightBooking.main('/bordbooking','<html><body><main id="x"></main></body></html>'),/booking flow/);
 assert.throws(()=>lightBooking.main('/bordbooking',inserted.replace('<script src="/_booking/flow.js" defer></script>','')),/booking flow/,'flow must be inserted first');
 assert.throws(()=>lightBooking.main('/bordbooking',inserted.replace('</main>','</main><main></main>')),/booking flow/);
 assert.throws(()=>lightPage('/bordbooking',inserted.replace(/flowappz-cookie-consent-container="true"/g,'x')),/page structure/);
});
