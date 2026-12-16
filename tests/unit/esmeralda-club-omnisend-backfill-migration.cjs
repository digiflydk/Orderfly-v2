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
 const event=(id,key,{brandId=B,source='loyalty',action,job={}}={})=>{
  data.set(`marketingConsents/${id}`,{id,brandId,source,email:`${key}@example.test`,...(action?{action}:{})});
  data.set(`marketingOutbox/${id}`,{eventId:id,contactKey:key,brandId,state:'synced',attempts:1,lease:null,nextAttemptAt:Number.MAX_SAFE_INTEGER,...job});
 };
 const contact=(key,latestEventId,extra={})=>data.set(`marketingContacts/${key}`,{brandId:B,latestEventId,state:'synced',...extra});
 event('member','k-member');contact('k-member','member');
 // Joined the Club, then gave a newer checkout consent: still a member.
 event('club-old','k-later');event('later-checkout','k-later',{source:'checkout'});contact('k-later','later-checkout');
 event('optout-join','k-optout');event('optout','k-optout',{action:'unsubscribe'});contact('k-optout','optout');
 event('suppressed','k-suppressed');contact('k-suppressed','suppressed',{state:'suppressed'});
 event('busy','k-busy',{job:{lease:'busy'}});contact('k-busy','busy');
 event('checkout','k-checkout',{source:'checkout'});contact('k-checkout','checkout');
 event('marked','k-marked');contact('k-marked','marked',{clubMember:true});
 event('other','k-other',{brandId:'otherBrand'});contact('k-other','other',{brandId:'otherBrand'});
 m.live.version=async()=>m.RELEASE;
 return {m,data,...fakeDb(data)};
}
const job=(data,id)=>data.get(`marketingOutbox/${id}`);

test('marks every unmarked Esmeralda Club member once and re-syncs only still-subscribed, synced contacts, without personal data',async()=>{
 const {m,data,db,writes}=await fixture();
 const items=await m.plan(db);
 assert.deepEqual(items.map(i=>i.contactKey),['k-busy','k-later','k-member','k-optout','k-suppressed']);
 assert.equal(writes.length,0);
 assert.doesNotMatch(JSON.stringify(items),/@/);
 for(const item of items)await m.applyItem(db,item);
 for(const item of items)assert.equal(data.get(`marketingContacts/${item.contactKey}`).clubMember,true);
 for(const id of ['member','later-checkout']){
  const j=job(data,id);assert.equal(j.state,'pending');assert.equal(j.attempts,0);assert.equal(j.backfill,m.MARK);assert(j.nextAttemptAt<=Date.now());
 }
 // An opt-out, a suppressed contact and a job in progress keep their job; an older Club event is not replayed.
 for(const id of ['optout','suppressed','busy','club-old'])assert.equal(job(data,id).backfill,undefined);
 assert.equal(job(data,'busy').lease,'busy');
 assert.equal(data.get('marketingContacts/k-checkout').clubMember,undefined);
 assert.equal(data.get('marketingContacts/k-other').clubMember,undefined);
 // Idempotent: a rerun plans nothing.
 assert.deepEqual(await m.plan(db),[]);
});

test('apply stops when the contact was marked after the preview',async()=>{
 const {m,data,db,writes}=await fixture();const items=await m.plan(db);
 const item=items.find(i=>i.contactKey==='k-member');
 data.get('marketingContacts/k-member').clubMember=true;
 await assert.rejects(m.applyItem(db,item));assert.equal(writes.length,0);assert.equal(job(data,'member').state,'synced');
});

test('waits until the membership-aware release serves, so an older worker cannot consume the backfill',async()=>{
 for(const [version,ok] of [['1.17.0',false],['1.9.9',false],['1.17.1',true],['1.18.0',true],['2.0.0',true]]){
  const {m,db}=await fixture();m.live.version=async()=>version;
  if(ok)assert.equal((await m.plan(db)).length,5);
  else await assert.rejects(m.plan(db),/re-run once release/);
 }
});
