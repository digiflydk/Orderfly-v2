const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTs}=require('../helpers/load-ts.cjs');
const {memoryDb}=require('../helpers/marketing-db.cjs');
const mocks={'server-only':{}};
const config={brandId:'b',omnisendBrandId:'ob',apiKey:'synthetic-test-key',enabled:true,consentMode:'single_opt_in'};
process.env.ORDERFLY_OMNISEND_BRANDS=JSON.stringify([config]);
process.env.ORDERFLY_WINBACK_BRANDS='b';
const rules=loadTs('src/lib/marketing/winback-rules.ts',mocks);
const {contactKey}=loadTs('src/lib/marketing/store.ts',mocks);
const {MarketingError}=loadTs('src/lib/marketing/provider.ts',mocks);
const {runWinbackWorker}=loadTs('src/lib/marketing/winback-worker.ts',mocks);
const codes=loadTs('src/lib/marketing/winback-codes.ts',mocks);

const DAY=86_400_000,NOW=Date.parse('2026-12-17T10:00:00Z');
const ago=days=>NOW-days*DAY;

test('stages are sent only in their first week after 3, 6 and 9 weeks without a purchase',()=>{
 const stage=days=>rules.winbackStage(ago(days),NOW)?.stage??null;
 assert.deepEqual([20,21,27,28,41,42,48,49,62,63,69,70,200].map(stage),[null,1,1,null,null,2,2,null,null,3,3,null,null]);
 assert.equal(rules.winbackStage(null,NOW),null);
});

test('double stamps apply from 21 up to 41 days after the previous purchase',()=>{
 assert.deepEqual([20,21,41,42].map(d=>rules.purchaseStamps(1,ago(d),NOW,null)),[1,2,2,1]);
 assert.equal(rules.purchaseStamps(1,null,NOW,null),1);
 assert.equal(rules.codeExpiry(Date.parse('2026-12-16T23:30:00Z')),'24. december');
 // The daily limit caps the bonus, never the stamp the purchase earns.
 assert.deepEqual([2,1].map(room=>rules.purchaseStamps(1,ago(25),NOW,room)),[2,1]);assert.equal(rules.purchaseStamps(2,ago(25),NOW,3),3);
});

test('the latest purchase is taken across Orderfly orders, Dully imports and Club stamps',()=>{
 const timestamp=ms=>({toDate:()=>new Date(ms)});
 assert.equal(rules.lastPurchaseAt({customer:{lastOrderDate:timestamp(ago(30)),externalPurchaseStats:{dully:{lastPurchaseAt:new Date(ago(10)).toISOString()}}},member:{lastPurchaseAt:ago(40)}}),ago(10));
 assert.equal(rules.lastPurchaseAt({customer:{},member:{lastPurchaseAt:ago(5),lastActivityAt:ago(1)}}),ago(5));
 assert.equal(rules.lastPurchaseAt({customer:{},member:{lastActivityAt:ago(8)}}),null); // a welcome bonus is not a purchase
 assert.equal(rules.lastPurchaseAt({customer:{},member:null}),null);
 assert.deepEqual(rules.winbackBrands(),['b']);
});

function fixture(){
 const db=memoryDb();
 const add=(id,email,{state='synced',providerStatus='subscribed',last=ago(22),brandId='b'}={})=>{
  db.rows.set('customers/'+id,{brandId,email,status:'active',externalPurchaseStats:{dully:{lastPurchaseAt:last===null?null:new Date(last).toISOString()}}});
  db.rows.set('marketingContacts/'+contactKey(brandId,email),{brandId,customerId:id,state,providerStatus});
 };
 add('due','due@example.test');
 add('member','member@example.test',{last:ago(43)});
 db.rows.set('loyaltyMembers/m1',{brandId:'b',customerId:'member',status:'active'});
 add('recent','recent@example.test',{last:ago(5)});
 add('old','old@example.test',{last:ago(120)});
 add('never','never@example.test',{last:null});
 add('unsubscribed','unsub@example.test',{providerStatus:'unsubscribed'});
 add('pending','pending@example.test',{state:'pending'});
 add('foreign','foreign@example.test',{brandId:'other'});
 for(const [code,stage] of [['TIR1',1],['TIR2',1],['P151',2],['P251',3]])db.rows.set('marketingWinbackCodes/b_'+code,{brandId:'b',code,stage,state:'free'});
 db.rows.set('marketingWinbackCodes/other_TIR9',{brandId:'other',code:'TIR9',stage:1,state:'free'});
 return db;
}
const outbox=db=>[...db.rows].filter(([k])=>k.startsWith('marketingWinbackOutbox/')).map(([,v])=>v);
const provider=sent=>()=>({verifyBrand:async()=>{},sendEvent:async e=>{sent.push(e);}});

test('a daily run queues and sends one win-back event per due, subscribed customer',async()=>{
 const db=fixture(),sent=[];
 const result=await runWinbackWorker(db,NOW,provider(sent),Date.now()+60_000);
 assert.equal(result.b.queued,2);assert.equal(result.b.accepted,2);
 const byEmail=Object.fromEntries(sent.map(e=>[e.contact.email,e]));
 assert.deepEqual(Object.keys(byEmail).sort(),['due@example.test','member@example.test']);
 assert.deepEqual(byEmail['due@example.test'].properties,{stage:1,weeks:3,member:false,code:'TIR1',expires:rules.codeExpiry(Date.parse(byEmail['due@example.test'].eventTime))});
 assert.deepEqual(byEmail['member@example.test'].properties,{stage:2,weeks:6,member:true,code:'P151',expires:rules.codeExpiry(Date.parse(byEmail['member@example.test'].eventTime))});
 assert.equal(db.rows.get('marketingWinbackCodes/b_TIR1').state,'assigned');assert.equal(db.rows.get('marketingWinbackCodes/b_TIR2').state,'free');
 assert.equal(byEmail['due@example.test'].eventName,'win-back');
 assert.match(byEmail['due@example.test'].eventID,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
 assert.ok(outbox(db).every(job=>job.state==='accepted'));
 // The same day and a later day in the same stage never send again.
 await runWinbackWorker(db,NOW,provider(sent),Date.now()+60_000);
 await runWinbackWorker(db,NOW+DAY,provider(sent),Date.now()+60_000);
 assert.equal(sent.length,2);
});

test('a purchase after queueing suppresses the mail; a provider failure keeps jobs pending until the stage window ends',async()=>{
 const db=fixture(),sent=[];let fail=true;
 await runWinbackWorker(db,NOW,()=>({verifyBrand:async()=>{if(fail)throw new MarketingError('provider_http_503',true,false);},sendEvent:async e=>{sent.push(e);}}),Date.now()+60_000);
 assert.equal(sent.length,0);assert.ok(outbox(db).every(job=>job.state==='pending'));
 db.rows.set('customers/due',{...db.rows.get('customers/due'),lastOrderDate:new Date(NOW-DAY)});
 fail=false;
 await runWinbackWorker(db,NOW,provider(sent),Date.now()+60_000);
 assert.deepEqual(sent.map(e=>e.contact.email),['member@example.test']);
 assert.equal(outbox(db).find(job=>job.customerId==='due').state,'suppressed');
 const stale=fixture();await runWinbackWorker(stale,NOW,()=>({verifyBrand:async()=>{throw new MarketingError('provider_http_503',true,false);}}),Date.now()+60_000);
 // A job is only sent inside its purchase-based stage window, however late it was queued.
 const late=[];await runWinbackWorker(stale,NOW+8*DAY,provider(late),Date.now()+60_000);
 assert.equal(late.length,0);assert.ok(outbox(stale).every(job=>job.state==='suppressed'));
});

test('a dispatcher that lost the race to another never sends the job again',async()=>{
 const db=fixture(),sent=[];
 await runWinbackWorker(db,NOW,()=>({verifyBrand:async()=>{await runWinbackWorker(db,NOW,provider(sent),Date.now()+60_000);throw new MarketingError('provider_http_503',true,false);}}),Date.now()+60_000);
 await runWinbackWorker(db,NOW,()=>({verifyBrand:async()=>{await runWinbackWorker(db,NOW,provider(sent),Date.now()+60_000);},sendEvent:async e=>{sent.push(e);}}),Date.now()+60_000);
 assert.equal(sent.length,2);assert.ok(outbox(db).every(job=>job.state==='accepted'));
});

test('an error after the send started is never retried',async()=>{
 const db=fixture();let calls=0;
 await runWinbackWorker(db,NOW,()=>({verifyBrand:async()=>{},sendEvent:async()=>{calls++;throw new MarketingError('provider_unavailable',true,true);}}),Date.now()+60_000);
 await runWinbackWorker(db,NOW+60_000,()=>({verifyBrand:async()=>{},sendEvent:async()=>{calls++;}}),Date.now()+60_000);
 assert.equal(calls,2);assert.ok(outbox(db).every(job=>job.state==='uncertain'));
});

test('without Omnisend configuration nothing is scanned or sent',async()=>{
 const saved=process.env.ORDERFLY_OMNISEND_BRANDS;process.env.ORDERFLY_OMNISEND_BRANDS='[]';
 try{const db=fixture();const result=await runWinbackWorker(db,NOW,provider([]),Date.now()+60_000);
  assert.deepEqual(result,{b:{skipped:'omnisend_not_configured'}});assert.equal(outbox(db).length,0);}
 finally{process.env.ORDERFLY_OMNISEND_BRANDS=saved;}
});

test('Mealo code lists import once and a job without a free code waits for one',async()=>{
 const csv='code,tier,mealo_campaign\nTIRA1,tiramisu,x\nP15A1,15pct,x\r\nP25A1,25pct,x\n';
 assert.deepEqual(codes.parseCodes(csv),[{code:'TIRA1',stage:1},{code:'P15A1',stage:2},{code:'P25A1',stage:3}]);
 for(const bad of ['','code,tier\n','TIRA1,unknown','tir a,tiramisu','TIRA1,tiramisu\nTIRA1,tiramisu'])assert.throws(()=>codes.parseCodes(bad),/invalid_code_file/);
 const db=fixture();
 for(const [k,v] of [...db.rows])if(k.startsWith('marketingWinbackCodes/'))db.rows.delete(k);
 const sent=[];let result=await runWinbackWorker(db,NOW,provider(sent),Date.now()+60_000);
 assert.equal(sent.length,0);assert.equal(result.b.noCode,2);assert.ok(outbox(db).every(job=>job.state==='pending'&&!job.code));
 assert.equal(await codes.importCodes(db,'b',codes.parseCodes(csv)),3);
 db.rows.set('marketingWinbackCodes/b_TIRA1',{...db.rows.get('marketingWinbackCodes/b_TIRA1'),state:'assigned'});
 assert.equal(await codes.importCodes(db,'b',codes.parseCodes(csv)),0);
 assert.equal(db.rows.get('marketingWinbackCodes/b_TIRA1').state,'assigned');
 assert.deepEqual(await codes.codeStock(db,'b'),{1:0,2:1,3:1});
 result=await runWinbackWorker(db,NOW+60_000,provider(sent),Date.now()+60_000);
 assert.deepEqual(sent.map(e=>e.properties.code),['P15A1']);assert.equal(result.b.noCode,1);
});

test('jobs waiting for a depleted stage never hold back another stage',async()=>{
 const db=fixture(),sent=[];
 for(const [k] of [...db.rows])if(/marketingWinbackCodes\/b_TIR/.test(k))db.rows.delete(k);
 for(let i=0;i<55;i++){const id='w'+i,email=id+'@example.test';
  db.rows.set('customers/'+id,{brandId:'b',email,status:'active',externalPurchaseStats:{dully:{lastPurchaseAt:new Date(ago(22)).toISOString()}}});
  db.rows.set('marketingContacts/'+contactKey('b',email),{brandId:'b',customerId:id,state:'synced',providerStatus:'subscribed'});}
 const result=await runWinbackWorker(db,NOW,provider(sent),Date.now()+60_000);
 assert.deepEqual(sent.map(e=>e.properties.code),['P151']);assert.equal(result.b.noCode,50);
});

test('only a verified superadmin from the same origin can import codes; a bad file imports nothing',async()=>{
 const db=memoryDb();let admin=false;
 const route=loadTs('src/app/api/superadmin/marketing/winback-codes/route.ts',{...mocks,'@/lib/firebase-admin':{getAdminDb:()=>db},
  '@/lib/marketing/auth':{marketingAdminAuthorized:async()=>admin},'@/lib/url':{getOrigin:async()=>'https://example.test'}});
 const post=(body,origin='https://example.test')=>route.POST(new Request('https://example.test/api/superadmin/marketing/winback-codes',{method:'POST',headers:{origin},body:JSON.stringify(body)}));
 const csv='code,tier\nTIRA1,tiramisu\n';
 assert.equal((await post({brandId:'b',csv})).status,403);
 assert.equal((await route.GET(new Request('https://example.test/x?brandId=b'))).status,403);
 admin=true;
 assert.equal((await post({brandId:'b',csv},'https://evil.test')).status,403);
 assert.equal((await post({brandId:'b',csv:csv+'BAD CODE,tiramisu\n'})).status,400);
 assert.equal([...db.rows.keys()].length,0);
 const response=await post({brandId:'b',csv});
 assert.deepEqual(await response.json(),{added:1,free:{1:1,2:0,3:0}});
 assert.deepEqual(await (await route.GET(new Request('https://example.test/x?brandId=b'))).json(),{enabled:true,free:{1:1,2:0,3:0}});
});

test('a superadmin test sends all six mails to one subscribed contact with a dummy code and touches no code or job',async()=>{
 const {sendWinbackTest}=loadTs('src/lib/marketing/winback-worker.ts',mocks);
 const sent=[],status={value:'subscribed'};
 let brandOk=true;
 const make=()=>({verifyBrand:async()=>{if(!brandOk)throw new MarketingError('provider_brand_mismatch',false);},contact:async email=>({identifiers:[{type:'email',id:email,channels:{email:{status:status.value}}}]}),sendEvent:async e=>{sent.push(e);}});
 await sendWinbackTest('b',' Owner@Example.test ',make);
 assert.deepEqual(sent.map(e=>[e.properties.stage,e.properties.member]),[[1,true],[1,false],[2,true],[2,false],[3,true],[3,false]]);
 assert.ok(sent.every(e=>e.eventName==='win-back'&&e.contact.email==='owner@example.test'&&e.properties.code==='TESTKODE'&&e.properties.expires===rules.codeExpiry(Date.parse(e.eventTime))));
 assert.equal(new Set(sent.map(e=>e.eventID)).size,6);
 status.value='unsubscribed';
 await assert.rejects(sendWinbackTest('b','owner@example.test',make),/not_subscribed/);
 await assert.rejects(sendWinbackTest('b','not-an-email',make),/not_subscribed/);
 await assert.rejects(sendWinbackTest('other','owner@example.test',make),/winback_disabled/);
 status.value='subscribed';brandOk=false;
 await assert.rejects(sendWinbackTest('b','owner@example.test',make),/provider_brand_mismatch/);
 assert.equal(sent.length,6);
});

test('only a verified superadmin from the same origin can send win-back test mails',async()=>{
 let admin=false;const calls=[];
 const route=loadTs('src/app/api/superadmin/marketing/winback-test/route.ts',{...mocks,'@/lib/marketing/auth':{marketingAdminAuthorized:async()=>admin},'@/lib/url':{getOrigin:async()=>'https://example.test'},
  '@/lib/marketing/winback-worker':{sendWinbackTest:async(brandId,email)=>{calls.push([brandId,email]);if(email==='unsub@example.test')throw new MarketingError('not_subscribed',false);}}});
 const post=(body,origin='https://example.test')=>route.POST(new Request('https://example.test/api/superadmin/marketing/winback-test',{method:'POST',headers:{origin},body:JSON.stringify(body)}));
 assert.equal((await post({brandId:'b',email:'owner@example.test'})).status,403);
 admin=true;
 assert.equal((await post({brandId:'b',email:'owner@example.test'},'https://evil.test')).status,403);
 assert.equal((await post({brandId:'b'})).status,400);
 assert.equal((await post({brandId:'b',email:'unsub@example.test'})).status,400);
 assert.deepEqual(await (await post({brandId:'b',email:'owner@example.test'})).json(),{sent:6});
 assert.deepEqual(calls,[['b','unsub@example.test'],['b','owner@example.test']]);
});
