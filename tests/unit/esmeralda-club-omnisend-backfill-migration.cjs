const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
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
 const key=(name,brandId=B)=>createHash('sha256').update(`${brandId}\n${name}@example.test`).digest('hex');
 // A member, their contact (keyed like store.ts contactKey) and the contact's latest consent and job.
 const add=(name,{brandId=B,status='active',source='loyalty',action,contact={},job={},noContact=false,member={}}={})=>{
  data.set(`loyaltyMembers/m-${name}`,{brandId,status,normalizedEmail:`${name}@example.test`,...member});
  if(noContact)return;
  const k=key(name,brandId),id=`e-${name}`;
  data.set(`marketingConsents/${id}`,{id,brandId,source,email:`${name}@example.test`,...(action?{action}:{})});
  data.set(`marketingOutbox/${id}`,{eventId:id,contactKey:k,brandId,state:'synced',attempts:1,lease:null,nextAttemptAt:Number.MAX_SAFE_INTEGER,...job});
  data.set(`marketingContacts/${k}`,{brandId,latestEventId:id,state:'synced',...contact});
 };
 add('member');
 add('later',{source:'checkout'});           // joined the Club, latest consent from checkout
 add('optout',{action:'unsubscribe'});
 add('suppressed',{contact:{state:'suppressed'}});
 add('queued',{job:{state:'pending',nextAttemptAt:1}});
 add('busy',{job:{lease:'worker'}});
 add('deleted',{status:'deleted'});           // former member
 add('nocontact',{noContact:true});           // member without newsletter contact
 add('other',{brandId:'otherBrand'});
 add('invitee',{member:{membershipOrigin:'discount_invitation'}});   // discount card only, no stamp card
 add('carded',{member:{membershipOrigin:'discount_invitation',currentCardId:'c'}});
 // The first run's update was rejected by Omnisend (HTTP 400); other failures are left to the worker's retry.
 add('rejected',{contact:{state:'failed',backfill:'club-omnisend-2026-12-16'},job:{state:'failed',lastError:'provider_http_400',backfill:'club-omnisend-2026-12-16'}});
 add('retrying',{contact:{state:'failed'},job:{state:'failed',lastError:'provider_http_503',nextAttemptAt:5}});
 m.live.version=async()=>m.RELEASE;m.live.wait=async()=>{};
 return {m,data,key,...fakeDb(data)};
}

test('re-syncs once the idle, subscribed contact of every active Esmeralda Club member, without personal data',async()=>{
 const {m,data,key,db,writes}=await fixture();
 const items=await m.plan(db);
 assert.deepEqual(items.map(i=>i.memberId).sort(),['m-carded','m-later','m-member','m-rejected']);
 assert.equal(writes.length,0);
 assert.doesNotMatch(JSON.stringify(items),/@/);
 for(const item of items)await m.applyItem(db,item);
 for(const name of ['member','later','carded','rejected']){
  const j=data.get(`marketingOutbox/e-${name}`);
  assert.equal(j.state,'pending');assert.equal(j.attempts,0);assert.equal(j.backfill,m.MARK);assert(j.nextAttemptAt<=Date.now());
  assert.equal(data.get(`marketingContacts/${key(name)}`).backfill,m.MARK);
 }
 for(const name of ['optout','suppressed','queued','busy','deleted','invitee','retrying'])assert.equal(data.get(`marketingOutbox/e-${name}`).backfill,undefined,name);
 // Idempotent: after the worker has synced them again, a rerun plans nothing.
 for(const name of ['member','later','carded','rejected'])data.set(`marketingOutbox/e-${name}`,{...data.get(`marketingOutbox/e-${name}`),state:'synced'});
 assert.deepEqual(await m.plan(db),[]);
});

test('apply stops when the membership, contact or job changed after the preview',async()=>{
 for(const mutate of [
  (d)=>d.get('loyaltyMembers/m-member').status='deleted',
  (d,k)=>d.get(`marketingContacts/${k('member')}`).latestEventId='newer',
  (d,k)=>d.get(`marketingContacts/${k('member')}`).state='suppressed',
  (d)=>d.get('marketingOutbox/e-member').lease='worker',
 ]){
  const {m,data,key,db,writes}=await fixture();const item=(await m.plan(db)).find(i=>i.memberId==='m-member');
  mutate(data,key);
  await assert.rejects(m.applyItem(db,item),/changed since the preview/);
  assert.equal(writes.length,0);assert.equal(data.get('marketingOutbox/e-member').state,'synced');
 }
});

test('waits until the membership-aware release serves, so an older worker cannot consume the backfill',async()=>{
 for(const [version,ok] of [['1.19.1',false],['1.9.9',false],[null,false],['1.19.2',true],['1.20.0',true],['2.0.0',true]]){
  const {m,db}=await fixture();let waits=0;m.live.version=async()=>version;m.live.wait=async()=>{waits++;};
  if(ok){assert.equal((await m.plan(db)).length,4);assert.equal(waits,0);}
  else{await assert.rejects(m.plan(db),/re-run once release/);assert.equal(waits,40);}
 }
 // The release starts serving while the run waits.
 const {m,db}=await fixture();const served=['1.19.1',null,'1.19.2'];let waits=0;
 m.live.version=async()=>{if(!served.length)throw new Error('down');return served.shift();};m.live.wait=async()=>{waits++;};
 assert.equal((await m.plan(db)).length,4);assert.equal(waits,2);
});
