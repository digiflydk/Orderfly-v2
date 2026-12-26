const {test}=require('node:test');
const assert=require('node:assert/strict');
const modulePromise=import('../../scripts/migrations/esmeralda-menu-card-soft-drinks-2026-12-26.mjs');
const WATER='909b4bbb-d7e1-4e29-84aa-9cb3db895c23',PEPSI='f10a57a7-ecfa-4f70-86b0-b0b435120440',FAXE05='65de460c-6278-421f-8d48-2fcb108f0fe5';

async function fixture(){
 const m=await modulePromise,data=new Map(),writes=[];
 data.set('categories/hmzUpI5ZWzq2eeLYSL2p',{categoryName:'Vand & Sodavand',isActive:true,locationIds:[m.LOCATION_ID]});
 data.set(m.CARD_PATH,{brandId:m.BRAND_ID,locationId:m.LOCATION_ID,revision:7,sections:[
  {id:'smxn621fkew8x',title:{da:'Desserter'},productIds:['d1'],comboIds:[]},
  {id:'smxn62nn2f3je',title:{da:'Vand & Sodavand',en:'Water & soft drinks'},productIds:[PEPSI,FAXE05,WATER],comboIds:[]}]});
 data.set(m.TRANSLATIONS_PATH,{brandId:m.BRAND_ID,locationId:m.LOCATION_ID,entries:[{da:'Vælg smag',en:'Kept by a person'}]});
 const ref=path=>({path,collection:c=>({doc:d=>ref(`${path}/${c}/${d}`)}),get:async()=>snap(path)});
 const snap=path=>({exists:data.has(path),data:()=>structuredClone(data.get(path))});
 const tx={get:async r=>snap(r.path),
  create:(r,v)=>{assert.ok(!data.has(r.path));writes.push(r.path);data.set(r.path,v);},
  update:(r,v)=>{writes.push(r.path);data.set(r.path,{...data.get(r.path),...v});},
  set:(r,v)=>{writes.push(r.path);data.set(r.path,{...data.get(r.path),...v});}};
 const db={collection:c=>({doc:d=>ref(`${c}/${d}`)}),runTransaction:async f=>f(tx)};
 return {m,data,db,writes};
}

test('adds small and large soft drinks with the flavours on the card, takes the bottles off, keeps water, and is idempotent',async()=>{
 const {m,data,db,writes}=await fixture();
 const items=await m.plan(db);assert.deepEqual(writes,[]);assert.equal(items.length,1);
 await m.applyItem(db,items[0]);
 const [small,large,flavours]=m.NEW_PRODUCTS.map(p=>data.get(`products/${p.id}`));
 assert.deepEqual([small.productName,small.price,large.productName,large.price,flavours.price],['Lille sodavand 0,25 l',35,'Stor sodavand 0,5 l',49,0]);
 assert.equal(flavours.description,'Pepsi · Pepsi Max · Faxe Kondi · Faxe Kondi free · Marinda Orange · Marinda Lemon · Dansk vand');
 for(const p of [small,large,flavours]){assert.equal(p.dineInOnly,true);assert.equal(p.brandId,m.BRAND_ID);assert.deepEqual(p.locationIds,[m.LOCATION_ID]);assert.equal(p.isActive,true);}
 const card=data.get(m.CARD_PATH);
 assert.deepEqual(card.sections[1].productIds,[...m.NEW_PRODUCTS.map(p=>p.id),WATER]);
 assert.deepEqual(card.sections[0].productIds,['d1']);assert.equal(card.revision,8);
 const en=Object.fromEntries(data.get(m.TRANSLATIONS_PATH).entries.map(e=>[e.da,e.en]));
 assert.equal(en['Vælg smag'],'Kept by a person');assert.equal(en['Stor sodavand 0,5 l'],'Large soft drink 0.5 l');
 assert.match(en[flavours.description],/Sparkling water$/);
 assert.deepEqual(await m.plan(db),[]);
});

test('refuses a changed section, another brand\'s card, a foreign or partial target and a change after preview',async()=>{
 for(const mutate of [(m,d)=>d.get(m.CARD_PATH).sections[1].title.da='Sodavand',(m,d)=>d.get(m.CARD_PATH).brandId='other',
  (m,d)=>d.set(`products/${m.NEW_PRODUCTS[0].id}`,{brandId:'other'}),(m,d)=>d.set(`products/${m.NEW_PRODUCTS[0].id}`,{brandId:m.BRAND_ID,setupMigration:m.MIGRATION}),
  (m,d)=>d.get('categories/hmzUpI5ZWzq2eeLYSL2p').isActive=false]){
  const {m,data,db}=await fixture();mutate(m,data);await assert.rejects(m.plan(db));
 }
 const {m,data,db,writes}=await fixture(),[item]=await m.plan(db);
 data.get(m.CARD_PATH).sections[1].productIds.push('new');
 await assert.rejects(m.applyItem(db,item),/changed since preview/);
 assert.deepEqual(writes,[]);
});
