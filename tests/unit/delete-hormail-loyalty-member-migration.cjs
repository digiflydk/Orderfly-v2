const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const migration=import('../../scripts/migrations/delete-hormail-loyalty-member-2026-12-09.mjs');
const hashKey=(...p)=>createHash('sha256').update(JSON.stringify(p)).digest('hex');

// In-memory Firestore with the query shapes the migration uses.
function fakeDb(data){
 const snap=path=>({id:path.split('/')[1],ref:ref(path),exists:data.has(path),data:()=>data.has(path)?structuredClone(data.get(path)):undefined});
 const ref=path=>({path});
 const query=(c,filters=[],limit=Infinity)=>({
  where:(f,_op,v)=>query(c,[...filters,[f,v]],limit),limit:n=>query(c,filters,n),
  get:async()=>{const docs=[...data.keys()].filter(p=>p.startsWith(`${c}/`)&&filters.every(([f,v])=>data.get(p)[f]===v)).slice(0,limit).map(snap);return {docs,empty:!docs.length}},
 });
 const writes=[];
 const db={collection:c=>({...query(c),doc:id=>({...ref(`${c}/${id}`),get:async()=>snap(`${c}/${id}`)})}),
  runTransaction:async f=>{const staged=[];await f({get:async r=>r.get?r.get():snap(r.path),
   update:(r,v)=>{assert(data.has(r.path));staged.push(()=>data.set(r.path,{...data.get(r.path),...v}))},
   set:(r,v)=>staged.push(()=>data.set(r.path,v)),delete:r=>staged.push(()=>data.delete(r.path)),
   create:(r,v)=>{assert(!data.has(r.path));staged.push(()=>data.set(r.path,v))}});
   staged.forEach(w=>w());writes.push(...staged)}};
 return {db,writes};
}
async function fixture(){
 const m=await migration,B=m.BRAND_ID,data=new Map();
 const member=(email,extra={})=>({companyId:'c1',brandId:B,customerId:'cust',name:'Kunde Test',normalizedEmail:email,status:'active',joinedAt:1,currentCardId:null,sessionEpoch:2,...extra});
 data.set('loyaltyMembers/typo',member('kunde@hormail.com',{currentCardId:'card1'}));
 data.set('loyaltyMembers/keep',member('kunde@hotmail.com'));
 data.set('loyaltyMembers/other',member('anden@hormail.com',{brandId:'otherBrand'}));
 data.set(`loyaltyMemberIdentities/${hashKey('loyalty-member',B,'kunde@hormail.com')}`,{brandId:B,memberId:'typo'});
 data.set('loyaltyCards/card1',{memberId:'typo',brandId:B,status:'active'});
 data.set('loyaltyRewards/r1',{memberId:'typo',brandId:B,status:'available'});
 data.set('loyaltyMailOutbox/m1',{memberId:'typo',brandId:B,state:'pending',email:'kunde@hormail.com',name:'Kunde Test',loginUrl:'x'});
 return {m,data,...fakeDb(data)};
}

test('deletes only the hormail.com duplicate like the portal, and a rerun plans nothing',async()=>{
 const {m,data,db,writes}=await fixture();
 const items=await m.plan(db);assert.deepEqual(items,[{memberId:'typo',keepMemberId:'keep'}]);assert.equal(writes.length,0);
 assert.doesNotMatch(JSON.stringify(items),/@|Kunde/);
 await m.applyItem(db,items[0]);
 const t=data.get('loyaltyMembers/typo');
 assert.equal(t.status,'deleted');assert.equal(t.name,undefined);assert.equal(t.normalizedEmail,undefined);assert.equal(t.customerId,undefined);
 assert.equal(t.sessionEpoch,3);assert.equal(t.purchaseEventCleanupPending,true);
 assert.equal(data.has(`loyaltyMemberIdentities/${hashKey('loyalty-member',m.BRAND_ID,'kunde@hormail.com')}`),false);
 assert.equal(data.get('loyaltyCards/card1').status,'expired');assert.equal(data.get('loyaltyRewards/r1').status,'cancelled');
 const mail=data.get('loyaltyMailOutbox/m1');assert.equal(mail.state,'cancelled');assert.equal(mail.email,null);assert.equal(mail.loginUrl,null);
 assert.equal(data.get(`loyaltyEvents/${hashKey('deleted','typo')}`).type,'member_deleted');
 assert.equal(data.get('loyaltyMembers/keep').status,'active');assert.equal(data.get('loyaltyMembers/other').status,'active');
 assert.deepEqual(await m.plan(db),[]);
});

test('plans nothing without a matching hotmail.com membership, with two typos or with a discount card',async()=>{
 for(const mutate of [
  d=>d.delete('loyaltyMembers/keep'),
  d=>d.get('loyaltyMembers/keep').name='Anden Person',
  (d,m)=>d.set('loyaltyMembers/typo2',{...d.get('loyaltyMembers/typo'),brandId:m.BRAND_ID}),
  d=>d.set('discountCardAssignments/a1',{memberId:'typo'}),
 ]){const {m,data,db,writes}=await fixture();mutate(data,m);await assert.rejects(m.plan(db));assert.equal(writes.length,0)}
});

test('apply stops when the member changed or got a discount card after the preview',async()=>{
 for(const mutate of [
  d=>d.get('loyaltyMembers/typo').normalizedEmail='kunde@hotmail.dk',
  d=>d.set('discountCardAssignments/a1',{memberId:'typo'}),
 ]){const {m,data,db,writes}=await fixture();const [item]=await m.plan(db);mutate(data);
  await assert.rejects(m.applyItem(db,item));assert.equal(writes.length,0);assert.equal(data.get('loyaltyMembers/typo').status,'active')}
});
