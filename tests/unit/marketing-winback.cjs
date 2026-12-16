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
 // The daily limit caps the bonus, never the stamp the purchase earns.
 assert.deepEqual([2,1].map(room=>rules.purchaseStamps(1,ago(25),NOW,room)),[2,1]);assert.equal(rules.purchaseStamps(2,ago(25),NOW,3),3);
});

test('the latest purchase is taken across Orderfly orders, Dully imports and Club stamps',()=>{
 const timestamp=ms=>({toDate:()=>new Date(ms)});
 assert.equal(rules.lastPurchaseAt({customer:{lastOrderDate:timestamp(ago(30)),externalPurchaseStats:{dully:{lastPurchaseAt:new Date(ago(10)).toISOString()}}},member:{lastPurchaseAt:ago(40)}}),ago(10));
 assert.equal(rules.lastPurchaseAt({customer:{},member:{lastPurchaseAt:ago(5),lastActivityAt:ago(1)}}),ago(5));
 assert.equal(rules.lastPurchaseAt({customer:{},member:{lastActivityAt:ago(8)}}),ago(8));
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
 assert.deepEqual(byEmail['due@example.test'].properties,{stage:1,weeks:3,member:false});
 assert.deepEqual(byEmail['member@example.test'].properties,{stage:2,weeks:6,member:true});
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
 for(const [key,job] of stale.rows)if(key.startsWith('marketingWinbackOutbox/'))stale.rows.set(key,{...job,createdAt:NOW-8*DAY});
 const late=[];await runWinbackWorker(stale,NOW,provider(late),Date.now()+60_000);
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
