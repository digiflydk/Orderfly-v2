// Gift cards: issue + mail contract, counter lookup by QR token or short code, one redemption, tenant and permission boundaries.
const {test}=require('node:test'),assert=require('node:assert/strict');
const {loadTs}=require('../helpers/load-ts.cjs');
const {memoryDb}=require('../helpers/marketing-db.cjs');

let db;
const mocks={'server-only':{},'@/lib/firebase-admin':{getAdminDb:()=>db}};
const authority=loadTs('src/lib/access/authority.ts',mocks);mocks['@/lib/access/authority']=authority;
const platform=loadTs('src/lib/notifications/platform.ts',mocks);mocks['@/lib/notifications/platform']=platform;
const gift=loadTs('src/lib/loyalty/gift-cards.ts',mocks);
const {GIFT_QR}=loadTs('src/lib/loyalty/gift-card-qr.ts');

const NOW=Date.parse('2026-12-18T10:00:00Z'),DAY=86_400_000;
const people=['owner','cashier','viewer','other'];
const actor=name=>({identity:{provider:'firebase',subject:name},name:name[0].toUpperCase()+name.slice(1)});
const S='orderfly.stamp_cards:';
const ORG='11111111-1111-4111-8111-111111111111';
function setup(){
  db=memoryDb();
  process.env.ORDERFLY_NOTIFICATION_ENDPOINT='https://notifications.example.com/send';process.env.ORDERFLY_NOTIFICATION_SECRET='x'.repeat(40);
  process.env.ORDERFLY_NOTIFICATION_ORGANIZATION_ID=ORG;process.env.ORDERFLY_LOYALTY_NOTIFICATION_BRANDS=JSON.stringify({brand:{organizationId:ORG,senderProfile:'esmeralda'}});
  const id=name=>authority.principalKey(actor(name).identity);
  db.rows.set('platformAdminControl/access-v1',{principals:people.map(name=>({id:id(name),active:true})),
    companies:[{id:'esmeralda',active:true,locationIds:['l1'],orderflyBrandIds:['brand'],opsflyOrganizationId:null},{id:'foreign',active:true,locationIds:['x1'],orderflyBrandIds:['brand2'],opsflyOrganizationId:null}],
    roles:[{id:'root',name:'Super',kind:'superuser',companyId:null,permissions:[],active:true},
      {id:'kasse',name:'Kasse',companyId:'esmeralda',kind:'company_user',active:true,permissions:[S+'counter',S+'redeem']},
      {id:'se',name:'Se',companyId:'esmeralda',kind:'company_user',active:true,permissions:[S+'counter']},
      {id:'fremmed',name:'Fremmed',companyId:'foreign',kind:'company_user',active:true,permissions:[S+'counter',S+'redeem']}],
    memberships:[{id:'m0',principalId:id('owner'),companyId:null,locationIds:null,roleIds:['root'],active:true},
      {id:'m1',principalId:id('cashier'),companyId:'esmeralda',locationIds:['l1'],roleIds:['kasse'],active:true},
      {id:'m2',principalId:id('viewer'),companyId:'esmeralda',locationIds:['l1'],roleIds:['se'],active:true},
      {id:'m3',principalId:id('other'),companyId:'foreign',locationIds:null,roleIds:['fremmed'],active:true}]});
  db.rows.set('brands/brand',{name:'Esmeralda Pizza',logoUrl:'https://cdn.example.com/logo.png'});db.rows.set('brands/brand2',{name:'Other'});
  db.rows.set('locations/l1',{brandId:'brand'});db.rows.set('locations/x1',{brandId:'brand2'});
}
const input={brandId:'brand',name:'Vinder Et',email:'Vinder@Example.com',title:'3 retter til 2 personer',
  description:'Forret: tomatsuppe eller bruschetta\r\nHovedret: pizza eller pasta\nDessert: tiramisu',terms:'Fra kl. 15\nKun ved bordbooking',
  validUntil:'2027-01-31',bookingUrl:'https://esmeraldapizza.dk/bordbooking',test:false,requestKey:'a'.repeat(64)};
function client(fail){const sent=[];return {sent,send:async m=>{sent.push(m);if(fail)throw fail;}};}
const rows=c=>[...db.rows].filter(([p])=>p.startsWith(c+'/')).map(([p,v])=>({id:p.split('/')[1],...v}));
const rejects=(p,code)=>assert.rejects(p,e=>e.code===code);
const scope={brandId:'brand',locationId:'l1'},key=n=>String(n).padStart(64,'0');

let seq=0;const fresh=()=>(++seq).toString(16).padStart(64,'0');
async function issue(over={},mail=client()){
  const result=await gift.issueGiftCard(db,actor('owner'),{...input,requestKey:fresh(),...over},NOW,mail);
  const token=new URL(mail.sent.at(-1).variables.qr_url).pathname.split('/').pop();
  return {...result,mail,token,card:db.rows.get('giftCards/'+result.giftCardId)};
}

test('issuing stores only the hash, sends the agreed template contract once and drops the token',async()=>{
  setup();const {giftCardId,mailState,mail,token,card}=await issue();
  assert.equal(mailState,'accepted');assert.equal(mail.sent.length,1);const m=mail.sent[0];
  assert.equal(m.templateKey,'orderfly.gift_card.issued');assert.equal(m.idempotencyKey,'gift-card-'+giftCardId);
  assert.deepEqual(m.relatedEntity,{type:'gift_card',id:giftCardId});assert.equal(m.organizationId,ORG);assert.equal(m.senderProfile,'esmeralda');
  assert.equal(m.recipientEmail,'vinder@example.com');assert.match(m.variables.code,/^GK-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  assert.match(m.variables.qr_url,/^https:\/\/orderfly\.dk\/api\/gift-cards\/qr\/[a-f0-9]{64}$/);assert.equal(m.variables.valid_until,'31. januar 2027');
  assert.equal(m.variables.description,'Forret: tomatsuppe eller bruschetta\nHovedret: pizza eller pasta\nDessert: tiramisu');
  assert.equal(m.variables.mode,'live');assert.equal(m.variables.logo_url,'https://cdn.example.com/logo.png');
  assert.ok(Object.values(m.variables).every(v=>typeof v==='string'));
  assert.notEqual(giftCardId,token);assert.equal(card.pendingToken,null);assert.equal(JSON.stringify([...db.rows]).includes(token),false);
  assert.ok(GIFT_QR.test('gavekort:'+token));
});

test('test cards use the test key and can be looked up but never redeemed',async()=>{
  setup();const {giftCardId,mail,token}=await issue({test:true});
  assert.equal(mail.sent[0].idempotencyKey,`gift-card-test-${giftCardId}-1`);assert.equal(mail.sent[0].variables.mode,'test');
  const view=await gift.lookupGiftCard(db,actor('cashier'),{...scope,giftToken:token},NOW);
  assert.equal(view.test,true);assert.equal(view.redeemable,false);
  await rejects(gift.redeemGiftCard(db,actor('cashier'),{...scope,giftCardId,idempotencyKey:key(1)},NOW),'gift_card_test');
});

test('only an issuer with brand rights can issue; past dates and missing mail config are refused',async()=>{
  setup();
  await rejects(gift.issueGiftCard(db,actor('cashier'),input,NOW,client()),'forbidden');
  await rejects(gift.issueGiftCard(db,actor('owner'),{...input,validUntil:'2026-12-17'},NOW,client()),'invalid_input');
  await assert.rejects(gift.issueGiftCard(db,actor('owner'),{...input,bookingUrl:'http://x.dk'},NOW,client()));
  process.env.ORDERFLY_LOYALTY_NOTIFICATION_BRANDS='{}';
  await rejects(gift.issueGiftCard(db,actor('owner'),input,NOW,client()),'mail_configuration_required');
  assert.equal(rows('giftCards').length,0);
});

test('a failed or unknown send keeps the token so the same card can be resent with the same key',async()=>{
  setup();const first=client(new platform.NotificationPlatformError('provider_result_unknown',true));
  const {giftCardId,mailState,token}=await issue({},first);assert.equal(mailState,'uncertain');
  assert.equal(db.rows.get('giftCards/'+giftCardId).pendingToken,token);
  assert.deepEqual((await gift.listGiftCards(db,actor('owner'),'brand'))[0].canResend,true);
  const retry=client();assert.equal(await gift.sendGiftCardMail(db,actor('owner'),'brand',giftCardId,NOW,retry),'accepted');
  assert.equal(retry.sent[0].idempotencyKey,first.sent[0].idempotencyKey);assert.equal(retry.sent[0].variables.qr_url,first.sent[0].variables.qr_url);
  await rejects(gift.sendGiftCardMail(db,actor('owner'),'brand',giftCardId,NOW,client()),'invalid_input');
});

test('counter finds a card by scan or typed code and redeems it exactly once',async()=>{
  setup();const {giftCardId,token,card}=await issue();
  const byCode=await gift.lookupGiftCard(db,actor('cashier'),gift.giftLookupSchema.parse({...scope,giftCode:' '+card.code.toLowerCase()}),NOW);
  assert.equal(byCode.id,giftCardId);assert.equal(byCode.redeemable,true);assert.equal(byCode.name,'Vinder Et');
  const redeemed=await gift.redeemGiftCard(db,actor('cashier'),{...scope,giftCardId,idempotencyKey:key(1)},NOW);
  assert.equal(redeemed.redeemedAt,NOW);
  // The same counter action retried after an unknown result reports its own redemption.
  assert.equal((await gift.redeemGiftCard(db,actor('cashier'),{...scope,giftCardId,idempotencyKey:key(1)},NOW+1)).redeemedAt,NOW);
  await rejects(gift.redeemGiftCard(db,actor('cashier'),{...scope,giftCardId,idempotencyKey:key(2)},NOW),'gift_card_redeemed');
  const after=await gift.lookupGiftCard(db,actor('cashier'),{...scope,giftToken:token},NOW);assert.equal(after.redeemable,false);assert.equal(after.redeemedAt,NOW);
  assert.equal(rows('auditLogs').filter(r=>r.module==='gift_cards').length,1);
});

test('expiry is the end of the Copenhagen day; unknown codes, foreign brands and missing rights are refused',async()=>{
  setup();const {giftCardId,token}=await issue({validUntil:'2026-12-18'});
  assert.equal((await gift.lookupGiftCard(db,actor('cashier'),{...scope,giftToken:token},Date.parse('2026-12-18T22:59:00Z'))).expired,false);
  const late=Date.parse('2026-12-18T23:01:00Z');
  assert.equal((await gift.lookupGiftCard(db,actor('cashier'),{...scope,giftToken:token},late)).redeemable,false);
  await rejects(gift.redeemGiftCard(db,actor('cashier'),{...scope,giftCardId,idempotencyKey:key(1)},late),'gift_card_expired');
  await rejects(gift.lookupGiftCard(db,actor('cashier'),{...scope,giftToken:key(9)},NOW),'gift_card_not_found');
  await rejects(gift.lookupGiftCard(db,actor('cashier'),{...scope,giftCode:'GK-AAAA-AAAA'},NOW),'gift_card_not_found');
  await assert.rejects(gift.lookupGiftCard(db,actor('other'),{...scope,giftToken:token},NOW));
  await assert.rejects(gift.lookupGiftCard(db,actor('other'),{brandId:'brand2',locationId:'x1',giftToken:token},NOW),e=>e.code==='gift_card_not_found');
  assert.equal((await gift.lookupGiftCard(db,actor('viewer'),{...scope,giftToken:token},NOW)).redeemable,false);
  await assert.rejects(gift.redeemGiftCard(db,actor('viewer'),{...scope,giftCardId,idempotencyKey:key(1)},NOW));
  assert.equal(db.rows.get('giftCards/'+giftCardId).status,'issued');
});

test('schemas reject malformed counter input',()=>{
  assert.equal(gift.giftLookupSchema.safeParse({...scope,giftCode:'GK-IIII-OOOO'}).success,false);
  assert.equal(gift.giftLookupSchema.safeParse({...scope,giftToken:'A'.repeat(64)}).success,false);
  assert.equal(gift.giftRedeemSchema.safeParse({...scope,giftCardId:key(1)}).success,false);
});

test('the QR image route encodes exactly the gift card payload and rejects other paths',async()=>{
  const {GET}=loadTs('src/app/api/gift-cards/qr/[token]/route.ts');
  const sharp=require('sharp'),jsQR=require('jsqr'),token='ab'.repeat(32);
  const ok=await GET(new Request('https://orderfly.dk/x'),{params:Promise.resolve({token})});
  assert.equal(ok.status,200);assert.equal(ok.headers.get('content-type'),'image/png');
  const {data,info}=await sharp(Buffer.from(await ok.arrayBuffer())).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  assert.equal(jsQR(new Uint8ClampedArray(data),info.width,info.height).data,'gavekort:'+token);
  for(const bad of ['AB'.repeat(32),'ab'.repeat(31),'../x'])assert.equal((await GET(new Request('https://orderfly.dk/x'),{params:Promise.resolve({token:bad})})).status,404);
});

test('repeating an issue request returns the same card and never mails a second code',async()=>{
  setup();
  const lost=client(new platform.NotificationPlatformError('provider_result_unknown',true));
  const a=await gift.issueGiftCard(db,actor('owner'),input,NOW,lost);
  const retry=client(),b=await gift.issueGiftCard(db,actor('owner'),input,NOW,retry);
  assert.equal(b.giftCardId,a.giftCardId);assert.equal(b.mailState,'accepted');assert.equal(retry.sent[0].idempotencyKey,lost.sent[0].idempotencyKey);
  const again=client(),c=await gift.issueGiftCard(db,actor('owner'),input,NOW,again);
  assert.equal(c.giftCardId,a.giftCardId);assert.equal(c.mailState,'accepted');assert.equal(again.sent.length,0);
  assert.equal(rows('giftCards').length,1);
  // A test send with the same form key is a separate card.
  await gift.issueGiftCard(db,actor('owner'),{...input,test:true},NOW,client());assert.equal(rows('giftCards').length,2);
});
