const {test}=require('node:test');
const assert=require('node:assert/strict');
const modulePromise=import('../../scripts/migrations/esmeralda-combo-excluded-drinks-2026-12-16.mjs');
async function fixture(){
 const m=await modulePromise,data=new Map(),writes=[];
 data.set(`comboMenus/${m.TARGET_ID}`,{brandId:m.BRAND_ID,setupMigration:'esmeralda-first-combo-menu-2026-10-30',productGroups:[{id:'pizza'},{id:'drink'},{id:'dip'}],comboName:'Pizzamenu'});
 data.set('comboMenus/other',{brandId:m.BRAND_ID,setupMigration:'esmeralda-first-combo-menu-2026-10-30',productGroups:[{id:'pizza'}]});
 const snapshot=path=>({exists:data.has(path),data:()=>structuredClone(data.get(path))});
 const doc=(c,id)=>({path:`${c}/${id}`,get:async()=>snapshot(`${c}/${id}`)});
 const db={collection:c=>({doc:id=>doc(c,id)}),runTransaction:async f=>f({get:async r=>snapshot(r.path),update:(r,v)=>{assert(data.has(r.path));writes.push(r.path);data.set(r.path,{...data.get(r.path),...v})}})};
 return {m,data,db,writes};
}

test('sets the excluded extra-drinks group on the one Pizzamenu only and is idempotent',async()=>{
 const {m,data,db,writes}=await fixture();const other=structuredClone(data.get('comboMenus/other'));
 const items=await m.plan(db);assert.deepEqual(writes,[]);
 assert.deepEqual(items,[{path:`comboMenus/${m.TARGET_ID}`,excludedToppingGroupIds:['D7lnGx57JS0BnSFqSzHn']}]);
 await m.applyItem(db,items[0]);
 assert.deepEqual(writes,[`comboMenus/${m.TARGET_ID}`]);
 const menu=data.get(`comboMenus/${m.TARGET_ID}`);
 assert.deepEqual(menu.excludedToppingGroupIds,['D7lnGx57JS0BnSFqSzHn']);assert.equal(menu.comboName,'Pizzamenu');assert.equal(menu.productGroups.length,3);
 assert.deepEqual(data.get('comboMenus/other'),other);
 assert.deepEqual(await m.plan(db),[]);
});

test('refuses a missing, foreign or unexpected menu and a different existing value',async()=>{
 for(const mutate of [
  (m,d)=>d.delete(`comboMenus/${m.TARGET_ID}`),
  (m,d)=>d.get(`comboMenus/${m.TARGET_ID}`).brandId='other',
  (m,d)=>delete d.get(`comboMenus/${m.TARGET_ID}`).setupMigration,
  (m,d)=>d.get(`comboMenus/${m.TARGET_ID}`).productGroups='broken',
  (m,d)=>d.get(`comboMenus/${m.TARGET_ID}`).excludedToppingGroupIds=['merchant-choice'],
 ]){const {m,data,db,writes}=await fixture();mutate(m,data);await assert.rejects(m.plan(db));assert.deepEqual(writes,[])}
});

test('apply rejects a tampered manifest or a menu changed since preview before any write',async()=>{
 for(const mutate of [
  (m,d,item)=>item.path='comboMenus/other',
  (m,d,item)=>item.excludedToppingGroupIds=['other-group'],
  (m,d,item)=>d.get(`comboMenus/${m.TARGET_ID}`).brandId='other',
 ]){const {m,data,db,writes}=await fixture();const [item]=await m.plan(db);mutate(m,data,item);await assert.rejects(m.applyItem(db,item));assert.deepEqual(writes,[])}
 const {m,data,db,writes}=await fixture();const [item]=await m.plan(db);
 data.get(`comboMenus/${m.TARGET_ID}`).excludedToppingGroupIds=['D7lnGx57JS0BnSFqSzHn'];
 await assert.rejects(m.applyItem(db,item),/changed since preview/);assert.deepEqual(writes,[]);
});
