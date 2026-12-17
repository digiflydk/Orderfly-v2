// Light info pages in a browser (src/lib/website-light-info.ts): FAQ accordion, newsletter consent fallback,
// contact anchor and no horizontal scroll on desktop and mobile.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {loadTs}=require('../helpers/load-ts.cjs');
const manifest=require('../../preview/esmeralda/manifest.json'),discovery=require('../../preview/esmeralda/production-discovery.json');
const server=loadTs('src/lib/web-design-preview-server.ts',{'../../preview/esmeralda/manifest.json':{default:manifest},'../../preview/esmeralda/production-discovery.json':{default:discovery}});
const PAGES=['/om-esmeralda-pizza','/kontakt','/faq','/nyhedsbrev','/handelsbetingelser','/privatlivspolitik','/pages/spin-og-vind-med-esmeralda'];

async function open(viewport){
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH||undefined,headless:true});
 const context=await browser.newContext({viewport});
 await context.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.hostname!=='web.orderfly.dk')return route.abort();
  const r=await server.webDesignPreviewResponse(new Request('https://backend.internal'+u.pathname+u.search,{headers:{host:'web.orderfly.dk'}}));
  const headers={};r.headers.forEach((v,k)=>{if(k!=='content-encoding')headers[k]=v;});
  return route.fulfill({status:r.status,headers,body:Buffer.from(await r.arrayBuffer())});
 });
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 return {browser,page,errors};
}

for(const viewport of [{width:1440,height:900},{width:390,height:844}])test(`info pages at ${viewport.width}px: accordion, newsletter fallback, contact anchor, no horizontal scroll`,async()=>{
 const {browser,page,errors}=await open(viewport);
 try{
  for(const path of PAGES){
   await page.goto('https://web.orderfly.dk'+path);
   assert.equal(await page.locator('#lh-main').count(),1,path);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),`${path} has no horizontal scroll`);
  }
  await page.goto('https://web.orderfly.dk/faq');
  await page.locator('[flowappz-cookie-command="reject-all"]').filter({visible:true}).first().click();
  const question=page.getByRole('heading',{level:2,name:'Har I glutenfri pizza?'});
  const answer=page.getByText('Vi tilbyder glutenfri pizzabund som alternativ.');
  assert.equal(await answer.isVisible(),false,'answers start closed');
  await question.evaluate(e=>e.scrollIntoView({block:'center'}));// clear of the sticky header and the mobile bar
  await question.click();assert.equal(await answer.isVisible(),true,'a click opens the answer');
  await question.click();assert.equal(await answer.isVisible(),false,'a second click closes it');

  await page.goto('https://web.orderfly.dk/nyhedsbrev');
  assert.equal(await page.locator('#omnisend-embedded-v2-69676d920d7f53dc4d707a29').count(),1);
  assert.equal(await page.locator('[data-newsletter-consent-fallback]').isVisible(),true,'without marketing consent the fallback explains why');
  await page.locator('[data-newsletter-consent-fallback] button').click();
  assert.equal(await page.locator('[flowappz-cookie-settings-wrapper]').isVisible(),true,'the button opens the cookie settings');

  await page.goto('https://web.orderfly.dk/kontakt');
  await page.getByRole('link',{name:'Skriv til os'}).click();
  assert.equal(new URL(page.url()).hash,'#kontaktformular');
  assert.equal(await page.getByRole('link',{name:'Skriv til info@esmeraldapizza.dk'}).getAttribute('href'),'mailto:info@esmeraldapizza.dk');
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
