const {test}=require('node:test');
const assert=require('node:assert/strict');
const migration=import('../../scripts/migrations/esmeralda-club-omnisend-backfill-2026-12-16.mjs');

// In-memory Firestore with the query shapes the migration uses.
function fakeDb(data){
 const snap=path=>({id:path.split('/')[1],exists:data.has(path),data:()=>data.has(path)?structuredClone(data.get(path)):undefined});
 const query=(c,filters=[])=>({where:(f,_op,v)=>query(c,[...filters,[f,v]]),
  get:async()=>({docs:[...data.keys()].filter(p=>p.startsWith(`${c}/`)&&filters.every(([f,v])=>data.get(p)[f]===v)).map(snap)})});
 const writes=[];
 const db={collection:c=>({...query(c),doc:id=>({path:`${c}/${id}`,get:async()=>snap(`${c}/${id}`)})}),
  runTransaction:async f=>{const staged=[];await f({get:async r=>snap(r.path),
   update:(r,v)=>{assert(data.has(r.path));staged.push(()=>data.set(r.path,{...data.get(r.path),...v}))}});
   staged.forEach(w=>w());writes.push(...staged)}};
 return {db,writes};
}
async function fixture(){
 const m=await migration,B=m.BRAND_ID,data=new Map();
 const add=(id,{brandId=B,source='loyalty',action,job={},contact={}}={})=>{
  data.set(`marketingConsents/${id}`,{id,brandId,source,email:`${id}@example.test`,...(action?{action}:{})});
  data.set(`marketingOutbox/${id}`,{eventId:id,contactKey:`k-${id}`,brandId,state:'synced',attempts:1,lease:null,nextAttemptAt:Number.MAX_SAFE_INTEGER,...job});
  data.set(`marketingContacts/k-${id}`,{latestEventId:id,state:'synced',...contact});
 };
 add('member');
 add('checkout',{source:'checkout'});
 add('optout',{action:'unsubscribe'});
 add('suppressed',{contact:{state:'suppressed'}});
 add('superseded',{contact:{latestEventId:'newer'}});
 add('failed',{job:{state:'failed'}});
 add('other-brand',{brandId:'otherBrand'});
 m.live.version=async()=>m.RELEASE;
 return {m,data,...fakeDb(data)};
}

test('re-queues only synced, still-current Esmeralda Club subscriptions once, without personal data',async()=>{
 const {m,data,db,writes}=await fixture();
 const items=await m.plan(db);
 assert.deepEqual(items,[{consentId:'member'}]);
 assert.equal(writes.length,0);
 assert.doesNotMatch(JSON.stringify(items),/@/);
 await m.applyItem(db,items[0]);
 const job=data.get('marketingOutbox/member');
 assert.equal(job.state,'pending');assert.equal(job.attempts,0);assert.equal(job.backfill,m.MARK);assert(job.nextAttemptAt<=Date.now());
 assert.equal(data.get('marketingOutbox/checkout').state,'synced');
 // The worker syncs it again; a rerun still plans nothing.
 data.set('marketingOutbox/member',{...job,state:'synced'});
 assert.deepEqual(await m.plan(db),[]);
});

test('apply stops when the consent changed after the preview',async()=>{
 for(const mutate of [
  d=>d.get('marketingContacts/k-member').latestEventId='newer',
  d=>d.get('marketingContacts/k-member').state='suppressed',
  d=>d.get('marketingOutbox/member').lease='busy',
 ]){const {m,data,db,writes}=await fixture();const [item]=await m.plan(db);mutate(data);
  await assert.rejects(m.applyItem(db,item));assert.equal(writes.length,0);assert.equal(data.get('marketingOutbox/member').state,'synced')}
});

test('waits until the membership-aware release serves, so an older worker cannot consume the backfill',async()=>{
 for(const [version,ok] of [['1.17.0',false],['1.9.9',false],['1.17.1',true],['1.18.0',true],['2.0.0',true]]){
  const {m,db}=await fixture();m.live.version=async()=>version;
  if(ok)assert.deepEqual(await m.plan(db),[{consentId:'member'}]);
  else await assert.rejects(m.plan(db),/re-run once release/);
 }
});
