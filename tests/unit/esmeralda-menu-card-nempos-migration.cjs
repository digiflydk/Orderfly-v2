const {test}=require('node:test');
const assert=require('node:assert/strict');
const modulePromise=import('../../scripts/migrations/esmeralda-menu-card-nempos-2026-12-14.mjs');
const {menuCardInputSchema}=require('../helpers/load-ts.cjs').loadTs('src/lib/menu-card/schema.ts');
async function fixture(){
 const m=await modulePromise,data=new Map(),writes=[];
 data.set(`locations/${m.LOCATION_ID}`,{brandId:m.BRAND_ID,isActive:true});
 for(const id of Object.values(m.CATEGORIES))data.set(`categories/${id}`,{locationIds:[m.LOCATION_ID],isActive:true});
 for(const {id,name} of m.EXISTING)data.set(`products/${id}`,{brandId:m.BRAND_ID,locationIds:[m.LOCATION_ID],isActive:true,productName:name,price:39});
 const sections=[{id:'smxnqpc0r81zf',title:{da:'Menu´er & tilbud'},productIds:[],comboIds:['combo-a']},
  ...Object.values(m.SECTIONS).map(([id,da])=>({id,title:{da},productIds:[`${id}-dish`],comboIds:[]})),
  {id:'other',title:{da:'Sandwich'},productIds:['sandwich'],comboIds:[]}];
 data.set(m.TRANSLATIONS_PATH,{brandId:m.BRAND_ID,locationId:m.LOCATION_ID,entries:[{da:'Pizza',en:'Pizza'},{da:'Espresso',en:'Espresso (by staff)'}]});
 data.set(m.CARD_PATH,{brandId:m.BRAND_ID,locationId:m.LOCATION_ID,published:true,coverProductId:'smxn5ys25nefk-dish',coverComboId:null,sections,revision:4});
 const snapshot=path=>({exists:data.has(path),data:()=>structuredClone(data.get(path))});
 const node=path=>({path,get:async()=>snapshot(path),collection:c=>({doc:id=>node(`${path}/${c}/${id}`)})});
 const db={collection:c=>({doc:id=>node(`${c}/${id}`)}),runTransaction:async f=>{
  const staged=[];await f({get:async r=>snapshot(r.path),
   create:(r,v)=>{assert(!data.has(r.path),`create overwrote ${r.path}`);staged.push([r.path,v]);},
   update:(r,v)=>{assert(data.has(r.path));staged.push([r.path,{...data.get(r.path),...v}]);},
   set:(r,v,o)=>{assert.deepEqual(o,{merge:true});staged.push([r.path,{...data.get(r.path),...v}]);}});
  for(const [path,value] of staged){writes.push(path);data.set(path,value);} // commit only when the transaction succeeds
 }};
 return {m,data,db,writes};
}

test('preview is read only; apply creates the restaurant-only products and places them on the card; rerun plans nothing',async()=>{
 const {m,data,db,writes}=await fixture();const before=structuredClone([...data]);
 const items=await m.plan(db);assert.equal(items.length,1);assert.deepEqual(writes,[]);assert.deepEqual([...data],before);
 await m.applyItem(db,items[0]);assert.deepEqual(writes,[...m.TARGET_PATHS,m.CARD_PATH,m.TRANSLATIONS_PATH]);
 for(const [path,value] of before)if(path!==m.CARD_PATH&&path!==m.TRANSLATIONS_PATH)assert.deepEqual(data.get(path),value,`source ${path} unchanged`);
 assert.equal(new Set(m.TARGET_PATHS).size,m.NEW_PRODUCTS.length,'ids are unique');
 for(const [i,p] of m.NEW_PRODUCTS.entries()){
  const doc=data.get(m.TARGET_PATHS[i]);assert.match(m.TARGET_PATHS[i].split('/')[1],/^[A-Za-z0-9_-]{1,64}$/);
  assert.equal(doc.productName,p.name);assert.equal(doc.price,p.price);assert.equal(doc.priceDelivery,p.price);assert.equal(doc.categoryId,m.CATEGORIES[p.category]);
  assert.equal(doc.dineInOnly,true);assert.equal(doc.comboOnly,false);assert.equal(doc.isActive,true);assert.equal(doc.brandId,m.BRAND_ID);
  assert.deepEqual(doc.locationIds,[m.LOCATION_ID]);assert.equal(doc.setupMigration,m.MIGRATION);assert.ok(doc.createdAt instanceof Date);
 }
 assert.equal(data.get(`products/${m.productId('Espresso')}`).price,30);assert.equal(data.get(`products/${m.productId('46. Grill Mix')}`).price,459);
 const card=data.get(m.CARD_PATH);assert.equal(card.revision,5);assert.equal(card.updatedBy,`migration:${m.MIGRATION}`);assert.equal(card.published,true);
 assert.ok(menuCardInputSchema.safeParse({published:card.published,coverProductId:card.coverProductId,coverComboId:card.coverComboId,sections:card.sections}).success,'card stays valid');
 assert.deepEqual(card.sections.map(s=>s.title.da),['Menu´er & tilbud','Pizza','Pasta','Forretter','A la Carte','Burgere','Salat','Børnemenu','Desserter','Tilbehør','Sides','Dyppelse','Sodavand','Italiensk sodavand','Mocktails','Juice og øl','Varme drikke','Sandwich']);
 const section=title=>card.sections.find(s=>s.title.da===title).productIds;
 assert.deepEqual(section('Pizza').slice(0,2),['smxn5ys25nefk-dish',m.productId('6. Da Vinci')]);
 assert.deepEqual(section('Burgere'),['smxn600h6zxmc-dish','esmeralda-cheese-burger-20261214',m.productId('42. Esmeralda Kylling burger')]);
 assert.deepEqual(section('Sodavand'),['smxn62nn2f3je-dish','da0e00aa-88d5-4320-8ca5-86235905916f','355a5db7-edb8-4165-a0a6-932b1cc2f43a']);
 assert.equal(section('Italiensk sodavand').length,18);assert.equal(section('Varme drikke').length,8);assert.equal(section('Mocktails').length,5);
 assert.deepEqual(section('Menu´er & tilbud'),[]);assert.deepEqual(card.sections[0].comboIds,['combo-a']);assert.deepEqual(section('Sandwich'),['sandwich']);
 const onCard=card.sections.flatMap(s=>s.productIds);assert.equal(onCard.length,new Set(onCard).size);
 const english=new Map(data.get(m.TRANSLATIONS_PATH).entries.map(e=>[e.da,e.en]));
 assert.equal(english.get('Pizza'),'Pizza');assert.equal(english.get('Espresso'),'Espresso (by staff)','stored English is kept');
 assert.equal(data.get(m.TRANSLATIONS_PATH).entries.length,english.size,'no duplicate entries');
 for(const p of m.NEW_PRODUCTS)for(const text of [p.name,p.description].filter(Boolean))assert.ok(english.has(text),`English for ${text}`);
 for(const {title} of m.NEW_SECTIONS)assert.ok(english.has(title),`English for ${title}`);
 for(const {name} of m.EXISTING.slice(1))assert.ok(english.has(name),`English for ${name}`);
 assert.deepEqual(await m.plan(db),[]);
});

test('English is written even without a translation document, and a foreign one stops the run',async()=>{
 const f=await fixture();f.data.delete(f.m.TRANSLATIONS_PATH);const [item]=await f.m.plan(f.db);await f.m.applyItem(f.db,item);
 assert.equal(f.data.get(f.m.TRANSLATIONS_PATH).entries.length,f.m.ENGLISH.size);assert.equal(f.data.get(f.m.TRANSLATIONS_PATH).brandId,f.m.BRAND_ID);
 const g=await fixture();g.data.get(g.m.TRANSLATIONS_PATH).brandId='other';await assert.rejects(()=>g.m.plan(g.db),/another card/);
 const h=await fixture();const [stale]=await h.m.plan(h.db);h.data.get(h.m.TRANSLATIONS_PATH).entries.push({da:'Te',en:'Tea!'});
 await assert.rejects(()=>h.m.applyItem(h.db,stale),/changed since preview/);assert.deepEqual(h.writes,[]);
});

test('changed sources, a card that already holds a product, foreign or partial targets and a stale preview stop the run without writes',async()=>{
 for(const change of [
  ({m,data})=>{data.get(`products/${m.EXISTING[1].id}`).isActive=false;},
  ({m,data})=>{data.get(`products/${m.EXISTING[0].id}`).comboOnly=true;},
  ({m,data})=>{data.get(`categories/${m.CATEGORIES.drinks}`).locationIds=['other'];},
  ({m,data})=>{data.delete(m.CARD_PATH);},
  ({m,data})=>{data.get(m.CARD_PATH).sections[1].title.da='Pizzaer';},
  ({m,data})=>{data.get(m.CARD_PATH).sections[1].productIds.push(m.EXISTING[4].id);},
  ({m,data})=>{data.get(m.CARD_PATH).sections.push({id:'sides-20261214',title:{da:'Sides'},productIds:[],comboIds:[]});},
  ({m,data})=>{data.set(m.TARGET_PATHS[0],{brandId:m.BRAND_ID,productName:'Other'});},
  ({m,data})=>{data.set(m.TARGET_PATHS[0],{brandId:m.BRAND_ID,setupMigration:m.MIGRATION});},
 ]){
  const f=await fixture();change(f);await assert.rejects(()=>f.m.plan(f.db));assert.deepEqual(f.writes,[]);
 }
 const f=await fixture();const [item]=await f.m.plan(f.db);
 f.data.get(f.m.CARD_PATH).revision=5;await assert.rejects(()=>f.m.applyItem(f.db,item),/changed since preview/);
 const g=await fixture();const [stale]=await g.m.plan(g.db);stale.products[0].price=1;await assert.rejects(()=>g.m.applyItem(g.db,stale),/changed since preview/);
 assert.deepEqual([...f.writes,...g.writes],[]);
});
