// Light /bordbooking in a browser on the test host: the booking steps still work, every booking API call is
// intercepted (no reservation is created), and the light layout has no horizontal scroll on mobile.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {chromium,expect}=require('@playwright/test');
const {loadTs}=require('../helpers/load-ts.cjs');
const server=loadTs('src/lib/web-design-preview-server.ts');
const API='https://bdemvarwpfcxyczunchx.supabase.co/functions/v1/booking-api';
const result={ok:true,found:true,booking_id:'synthetic-booking',booking_reference:'SYNTHETIC-LIGHT',status:'confirmed',is_test:true};

for(const width of [390,1440])test(`light booking steps at ${width}px`,{timeout:60000},async()=>{
 const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
 try{
  const context=await browser.newContext({viewport:{width,height:900}}),page=await context.newPage();
  const actions=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.href===API){
    const body=req.postDataJSON();actions.push(body.action);let data;
    if(body.action==='fields')data={system_fields:[],fields:[]};
    else if(body.action==='availability')data={slots:[{starts_at:body.date+'T17:00:00Z',local_time:'18:00',duration_minutes:120}]};
    else if(body.action==='confirm')data={...result,starts_at:body.starts_at,party_size:body.party_size};
    else if(body.action==='recover')data={found:false};
    else return route.abort();
    return route.fulfill({status:200,json:data});
   }
   if(url.hostname!=='web.orderfly.dk'||req.method()!=='GET')return route.abort();
   const r=await server.webDesignPreviewResponse(new Request('https://backend.internal'+url.pathname+url.search,{headers:{host:'web.orderfly.dk'}}));
   // The test host's CSP allows no outside connections, so its booking API calls are blocked there;
   // production allows the API (website-booking-routes.cjs). Drop it so the intercepted flow runs.
   const headers={};r.headers.forEach((v,k)=>{if(k!=='content-encoding'&&k!=='content-security-policy')headers[k]=v;});
   return route.fulfill({status:r.status,headers,body:Buffer.from(await r.arrayBuffer())});
  });
  await page.goto('https://web.orderfly.dk/bordbooking');
  // The cookie choice is a slim bar along the bottom: the heading and the form's start stay free, both choices are equal.
  const popup=page.locator('[flowappz-cookie-popup]'),[bar,accept,reject]=await Promise.all([popup,...['accept-all','reject-all'].map(c=>popup.locator(`[flowappz-cookie-command="${c}"]`))].map(l=>l.boundingBox()));
  assert.ok(bar.x===0&&bar.width===width&&Math.round(bar.y+bar.height)===900&&bar.height<=200,'slim bar along the bottom: '+JSON.stringify(bar));
  assert.ok(accept.height>=44&&reject.height>=44&&accept.y===reject.y&&Math.abs(accept.width-reject.width)<=2,'accept and reject are equal');
  await expect(popup.locator('[flowappz-cookie-command="manage-settings"]')).toBeVisible();
  assert.ok((await page.locator('#eb-party').boundingBox()).y<bar.y,'the form is not covered');
  await page.locator('[flowappz-cookie-command="reject-all"]').click();
  await expect(popup).toBeHidden();
  await expect(page.locator('main#lh-main.lh-book #esmeralda-direct-booking')).toHaveCount(1);
  await expect(page.locator('.lh-header')).toBeVisible();
  // The sticky mobile bar shows here too (the pinned head hides the old one with !important).
  if(width<768){await expect(page.locator('.lh-bar')).toBeVisible();const [pad,bar]=await page.evaluate(()=>[parseFloat(getComputedStyle(document.body).paddingBottom),document.querySelector('.lh-bar').getBoundingClientRect().height]);assert.ok(pad>=bar,'the body leaves room for the bar');}else await expect(page.locator('.esmeralda-mobile-cta')).toBeHidden();
  assert.equal(await page.locator('#esmeralda-direct-booking .eb-card').evaluate(n=>getComputedStyle(n).backgroundColor),'rgb(255, 255, 255)');
  await page.locator('#eb-party').selectOption('4');
  const time=page.locator('[data-booking-time]').first();
  assert.ok((await time.boundingBox()).height>=48,'large tap targets');
  await time.click();
  await expect(page).toHaveURL(/\/bordbooking\/informationer$/);
  await expect(page.locator('#eb-details-step')).toBeVisible();
  await page.locator('#eb-name').fill('Synthetic Guest');await page.locator('#eb-phone').fill('00000000');
  await page.locator('#eb-email').fill('synthetic@example.invalid');
  for(const id of ['#eb-name','#eb-confirm','#eb-back'])assert.ok((await page.locator(id).boundingBox()).height>=48,id);
  await page.locator('#eb-confirm').click();
  await expect(page).toHaveURL(/\/bordbooking\/bekr%C3%A6ftelse$/);
  await expect(page.locator('#eb-success-step')).toBeVisible();
  await expect(page.locator('#eb-confirmation')).toContainText('SYNTHETIC-LIGHT');
  assert.equal(actions.filter(a=>a==='confirm').length,1);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width,'no horizontal scroll');
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
});
