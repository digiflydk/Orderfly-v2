// Light design in a browser: reviews on the homepage and /anmeldelser, "Vis flere", mobile bar and menu, empty and failed feed.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {loadTs}=require('../helpers/load-ts.cjs');
const manifest=require('../../preview/esmeralda/manifest.json'),discovery=require('../../preview/esmeralda/production-discovery.json');
const server=loadTs('src/lib/web-design-preview-server.ts',{'../../preview/esmeralda/manifest.json':{default:manifest},'../../preview/esmeralda/production-discovery.json':{default:discovery}});
const reviews=Array.from({length:13},(_,i)=>({id:String(i),displayName:'Gæst '+i,comment:i===0?'':'<img src=x onerror=alert(1)> god mad '+i,rating:5,receivedAt:`2026-10-${String(i+10).padStart(2,'0')}T12:00:00Z`,source:i===1?'google':'esmeralda',reviewUrl:i===1?'https://www.google.com/maps/reviews/x':i===2?'https://evil.example/':null,dateApproximate:false}));
reviews.push({id:'bad',displayName:'Ugyldig',comment:{text:'x'},rating:5,receivedAt:'2026-10-29T12:00:00Z',source:'esmeralda'});
reviews.push({id:'x',displayName:'Fire stjerner',comment:'skjult',rating:4,receivedAt:'2026-10-30T12:00:00Z',source:'esmeralda'});

async function open(viewport,feed){
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH||undefined,headless:true});
 const context=await browser.newContext({viewport});
 await context.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.hostname!=='web.orderfly.dk')return route.abort();
  if(u.pathname==='/_reviews/customer-reviews.json')return feed()===null?route.fulfill({status:503,body:''}):route.fulfill({contentType:'application/json',body:JSON.stringify({reviews:feed()})});
  const r=await server.webDesignPreviewResponse(new Request('https://backend.internal'+u.pathname+u.search,{headers:{host:'web.orderfly.dk'}}));
  const headers={};r.headers.forEach((v,k)=>{if(k!=='content-encoding')headers[k]=v;});
  return route.fulfill({status:r.status,headers,body:Buffer.from(await r.arrayBuffer())});
 });
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 return {browser,page,errors};
}

test('desktop: three reviews on the homepage, all on /anmeldelser ten at a time, text only',async()=>{
 const {browser,page,errors}=await open({width:1280,height:900},()=>reviews);
 try{
  await page.goto('https://web.orderfly.dk/');
  const cards=page.locator('[data-lh-review-section] .lh-review');await cards.first().waitFor();
  assert.equal(await cards.count(),3);
  assert.equal(await page.locator('[data-lh-review-section] .lh-quote').count(),3,'reviews with a comment come first');
  assert.equal(await page.locator('.lh-root img[src="x"]').count(),0,'comment is text, never markup');
  assert.equal(await page.locator('.esmeralda-mobile-cta').count(),1,'the pinned script adds no second bar');
  assert.equal(await page.locator('.lh-bar').isVisible(),false);

  await page.goto('https://web.orderfly.dk/anmeldelser');
  const list=page.locator('[data-lh-reviews] .lh-review');await list.first().waitFor();
  assert.equal(await list.count(),10);
  assert.match(await list.first().innerText(),/Gæst 12/,'newest first');
  await page.getByRole('button',{name:'Vis flere anmeldelser'}).click();
  assert.equal(await list.count(),13,'only five-star reviews');
  assert.equal(await page.getByRole('button',{name:'Vis flere anmeldelser'}).isVisible(),false);
  assert.equal(await page.locator('[data-lh-reviews] a[href="https://www.google.com/maps/reviews/x"]').count(),1);
  assert.equal(await page.locator('[data-lh-reviews] a[href^="https://evil"]').count(),0);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});

test('mobile: sticky bottom bar and menu; empty and failed feeds hide or explain',async()=>{
 let feed=[];
 const {browser,page,errors}=await open({width:390,height:844},()=>feed);
 try{
  await page.goto('https://web.orderfly.dk/');
  const bar=page.locator('.lh-bar');assert.equal(await bar.isVisible(),true);
  const box=await bar.boundingBox();assert.ok(Math.abs(box.y+box.height-844)<1,'bar sits at the bottom');
  assert.equal(await bar.getByRole('link',{name:'Book bord'}).getAttribute('href'),'/bordbooking');
  assert.equal(await bar.getByRole('link',{name:'Bestil her'}).getAttribute('href'),'https://esmeralda.dully.io/');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.mouse.wheel(0,3000);await page.waitForTimeout(200);
  assert.ok((await page.locator('.lh-header').boundingBox()).y<=1,'header stays at the top');
  const menu=page.getByRole('button',{name:/menu/i});await menu.click();
  assert.equal(await menu.getAttribute('aria-expanded'),'true');assert.equal(await page.locator('#lh-menu').isVisible(),true);
  assert.equal(await page.locator('[data-lh-review-section]').isVisible(),false,'no reviews, no section');

  await page.goto('https://web.orderfly.dk/anmeldelser');
  await page.getByText('Der er endnu ingen anmeldelser.').waitFor();
  feed=null;await page.reload();
  await page.getByText('Anmeldelserne kunne ikke hentes lige nu. Prøv igen senere.').waitFor();
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
