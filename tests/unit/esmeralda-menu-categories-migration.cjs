const {test}=require('node:test');
const assert=require('node:assert/strict');
const modulePromise=import('../../scripts/migrations/esmeralda-menu-categories-2026-12-21.mjs');

async function fixture(){
 const m=await modulePromise,data=new Map(),writes=[];
 const L=[m.LOCATION_ID];
 const cat=(id,categoryName)=>data.set(`categories/${id}`,{categoryName,isActive:true,locationIds:L,sortOrder:1});
 for(const c of m.CATEGORIES)cat(c.id,c.from.categoryName);
 for(const p of m.PRODUCTS)data.set(`products/${p.id}`,{brandId:m.BRAND_ID,locationIds:L,productName:p.productName,categoryId:'x',isActive:true,dineInOnly:false,price:10,...p.from});
 data.set('products/other',{brandId:'other',productName:'Galvanina BIO Lemonade 0,36 l',isActive:true});
 data.set(m.CARD_PATH,{brandId:m.BRAND_ID,locationId:m.LOCATION_ID,revision:4,sections:[
  {id:'smxn621fkew8x',title:{da:'Desserter',en:'Desserts'},productIds:['d1']},
  {id:'smxn627vze1yt',title:{da:'Tilbehør',en:'Sides'},productIds:['fries','parm']},
  {id:'smxn62dv8cxx7',title:{da:'Dyppelse',en:'Dips'},productIds:['mayo','parm'],comboIds:['c1']},
  {id:'sides-20261214',title:{da:'Sides',en:'Sides'},productIds:['nuggets'],comboIds:[]},
  {id:'smxn62nn2f3je',title:{da:'Sodavand',en:'Soft drinks'},productIds:['water','pepsi']}]});
 const ref=path=>({path,collection:c=>({doc:d=>ref(`${path}/${c}/${d}`)}),get:async()=>snap(path)});
 const snap=path=>({exists:data.has(path),data:()=>structuredClone(data.get(path))});
 const where=(c,field,op,values)=>({get:async()=>({docs:[...data].filter(([k,v])=>k.startsWith(`${c}/`)&&k.split('/').length===2&&(op==='in'?values:[values]).includes(v[field])).map(([k])=>({id:k.split('/')[1]}))})});
 const db={collection:c=>({doc:d=>ref(`${c}/${d}`),where:(...a)=>where(c,...a)}),runTransaction:async f=>f({get:async r=>r.path?snap(r.path):r.get(),update:(r,v)=>{writes.push(r.path);data.set(r.path,{...data.get(r.path),...v});}})};
 return {m,data,db,writes};
}

test('merges the categories and card sections, switches Galvanina and ice cream off, sells San Pellegrino and Depanneur online, and is idempotent',async()=>{
 const {m,data,db,writes}=await fixture(),other=structuredClone(data.get('products/other'));
 const items=await m.plan(db);assert.deepEqual(writes,[]);
 assert.equal(items.length,m.CATEGORIES.length+m.PRODUCTS.length+1);
 for(const item of items)await m.applyItem(db,item);
 const c=id=>data.get(`categories/${id}`),p=id=>data.get(`products/${id}`);
 assert.equal(c('0wJG1wPIDV4zGkjueiwd').categoryName,'Tilbehør & dip');assert.equal(c('hmzUpI5ZWzq2eeLYSL2p').categoryName,'Vand & Sodavand');
 assert.equal(c('3wEoIQkuOWSWiWXHwsGO').isActive,false);assert.equal(c('GIibDVJEytD2swXuEGpj').isActive,false);
 assert.equal(p('7d861942-aa99-45a0-a041-b0907adf50dc').categoryId,'0wJG1wPIDV4zGkjueiwd');
 assert.equal(p('esmeralda-v2-combo-dip-pesto-20261030').categoryId,'0wJG1wPIDV4zGkjueiwd');
 assert.equal(p('909b4bbb-d7e1-4e29-84aa-9cb3db895c23').categoryId,'hmzUpI5ZWzq2eeLYSL2p');
 assert.equal(p('f647a3c5-1826-4a1a-8ea8-25b5b768404a').isActive,false);assert.equal(p('esmeralda-italiensk-gelato-2-kugler-20261214').isActive,false);
 assert.equal(p('esmeralda-san-pellegrino-limone-menta-20261214').dineInOnly,false);assert.equal(p('esmeralda-sportivo-20261214').dineInOnly,false);
 assert.equal(p('esmeralda-sportivo-20261214').isActive,true,'only the listed field changes');
 const card=data.get(m.CARD_PATH);
 assert.deepEqual(card.sections.map(s=>[s.id,s.title.da,s.title.en,s.productIds.join()]),[
  ['smxn621fkew8x','Desserter','Desserts','d1'],['smxn627vze1yt','Tilbehør & dip','Sides & dips','fries,parm,mayo,nuggets'],['smxn62nn2f3je','Vand & Sodavand','Water & soft drinks','water,pepsi']]);
 assert.deepEqual(card.sections[1].comboIds,['c1'],'menus on the dip section are kept');assert.equal(card.revision,5);assert.equal(card.updatedBy,'migration:esmeralda-menu-categories-2026-12-21');
 assert.deepEqual(data.get('products/other'),other);
 assert.deepEqual(await m.plan(db),[]);
});

test('refuses a foreign or renamed product, an unexpected card and a change made after the preview',async()=>{
 for(const mutate of [
  (m,d)=>d.get('products/f647a3c5-1826-4a1a-8ea8-25b5b768404a').brandId='other',
  (m,d)=>d.get('products/esmeralda-sportivo-20261214').productName='Something else',
  (m,d)=>d.get('products/909b4bbb-d7e1-4e29-84aa-9cb3db895c23').categoryId='elsewhere',
  (m,d)=>d.get('categories/0wJG1wPIDV4zGkjueiwd').locationIds=['other'],
  (m,d)=>d.get(m.CARD_PATH).sections[2].title.da='Dip',
  (m,d)=>d.delete(m.CARD_PATH),
  (m,d)=>d.set('products/unknown-water',{brandId:m.BRAND_ID,productName:'Danskvand',categoryId:'GIibDVJEytD2swXuEGpj',isActive:true})]){
  const {m,data,db}=await fixture();mutate(m,data);await assert.rejects(m.plan(db));
 }
 const {m,data,db,writes}=await fixture(),items=await m.plan(db);
 data.get(m.CARD_PATH).sections[1].productIds.push('new');
 await assert.rejects(m.applyItem(db,items.at(-1)),/changed since preview/);
 data.get('products/esmeralda-sportivo-20261214').dineInOnly='maybe';
 await assert.rejects(m.applyItem(db,items.find(i=>i.path==='products/esmeralda-sportivo-20261214')));
 assert.deepEqual(writes,[]);
 // A product added to a category after the preview stops that category's switch-off.
 const late=await fixture(),lateItems=await late.m.plan(late.db);
 late.data.set('products/late-water',{brandId:late.m.BRAND_ID,productName:'Danskvand',categoryId:'GIibDVJEytD2swXuEGpj',isActive:true});
 const vand=lateItems.find(i=>i.path==='categories/GIibDVJEytD2swXuEGpj');
 for(const item of lateItems.slice(0,lateItems.indexOf(vand)))await late.m.applyItem(late.db,item);
 await assert.rejects(late.m.applyItem(late.db,vand),/still holds products: late-water/);
 assert.equal(late.data.get('categories/GIibDVJEytD2swXuEGpj').isActive,true);
});
