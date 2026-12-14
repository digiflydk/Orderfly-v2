const {test}=require('node:test');
const assert=require('node:assert/strict');
const modulePromise=import('../../scripts/migrations/esmeralda-campaign-menus-2026-12-14.mjs');
async function fixture(){
 const m=await modulePromise,data=new Map(),writes=[];
 const scope={brandId:m.BRAND_ID,locationIds:[m.LOCATION_ID],isActive:true};
 data.set(`locations/${m.LOCATION_ID}`,{brandId:m.BRAND_ID,isActive:true});
 // Real categories and topping groups have no brandId.
 for(const id of Object.values(m.CATEGORIES))data.set(`categories/${id}`,{locationIds:[m.LOCATION_ID],isActive:true});
 const all=[...m.PIZZAS,...m.PASTAS,m.CRISPY,m.ESMERALDA_BURGER,...m.STARTERS,m.TIRAMISU,m.FRIES,...m.SODAS,m.ENTRECOTE];
 all.forEach(({id,name,price,category},i)=>data.set(`products/${id}`,{...scope,productName:category==='soda'&&i%2?`${name} 0,33 l`:name,price,priceDelivery:price,categoryId:category?m.CATEGORIES[category]:'dessert',sortOrder:i,toppingGroupIds:[],imageUrl:'https://firebasestorage.googleapis.com/x.jpg'}));
 data.get(`products/${m.ENTRECOTE.id}`).toppingGroupIds=[m.MEAT_GROUP_ID];
 data.set(`topping_groups/${m.MEAT_GROUP_ID}`,{locationIds:[m.LOCATION_ID],groupName:'Tilberedning af kød',minSelection:1,maxSelection:1});
 const snapshot=path=>({exists:data.has(path),data:()=>structuredClone(data.get(path))});
 const db={collection:c=>({doc:id=>({path:`${c}/${id}`,get:async()=>snapshot(`${c}/${id}`)})}),runTransaction:async f=>{
  const staged=[];await f({get:async r=>snapshot(r.path),create:(r,v)=>{assert(!data.has(r.path),`create overwrote ${r.path}`);staged.push([r.path,v]);}});
  for(const [path,value] of staged){writes.push(path);data.set(path,value);} // commit only when the transaction succeeds
 }};
 return {m,data,db,writes};
}
const combo=(m,data,id)=>data.get(`comboMenus/${id}`);

test('preview is read only; apply creates exactly the reviewed products, sauce choice and six menus; rerun plans nothing',async()=>{
 const {m,data,db,writes}=await fixture();const before=structuredClone([...data]);
 const items=await m.plan(db);assert.equal(items.length,1);assert.deepEqual(writes,[]);assert.deepEqual([...data],before);
 assert.deepEqual(items[0].creates.map(c=>c.path),m.TARGET_PATHS);
 await m.applyItem(db,items[0]);assert.deepEqual(writes,m.TARGET_PATHS);
 for(const [path,value] of before)assert.deepEqual(data.get(path),value,`source ${path} unchanged`);
 for(const path of m.TARGET_PATHS){const doc=data.get(path);assert.equal(doc.brandId,m.BRAND_ID);assert.deepEqual(doc.locationIds,[m.LOCATION_ID]);assert.equal(doc.setupMigration,m.MIGRATION);assert.ok(doc.createdAt instanceof Date);}

 const cheese=data.get(`products/${m.IDS.cheeseBurger}`);
 assert.equal(cheese.productName,'Cheese burger');assert.equal(cheese.price,99);assert.equal(cheese.priceDelivery,99);assert.equal(cheese.comboOnly,false);assert.equal(cheese.isActive,true);
 assert.equal(cheese.categoryId,m.CATEGORIES.burger);assert.deepEqual(cheese.toppingGroupIds,[]);assert.equal(cheese.imageUrl,undefined);
 assert.equal(cheese.sortOrder,Math.max(data.get(`products/${m.CRISPY.id}`).sortOrder,data.get(`products/${m.ESMERALDA_BURGER.id}`).sortOrder)+1);
 const steak=data.get(`products/${m.IDS.entrecote200}`);
 assert.equal(steak.comboOnly,true);assert.equal(steak.price,149);assert.equal(steak.categoryId,m.CATEGORIES.steak);
 assert.equal(steak.imageUrl,data.get(`products/${m.ENTRECOTE.id}`).imageUrl);assert.deepEqual(steak.toppingGroupIds,[m.MEAT_GROUP_ID,m.IDS.sauceGroup]);
 const sauce=data.get(`topping_groups/${m.IDS.sauceGroup}`);assert.equal(sauce.minSelection,1);assert.equal(sauce.maxSelection,1);
 assert.deepEqual(m.IDS.sauces.map(([id])=>[data.get(`toppings/${id}`).toppingName,data.get(`toppings/${id}`).price,data.get(`toppings/${id}`).groupId]),[['Champignonsauce',0,m.IDS.sauceGroup],['Pebersauce',0,m.IDS.sauceGroup],['Bearnaise',0,m.IDS.sauceGroup]]);

 const expected={
  [m.IDS.lunchPizza]:{price:70,normal:115,slot:'11:00',dineInOnly:false,groups:[5,7]},
  [m.IDS.lunchBurger]:{price:90,normal:154,slot:'11:00',dineInOnly:false,groups:[2,1,7]},
  [m.IDS.lunchPasta]:{price:90,normal:135,slot:'11:00',dineInOnly:false,groups:[3,7]},
  [m.IDS.pizzaPastaMenu]:{price:149,normal:219,slot:'15:00',dineInOnly:true,groups:[2,17,1]},
  [m.IDS.steakFries]:{price:149,normal:149,slot:'15:00',dineInOnly:false,groups:[1]},
  [m.IDS.steakMenu]:{price:199,normal:253,slot:'15:00',dineInOnly:true,groups:[2,1,1]},
 };
 for(const [id,e] of Object.entries(expected)){
  const c=combo(m,data,id);
  assert.equal(c.pickupPrice,e.price);assert.equal(c.deliveryPrice,undefined);assert.deepEqual(c.orderTypes,['pickup']);assert.equal(c.dineInOnly,e.dineInOnly);
  assert.equal(c.calculatedNormalPricePickup,e.normal);assert.equal(c.priceDifferencePickup,e.normal-e.price);
  assert.equal(c.activeDays.length,7);assert.equal(c.activeTimeSlots[0].start,e.slot);assert.equal(c.activeTimeSlots[0].end,e.slot==='11:00'?'15:00':'23:59');
  assert.deepEqual(c.productGroups.map(g=>g.productIds.length),e.groups);assert.ok(c.productGroups.every(g=>g.minSelection===1&&g.maxSelection===1&&!g.productPriceAdjustments));
  assert.equal(c.isActive,true);assert.equal(c.isTestData,false);assert.deepEqual(c.storefrontVersions,['v1','v2']);assert.ok(c.imageUrl);
  assert.ok(Object.values(c).every(v=>v!==undefined),'Firestore rejects undefined');
 }
 assert.ok(combo(m,data,m.IDS.lunchBurger).productGroups[0].productIds.includes(m.IDS.cheeseBurger));
 assert.equal(combo(m,data,m.IDS.lunchPizza).imageUrl,'/images/esmeralda-v2/combos/frokost-pizza.webp');
 const fs=require('node:fs'),path=require('node:path');
 for(const id of Object.keys(expected)){const url=combo(m,data,id).imageUrl;if(url.startsWith('/'))assert.ok(fs.existsSync(path.join(__dirname,'../../public',url)),url);}

 combo(m,data,m.IDS.lunchPizza).isActive=false;data.get(`products/${m.IDS.cheeseBurger}`).description='Rettet af ejeren';
 assert.deepEqual(await m.plan(db),[]);
});

test('changed, missing or foreign sources fail closed before any write',async()=>{
 for(const mutate of [
  (m,d)=>{d.get(`products/${m.PIZZAS[4].id}`).price=99},
  (m,d)=>{d.get(`products/${m.PASTAS[0].id}`).productName='21. Penne'},
  (m,d)=>{d.get(`products/${m.SODAS[0].id}`).productName='Pepsi 1,5 l'},
  (m,d)=>{d.get(`products/${m.TIRAMISU.id}`).priceDelivery=55},
  (m,d)=>{d.get(`products/${m.STARTERS[0].id}`).brandId='other'},
  (m,d)=>{d.get(`products/${m.FRIES.id}`).isActive=false},
  (m,d)=>{d.get(`products/${m.CRISPY.id}`).categoryId='other'},
  (m,d)=>{d.delete(`products/${m.SODAS[6].id}`)},
  (m,d)=>{d.get(`products/${m.ENTRECOTE.id}`).toppingGroupIds=[]},
  (m,d)=>{d.get(`topping_groups/${m.MEAT_GROUP_ID}`).maxSelection=2},
  (m,d)=>{d.get(`categories/${m.CATEGORIES.steak}`).isActive=false},
  (m,d)=>{d.get(`locations/${m.LOCATION_ID}`).brandId='other'},
 ]){const {m,data,db,writes}=await fixture();mutate(m,data);await assert.rejects(m.plan(db));assert.deepEqual(writes,[]);}
});

test('a target owned by another record or a partial run is never adopted or overwritten',async()=>{
 for(const mutate of [
  (m,d)=>d.set(`comboMenus/${m.IDS.steakMenu}`,{brandId:m.BRAND_ID,comboName:'Andet'}),
  (m,d)=>d.set(`products/${m.IDS.cheeseBurger}`,{brandId:'other',setupMigration:m.MIGRATION}),
  (m,d)=>d.set(`toppings/${m.IDS.sauces[0][0]}`,{brandId:m.BRAND_ID,setupMigration:m.MIGRATION}),
 ]){const {m,data,db,writes}=await fixture();mutate(m,data);await assert.rejects(m.plan(db));assert.deepEqual(writes,[]);}
});

test('apply rejects catalog changes after preview, a target that appeared and a tampered manifest',async()=>{
 for(const mutate of [
  (m,d,item)=>{d.get(`products/${m.PIZZAS[0].id}`).description='changed after review'},
  (m,d,item)=>{d.set(`comboMenus/${m.IDS.lunchPasta}`,{brandId:'other'})},
  (m,d,item)=>{item.creates.find(c=>c.path===`comboMenus/${m.IDS.lunchPizza}`).data.pickupPrice=1},
  (m,d,item)=>{item.creates.find(c=>c.path===`comboMenus/${m.IDS.steakMenu}`).data.dineInOnly=false},
  (m,d,item)=>{item.creates.push({path:'products/other',data:{}})},
  (m,d,item)=>{item.migration='other'},
 ]){const {m,data,db,writes}=await fixture();const [item]=await m.plan(db);mutate(m,data,item);await assert.rejects(m.applyItem(db,item));assert.deepEqual(writes,[]);}
});

test('the logged plan contains no personal data',async()=>{
 const {m,db}=await fixture();const text=JSON.stringify(await m.plan(db));
 assert.doesNotMatch(text,/@|\+45|customer|email|phone|telefon|kunde/i);
});
