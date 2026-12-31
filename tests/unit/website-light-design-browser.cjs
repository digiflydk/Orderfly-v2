// Light design in a browser: the rotating reviews on the homepage, mobile bar and menu, empty and failed feed.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {loadTs}=require('../helpers/load-ts.cjs');
const manifest=require('../../preview/esmeralda/manifest.json'),discovery=require('../../preview/esmeralda/production-discovery.json');
const server=loadTs('src/lib/web-design-preview-server.ts',{'../../preview/esmeralda/manifest.json':{default:manifest},'../../preview/esmeralda/production-discovery.json':{default:discovery}});
const reviews=Array.from({length:13},(_,i)=>({id:String(i),displayName:'Gæst '+i,comment:i===0?'':'<img src=x onerror=alert(1)> god mad '+i,rating:5,receivedAt:`2026-10-${String(i+10).padStart(2,'0')}T12:00:00Z`,source:i>=11?'google':'esmeralda',reviewUrl:i===12?'https://www.google.com/maps/reviews/x':i===11?'https://evil.example/':null,dateApproximate:false}));
reviews.push({id:'bad',displayName:'Ugyldig',comment:{text:'x'},rating:5,receivedAt:'2026-10-29T12:00:00Z',source:'esmeralda'});
reviews.push({id:'x',displayName:'Fire stjerner',comment:'skjult',rating:4,receivedAt:'2026-10-30T12:00:00Z',source:'esmeralda'});

async function open(viewport,feed,options={}){
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH||undefined,headless:true});
 const context=await browser.newContext({viewport,...options});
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

test('desktop: ten reviews on the homepage rotate on their own and can be paused, text only',async()=>{
 const {browser,page,errors}=await open({width:1280,height:900},()=>reviews);
 try{
  await page.clock.install();
  await page.goto('https://web.orderfly.dk/');
  const cards=page.locator('[data-lh-review-section] .lh-review');await cards.first().waitFor();
  assert.equal(await cards.count(),10,'at most ten, only five stars');
  assert.match(await cards.first().innerText(),/Gæst 12/,'newest first');
  assert.equal(await page.locator('[data-lh-review-section] .lh-quote').count(),10,'reviews with a comment come first');
  assert.equal(await page.locator('.lh-root img[src="x"]').count(),0,'comment is text, never markup');
  assert.equal(await page.locator('[data-lh-reviews] a[href="https://www.google.com/maps/reviews/x"]').count(),1);
  assert.equal(await page.locator('[data-lh-reviews] a[href^="https://evil"]').count(),0);
  assert.equal(await page.locator('a[href="/anmeldelser"]').count(),0,'no reviews page in the menus');
  assert.equal(await page.locator('.esmeralda-mobile-cta').count(),1,'the pinned script adds no second bar');
  assert.equal(await page.locator('.lh-bar').isVisible(),false);

  const track=page.locator('[data-lh-reviews]'),left=()=>track.evaluate(n=>n.scrollLeft);
  assert.equal(await left(),0);
  await page.clock.runFor(5000);
  await page.waitForFunction(()=>document.querySelector('[data-lh-reviews]').scrollLeft>0);
  const pause=page.getByRole('button',{name:'Pause'});await pause.click();
  await page.getByRole('button',{name:'Afspil'}).waitFor();
  await page.waitForTimeout(800);const paused=await left();
  await page.mouse.move(0,0);await page.clock.runFor(15000);await page.waitForTimeout(800);
  assert.equal(await left(),paused,'paused stays still');
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});

test('reduced motion: the reviews do not move on their own; the reviews page is gone',async()=>{
 const {browser,page,errors}=await open({width:1280,height:900},()=>reviews,{reducedMotion:'reduce'});
 try{
  await page.clock.install();
  await page.goto('https://web.orderfly.dk/');
  await page.locator('[data-lh-review-section] .lh-review').first().waitFor();
  assert.equal(await page.locator('[data-lh-pause]').isVisible(),false);
  await page.clock.runFor(15000);await page.waitForTimeout(500);
  assert.equal(await page.locator('[data-lh-reviews]').evaluate(n=>n.scrollLeft),0);
  assert.equal((await page.goto('https://web.orderfly.dk/anmeldelser')).status(),404);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});

test('mobile: sticky bottom bar and menu; empty and failed feeds hide the reviews',async()=>{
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

  feed=null;await page.reload();await page.locator('.lh-header').waitFor();await page.waitForTimeout(300);
  assert.equal(await page.locator('[data-lh-review-section]').isVisible(),false,'failed feed, no section');
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});

test('mobile: the cookie box uses the preloaded light fonts, so nothing on the homepage shifts',async()=>{
 const {browser,page,errors}=await open({width:412,height:823},()=>[]);
 try{
  const fonts=[];page.on('request',r=>{if(r.resourceType()==='font')fonts.push(new URL(r.url()).pathname);});
  await page.addInitScript(()=>{window.shift=0;new PerformanceObserver(list=>{for(const e of list.getEntries())window.shift+=e.value;}).observe({type:'layout-shift',buffered:true});});
  await page.goto('https://web.orderfly.dk/',{waitUntil:'load'});
  await page.locator('[flowappz-cookie-popup]').waitFor();await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(500);
  assert.deepEqual([...new Set(fonts)].sort(),['/_light/figtree.woff2','/_light/oswald.woff2']);
  assert.ok(await page.evaluate(()=>window.shift)<0.05,'layout shift');
  assert.match(await page.locator('.lh-about p a').first().evaluate(n=>getComputedStyle(n).textDecorationLine),/underline/);
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
