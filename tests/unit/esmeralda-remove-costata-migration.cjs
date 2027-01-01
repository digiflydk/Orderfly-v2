const {test}=require('node:test');
const assert=require('node:assert/strict');
const modulePromise=import('../../scripts/migrations/esmeralda-remove-costata-2027-01-01.mjs');

async function fixture(){
 const m=await modulePromise,data=new Map(),writes=[];
 data.set(m.PRODUCT_PATH,{brandId:m.BRAND_ID,locationIds:[m.LOCATION_ID],productName:'47. Costata di Manzo (240 g)',setupMigration:'esmeralda-menu-card-nempos-2026-12-14',isActive:true,price:259,dineInOnly:true});
 data.set(m.CARD_PATH,{brandId:m.BRAND_ID,locationId:m.LOCATION_ID,published:true,revision:7,sections:[{id:'pizza',productIds:['a','b']},{id:'steak',title:{da:'Steak'},productIds:['entrecote',m.PRODUCT_ID,'morbrad'],comboIds:['x']}]});
 const ref=path=>({path,collection:c=>({doc:d=>ref(`${path}/${c}/${d}`)}),get:async()=>snap(path)});
 const snap=path=>({exists:data.has(path),data:()=>structuredClone(data.get(path))});
 const merge=(r,v)=>{writes.push(r.path);data.set(r.path,{...data.get(r.path),...v});};
 const db={collection:c=>({doc:d=>ref(`${c}/${d}`)}),runTransaction:async f=>f({get:async r=>snap(r.path),update:merge,set:merge})};
 return {m,data,db,writes};
}

test('deactivates Costata di Manzo, takes it off the menu card only, and is idempotent',async()=>{
 const {m,data,db,writes}=await fixture(),before=structuredClone(data.get(m.CARD_PATH));
 const items=await m.plan(db);assert.deepEqual(writes,[]);assert.equal(items.length,1);
 await m.applyItem(db,items[0]);
 const product=data.get(m.PRODUCT_PATH),card=data.get(m.CARD_PATH);
 assert.equal(product.isActive,false);assert.equal(product.price,259);assert.equal(product.productName,'47. Costata di Manzo (240 g)');
 assert.deepEqual(card.sections[1],{...before.sections[1],productIds:['entrecote','morbrad']});
 assert.deepEqual(card.sections[0],before.sections[0]);assert.equal(card.published,true);
 // An editor who opened the card before the migration gets a conflict instead of restoring the product.
 assert.equal(card.revision,8);assert.equal(card.updatedBy,`migration:${m.MIGRATION}`);
 assert.deepEqual(await m.plan(db),[]);
});

test('finishes a half-applied state (already inactive but still on the card, or off the card but active)',async()=>{
 for(const mutate of [(m,d)=>d.get(m.PRODUCT_PATH).isActive=false,(m,d)=>d.get(m.CARD_PATH).sections[1].productIds=['entrecote']]){
  const {m,data,db}=await fixture();mutate(m,data);const [item]=await m.plan(db);await m.applyItem(db,item);
  assert.equal(data.get(m.PRODUCT_PATH).isActive,false);assert.ok(!data.get(m.CARD_PATH).sections.some(s=>s.productIds.includes(m.PRODUCT_ID)));assert.deepEqual(await m.plan(db),[]);
 }
});

test('refuses another brand, location, product, test data, the card cover, a missing card and a change after preview',async()=>{
 for(const mutate of [(m,d)=>d.get(m.PRODUCT_PATH).brandId='other',(m,d)=>d.get(m.PRODUCT_PATH).locationIds=['other'],(m,d)=>d.get(m.PRODUCT_PATH).productName='47. Something else',
  (m,d)=>d.get(m.PRODUCT_PATH).setupMigration='other',(m,d)=>d.get(m.PRODUCT_PATH).isTestData=true,(m,d)=>d.delete(m.PRODUCT_PATH),(m,d)=>d.delete(m.CARD_PATH),(m,d)=>d.get(m.CARD_PATH).locationId='other',(m,d)=>d.get(m.CARD_PATH).coverProductId=m.PRODUCT_ID]){
  const {m,data,db}=await fixture();mutate(m,data);await assert.rejects(m.plan(db));
 }
 for(const mutate of [(m,d)=>d.get(m.CARD_PATH).sections[0].productIds.push('c'),(m,d)=>d.get(m.PRODUCT_PATH).isActive=false]){
  const {m,data,db,writes}=await fixture(),[item]=await m.plan(db);mutate(m,data);
  await assert.rejects(m.applyItem(db,item),/changed since preview/);assert.deepEqual(writes,[]);
 }
 const {m,db}=await fixture(),[item]=await m.plan(db);
 await assert.rejects(m.applyItem(db,{...item,migration:'other'}),/Unexpected/);
});
