// Light menu pages in a browser: the /menu category filter (keyboard, pointer, reset) and no horizontal scroll.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {loadTs}=require('../helpers/load-ts.cjs');
const manifest=require('../../preview/esmeralda/manifest.json'),discovery=require('../../preview/esmeralda/production-discovery.json');
const server=loadTs('src/lib/web-design-preview-server.ts',{'../../preview/esmeralda/manifest.json':{default:manifest},'../../preview/esmeralda/production-discovery.json':{default:discovery}});

for(const width of [390,1440])test(`light /menu filters by category with keyboard and pointer at ${width}px`,{timeout:60000},async()=>{
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH||undefined,headless:true});
 try{
  const context=await browser.newContext({viewport:{width,height:900}});
  await context.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.hostname!=='web.orderfly.dk')return route.abort();
   const r=await server.webDesignPreviewResponse(new Request('https://backend.internal'+u.pathname+u.search,{headers:{host:'web.orderfly.dk'}}));
   const headers={};r.headers.forEach((v,k)=>{if(k!=='content-encoding')headers[k]=v;});
   return route.fulfill({status:r.status,headers,body:Buffer.from(await r.arrayBuffer())});
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('https://web.orderfly.dk/menu');
  const form=page.getByRole('form',{name:'Vælg kategori'}),all=form.getByRole('button',{name:'Alle',exact:true});
  const pizza=form.getByRole('radio',{name:'Pizza',exact:true}),pasta=form.getByRole('radio',{name:'Pasta',exact:true});
  assert.equal(await form.getByRole('radio').count(),11);
  const shown=async(count)=>{
   await page.waitForFunction(count=>{
    const list=document.querySelector('[fs-cmsfilter-element="list"]');
    if(Number(getComputedStyle(list).opacity)<0.99||list.getAnimations().some(a=>a.playState==='running'))return false;
    return [...list.querySelectorAll('.w-dyn-item')].filter(e=>e.getBoundingClientRect().height>0).length===count;
   },count);
  };
  // 75 pinned dishes less the retired 360 kr. menu and the Black Angus steak, which Esmeralda does not serve.
  await shown(73);
  assert.match(await all.getAttribute('class'),/is-active/,'"Alle" is selected while no category is');
  await all.focus();await page.keyboard.press('Tab');assert.equal(await pizza.evaluate(e=>e===document.activeElement),true);
  await page.keyboard.press('Space');assert.equal(await pizza.isChecked(),true);await shown(19);
  assert.doesNotMatch(await all.getAttribute('class'),/is-active/);
  await page.keyboard.press('ArrowRight');assert.equal(await pasta.isChecked(),true);await shown(9);
  await all.focus();await page.keyboard.press('Enter');await shown(73);assert.equal(await form.locator('input:checked').count(),0);
  await form.locator('label',{hasText:'Pasta'}).click();await shown(9);
  assert.equal(page.url(),'https://web.orderfly.dk/menu');
  for(const path of ['/menu','/pages/menukort','/menu/pizza','/dishes/1-margherita-v']){
   await page.goto('https://web.orderfly.dk'+path);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,path+' has no horizontal scroll');
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
