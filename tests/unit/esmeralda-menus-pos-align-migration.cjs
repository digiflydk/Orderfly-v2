const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTs}=require('../helpers/load-ts.cjs');
const {comboMenuSchema}=loadTs('src/lib/combo-schema.ts');
const {comboSelectionAdjustments}=loadTs('src/lib/combo-pricing.ts');
const {buildMenuCardView}=loadTs('src/lib/menu-card/pages.ts');
const modulePromise=import('../../scripts/migrations/esmeralda-menus-pos-align-2027-01-02.mjs');
const campaignPromise=import('../../scripts/migrations/esmeralda-campaign-menus-2026-12-14.mjs');
const photoPromise=import('../../scripts/migrations/esmeralda-steak-menu-photo-2026-12-30.mjs');
const SANDWICH='esmeralda-sandwich-menu-20270102',PASTA='esmeralda-pasta-3-retter-20270102',PHOTO='https://example.test/husets.avif',PENNE='https://example.test/penne.avif';

async function fixture(){
 const [m,c,photo]=await Promise.all([modulePromise,campaignPromise,photoPromise]),data=new Map(),writes=[];
 const scope={brandId:m.BRAND_ID,locationIds:[m.LOCATION_ID]};
 const product=(id,productName,price,categoryId='x',extra={})=>data.set(`products/${id}`,{...scope,productName,price,priceDelivery:price,categoryId,isActive:true,isTestData:false,...extra});
 c.SODAS.forEach(s=>product(s.id,`${s.name} 0,33 l`,20,c.CATEGORIES.soda));
 m.DIPS.forEach(d=>product(d.id,d.name,10,d.categoryId));
 product(c.FRIES.id,'Pommes frites',35,c.CATEGORIES.side);
 m.SANDWICHES.forEach((s,i)=>product(s.id,s.name,s.price,s.categoryId,i?{}:{imageUrl:PHOTO}));
 // The campaign's own dishes: the split needs its pizzas and pastas; p1, p2 and pa1 stand for them in the menus below.
 c.PIZZAS.forEach((p,i)=>product(p.id,p.name,i===1?95:79,c.CATEGORIES.pizza));c.PASTAS.forEach(p=>product(p.id,p.name,115,c.CATEGORIES.pasta,{imageUrl:PENNE}));
 const [s1,s2]=c.STARTERS.map(p=>p.id),t=c.TIRAMISU.id,p1=c.PIZZAS[0].id,p2=c.PIZZAS[1].id,pa1=c.PASTAS[0].id;
 [[s1,59],[s2,45],[t,45]].forEach(([id,price])=>product(id,id,price));
 for(const [id,price] of [['cb',99],['cr',99]])product(id,id,price);
 product('e',"Entrecote 200 g",149,'x',{comboOnly:true});
 const g=(id,groupName,productIds)=>({id,groupName,productIds,minSelection:1,maxSelection:1});
 const drink=g('drink','Vælg sodavand 0,33 l',c.SODAS.map(s=>s.id)),starter=g('starter','Vælg forret',[s1,s2]),dessert=g('dessert','Dessert',[t]),steak=g('steak','Steak',['e']);
 const combo=(id,comboName,description,pickupPrice,productGroups,normal,extra={})=>data.set(`comboMenus/${id}`,{...scope,comboName,description,pickupPrice,productGroups,
  calculatedNormalPricePickup:normal,calculatedNormalPriceDelivery:normal,priceDifferencePickup:normal-pickupPrice,orderTypes:['pickup'],activeDays:[],activeTimeSlots:[{start:'11:00',end:'15:00'}],
  isActive:true,isTestData:false,setupMigration:c.MIGRATION,imageUrl:'/images/esmeralda-v2/combos/x.webp',...extra});
 combo(c.IDS.lunchPizza,'Frokost: Pizza + sodavand','Pizza',70,[g('pizza','Vælg pizza',[p1,p2]),drink],115);
 combo(c.IDS.lunchBurger,'Frokost: Burgermenu','Burger',90,[g('burger','Vælg burger',['cb','cr']),g('fries','Pommes frites',[c.FRIES.id]),drink],154);
 combo(c.IDS.lunchPasta,'Frokost: Pasta + sodavand','Pasta',90,[g('pasta','Vælg pasta',c.PASTAS.map(p=>p.id)),drink],135);
 combo(c.IDS.pizzaPastaMenu,'Pizza & pasta-menu – 3 retter','Forret, pizza eller pasta og hjemmelavet tiramisu. Kun i restauranten.',149,[starter,g('main','Vælg pizza eller pasta',[...c.PIZZAS,...c.PASTAS].map(p=>p.id)),dessert],219,{dineInOnly:true,activeTimeSlots:[{start:'15:00',end:'23:59'}],storefrontVersions:['v1','v2']});
 combo(c.IDS.steakMenu,'Steak-menu – 3 retter',photo.NEW.description,199,[starter,steak,dessert],253,{dineInOnly:true});
 combo(c.IDS.steakFries,'Steak & fries','200 g entrecote med pommes frites og sauce (champignon, peber eller bearnaise).',149,[steak],149);
 data.set(m.CARD_PATH,{brandId:m.BRAND_ID,locationId:m.LOCATION_ID,published:true,revision:3,coverProductId:null,coverComboId:null,sections:[
  {id:'menus',title:{da:'Menu´er & tilbud'},productIds:[],comboIds:[c.IDS.lunchPizza,c.IDS.lunchBurger,c.IDS.lunchPasta,c.IDS.pizzaPastaMenu,c.IDS.steakMenu,c.IDS.steakFries]},
  {id:'pizza',title:{da:'Pizza'},productIds:[p1],comboIds:[]}]});
 data.set(m.TRANSLATIONS_PATH,{brandId:m.BRAND_ID,locationId:m.LOCATION_ID,entries:[{da:'Vælg dip',en:'Kept by a person'}]});
 const ref=path=>({path,collection:x=>({doc:d=>ref(`${path}/${x}/${d}`)}),get:async()=>snap(path)});
 const snap=path=>({exists:data.has(path),data:()=>structuredClone(data.get(path))});
 const tx={get:async r=>snap(r.path),
  create:(r,v)=>{assert.ok(!data.has(r.path));writes.push(r.path);data.set(r.path,v);},
  update:(r,v)=>{assert.ok(data.has(r.path));writes.push(r.path);data.set(r.path,{...data.get(r.path),...v});},
  set:(r,v)=>{writes.push(r.path);data.set(r.path,{...data.get(r.path),...v});}};
 const db={collection:x=>({doc:d=>ref(`${x}/${d}`)}),runTransaction:async f=>f(tx)};
 return {m,c,data,db,writes,combo:id=>data.get(`comboMenus/${id}`),p1,p2,pa1};
}
const FOUR=['Pepsi','Pepsi Max','Faxe Kondi','Faxe Kondi free'];

test('aligns the menus with nemPOS, adds the sandwich menu after the burger menu with English, and is idempotent',async()=>{
 const {m,c,data,db,writes,combo}=await fixture();
 const items=await m.plan(db);assert.deepEqual(writes,[]);assert.equal(items.length,1);
 assert.doesNotMatch(JSON.stringify(items),/@|phone|email/i);
 await m.applyItem(db,items[0]);
 for(const id of [c.IDS.lunchPizza,c.IDS.lunchBurger,c.IDS.lunchPasta]){
  const d=combo(id).productGroups.find(g=>g.id==='drink');
  assert.deepEqual(d.productIds.map(p=>data.get(`products/${p}`).productName),FOUR.map(n=>`${n} 0,33 l`));
  assert.deepEqual([d.minSelection,d.maxSelection],[1,1]);
 }
 assert.deepEqual(combo(c.IDS.lunchBurger).productGroups.map(g=>g.id),['burger','fries','drink']);
 const groups=id=>combo(id).productGroups.map(g=>g.id);
 assert.deepEqual(groups(c.IDS.pizzaPastaMenu),['starter','main','dip','dessert']);
 assert.deepEqual(groups(c.IDS.steakMenu),['starter','steak','dip','dessert']);
 assert.deepEqual(groups(c.IDS.steakFries),['steak','dip']);
 const dip=combo(c.IDS.steakFries).productGroups[1];
 assert.deepEqual([dip.groupName,dip.minSelection,dip.maxSelection,dip.productIds.map(p=>data.get(`products/${p}`).productName)],['Vælg dip',0,1,['Mayo','Chili mayo','Remoulade','Ketchup']]);
 assert.equal(combo(c.IDS.steakMenu).comboName,'Steak & Fries 3 retters');
 assert.match(combo(c.IDS.steakMenu).description,/pommes frites, dip og sauce/);
 assert.match(combo(c.IDS.steakFries).description,/pommes frites, dip og sauce/);
 assert.deepEqual([combo(c.IDS.pizzaPastaMenu).comboName,combo(c.IDS.pizzaPastaMenu).description],['Pizza 3 retters','Forret, pizza med dip og hjemmelavet tiramisu. Kun i restauranten.']);
 // Split as in nemPOS: the campaign menu keeps the pizzas, the new Pasta 3 retters takes the pastas with the same price, times, starter, dessert and dip.
 assert.deepEqual(combo(c.IDS.pizzaPastaMenu).productGroups[1],{id:'main',groupName:'Vælg pizza',productIds:c.PIZZAS.map(p=>p.id),minSelection:1,maxSelection:1});
 const pasta=combo(PASTA),pp=combo(c.IDS.pizzaPastaMenu);
 assert.deepEqual([pasta.comboName,pasta.pickupPrice,pasta.dineInOnly,pasta.orderTypes,pasta.activeTimeSlots,pasta.storefrontVersions,pasta.imageUrl,pasta.setupMigration,pasta.isActive],
  ['Pasta 3 retters',149,true,['pickup'],[{start:'15:00',end:'23:59'}],['v1','v2'],PENNE,m.MIGRATION,true]);
 assert.deepEqual(pasta.productGroups.map(g=>[g.id,g.productIds]),[['starter',pp.productGroups[0].productIds],['main',c.PASTAS.map(p=>p.id)],['dip',m.DIPS.map(d=>d.id)],['dessert',pp.productGroups[3].productIds]]);
 assert.match(pasta.description,/med eller uden parmesan/);
 // The optional dip and the same-priced sodas leave the normal price unchanged; prices and other fields are kept.
 // The pizza menu's dearest main is now a 95 kr. pizza: 59 + 95 + 45.
 assert.deepEqual([199,253,149,115],[c.IDS.pizzaPastaMenu,c.IDS.steakMenu,c.IDS.steakFries,c.IDS.lunchPizza].map(id=>combo(id).calculatedNormalPricePickup));
 assert.deepEqual([combo(c.IDS.steakMenu).pickupPrice,combo(c.IDS.steakMenu).priceDifferencePickup,combo(c.IDS.steakMenu).dineInOnly],[199,54,true]);
 const s=combo(SANDWICH);
 assert.deepEqual([s.comboName,s.pickupPrice,s.dineInOnly,s.orderTypes,s.activeDays.length,s.activeTimeSlots,s.imageUrl,s.setupMigration,s.isActive],['Sandwich menu',120,true,['pickup'],7,[],PHOTO,m.MIGRATION,true]);
 assert.deepEqual(s.productGroups.map(g=>[g.id,g.minSelection,g.maxSelection]),[['sandwich',1,1],['fries',1,1],['dip',0,1],['drink',1,1]]);
 assert.equal('calculatedNormalPricePickup' in s,false);
 // Each sandwich costs its normal price + 35 kr.: 85 + 35 = 120 and 90 + 35 = 125.
 const price=id=>s.pickupPrice+comboSelectionAdjustments(s,[{groupId:'sandwich',products:[{id}]},{groupId:'drink',products:[{id:s.productGroups[3].productIds[0]}]}]);
 assert.deepEqual(m.SANDWICHES.map(p=>price(p.id)-p.price),[35,35]);
 for(const id of [SANDWICH,PASTA,c.IDS.steakMenu,c.IDS.pizzaPastaMenu,c.IDS.lunchPizza])assert.ok(comboMenuSchema.safeParse(combo(id)).success,id);
 const card=data.get(m.CARD_PATH);
 assert.deepEqual(card.sections[0].comboIds,[c.IDS.lunchPizza,c.IDS.lunchBurger,SANDWICH,c.IDS.lunchPasta,c.IDS.pizzaPastaMenu,PASTA,c.IDS.steakMenu,c.IDS.steakFries]);
 assert.deepEqual(card.sections[1],{id:'pizza',title:{da:'Pizza'},productIds:[c.PIZZAS[0].id],comboIds:[]});
 assert.equal(card.revision,4);assert.equal(card.updatedBy,`migration:${m.MIGRATION}`);
 const en=Object.fromEntries(data.get(m.TRANSLATIONS_PATH).entries.map(e=>[e.da,e.en]));
 assert.equal(en['Vælg dip'],'Kept by a person');assert.equal(en['Steak & Fries 3 retters'],'Steak & Fries 3 courses');
 assert.equal(en['Sandwich menu'],'Sandwich menu');assert.deepEqual([en['Pizza 3 retters'],en['Pasta 3 retters'],en['Vælg pizza'],en['Vælg pasta']],['Pizza 3 courses','Pasta 3 courses','Choose a pizza','Choose a pasta']);assert.match(en[pasta.description],/with or without Parmesan/);assert.match(en[s.description],/^House sandwich \(120 kr\.\) or chicken and bacon \(125 kr\.\)/);
 // The card shows only the menu price, so the text names the chicken and bacon price (+5 kr.).
 assert.match(s.description,/kylling og bacon \(125 kr\.\)/);
 // The guest card shows the sandwich menu after the burger menu, with its choices, in English too.
 const products=[...data].filter(([p])=>p.startsWith('products/')).map(([p,v])=>({id:p.split('/')[1],...v}));
 const combos=[...data].filter(([p])=>p.startsWith('comboMenus/')).map(([p,v])=>({id:p.split('/')[1],...v}));
 const view=buildMenuCardView({...card,locationId:m.LOCATION_ID},products,[],'en',{isV2:false,auto:en,combos});
 const dishes=view.sections[0].dishes;
 assert.deepEqual(dishes.map(d=>d.name).slice(1,3),['Frokost: Burgermenu','Sandwich menu']);
 assert.equal(dishes[2].price,120);assert.ok(dishes[2].contents.some(line=>line.startsWith('Kept by a person: Mayo')));
 assert.equal(dishes.find(d=>d.id===`combo:${c.IDS.steakMenu}`).name,'Steak & Fries 3 courses');
 assert.deepEqual(dishes.slice(4,6).map(d=>[d.name,d.price]),[['Pizza 3 courses',149],['Pasta 3 courses',149]]);
 assert.deepEqual(await m.plan(db),[]);
});

test('finishes a menu an admin already changed to the target and keeps a later edit after the run',async()=>{
 const {m,c,data,db,combo}=await fixture();
 Object.assign(combo(c.IDS.steakMenu),{comboName:'Steak & Fries 3 retters'});
 const fries=combo(c.IDS.steakFries);fries.productGroups.push({id:'dip',groupName:'Vælg dip',productIds:m.DIPS.map(d=>d.id),minSelection:0,maxSelection:1});
 delete combo(c.IDS.lunchPasta).calculatedNormalPricePickup;
 const [item]=await m.plan(db);
 assert.equal(item.menus.find(x=>x.path.endsWith(c.IDS.steakMenu)).update.comboName,undefined);
 assert.equal(item.menus.find(x=>x.path.endsWith(c.IDS.steakFries)).update.productGroups,undefined);
 assert.equal('calculatedNormalPricePickup' in item.menus.find(x=>x.path.endsWith(c.IDS.lunchPasta)).update,false);
 await m.applyItem(db,item);
 assert.deepEqual(combo(c.IDS.steakFries).productGroups.map(g=>g.id),['steak','dip']);
 combo(c.IDS.steakMenu).description='Edited later in admin';combo(SANDWICH).comboName='Sandwichmenu';combo(PASTA).pickupPrice=159;
 data.get(m.CARD_PATH).sections[0].comboIds=[c.IDS.lunchBurger];
 assert.deepEqual(await m.plan(db),[]);
});

test('refuses other brands, test data, edited menus, changed products, a misplaced card and a foreign target',async()=>{
 const product=(m,id)=>`products/${id}`;
 for(const mutate of [
  (m,c,d,k)=>k(c.IDS.lunchPizza).brandId='other',(m,c,d,k)=>k(c.IDS.steakMenu).isTestData=true,(m,c,d,k)=>k(c.IDS.steakFries).locationIds=['other'],
  (m,c,d,k)=>k(c.IDS.lunchBurger).setupMigration='other',(m,c,d,k)=>d.delete(`comboMenus/${c.IDS.lunchPasta}`),
  (m,c,d,k)=>k(c.IDS.steakMenu).comboName='Steak menu',(m,c,d,k)=>k(c.IDS.steakFries).description='Edited',
  (m,c,d,k)=>k(c.IDS.lunchPizza).productGroups[1].productIds.pop(),(m,c,d,k)=>k(c.IDS.lunchPizza).productGroups[1].minSelection=0,
  (m,c,d,k)=>k(c.IDS.pizzaPastaMenu).productGroups.push({id:'dip',groupName:'Dip',productIds:[c.PIZZAS[0].id],minSelection:0,maxSelection:1}),
  (m,c,d,k)=>k(c.IDS.steakFries).productGroups[0].id='other',
  (m,c,d,k)=>d.get(product(m,m.SANDWICHES[1].id)).price=95,(m,c,d,k)=>d.get(product(m,m.DIPS[0].id)).isActive=false,
  (m,c,d,k)=>d.get(product(m,m.DIPS[1].id)).productName='Chilimayo',(m,c,d,k)=>d.get(product(m,m.DRINKS[0].id)).brandId='other',
  (m,c,d,k)=>d.get(product(m,c.FRIES.id)).categoryId='other',(m,c,d,k)=>d.delete(`products/${c.PASTAS[2].id}`),(m,c,d,k)=>k(c.IDS.pizzaPastaMenu).productGroups[1].productIds.pop(),
  (m,c,d,k)=>d.get(m.CARD_PATH).sections[0].comboIds=d.get(m.CARD_PATH).sections[0].comboIds.filter(id=>id!==c.IDS.pizzaPastaMenu),
  (m,c,d,k)=>d.set(`comboMenus/${PASTA}`,{brandId:m.BRAND_ID,setupMigration:m.MIGRATION}),(m,c,d,k)=>d.set(`comboMenus/${PASTA}`,{brandId:m.BRAND_ID,setupMigration:'other'}),
  (m,c,d,k)=>d.get(m.CARD_PATH).sections[0].comboIds=[],(m,c,d,k)=>d.get(m.CARD_PATH).sections[1].comboIds=[c.IDS.lunchBurger],
  (m,c,d,k)=>d.get(m.CARD_PATH).sections[1].comboIds=[SANDWICH],(m,c,d,k)=>d.get(m.CARD_PATH).brandId='other',
  (m,c,d,k)=>d.get(m.TRANSLATIONS_PATH).locationId='other',(m,c,d,k)=>d.set(`comboMenus/${SANDWICH}`,{brandId:m.BRAND_ID,setupMigration:'other'}),
 ]){
  const {m,c,data,db,combo}=await fixture();mutate(m,c,data,combo);await assert.rejects(m.plan(db));
 }
});

test('refuses a change after preview, a tampered item and another migration without writing',async()=>{
 for(const mutate of [(m,c,d,k)=>k(c.IDS.lunchPizza).pickupPrice=75,(m,c,d,k)=>d.get(`products/${c.PIZZAS[1].id}`).price=99,(m,c,d,k)=>d.get(m.TRANSLATIONS_PATH).entries.push({da:'x',en:'y'}),
  (m,c,d,k)=>{d.get(m.CARD_PATH).revision=9;},(m,c,d,k)=>d.set(`comboMenus/${SANDWICH}`,{brandId:m.BRAND_ID,setupMigration:m.MIGRATION}),
  (m,c,d,k)=>[SANDWICH,PASTA].forEach(id=>d.set(`comboMenus/${id}`,{brandId:m.BRAND_ID,setupMigration:m.MIGRATION}))]){
  const {m,c,data,db,writes,combo}=await fixture(),[item]=await m.plan(db);mutate(m,c,data,combo);
  await assert.rejects(m.applyItem(db,item),/changed since preview|appeared after preview|Only some of the new menus/);assert.deepEqual(writes,[]);
 }
 const {m,db,writes}=await fixture(),[item]=await m.plan(db);
 await assert.rejects(m.applyItem(db,{...item,create:{...item.create,[m.PASTA_MENU_PATH]:{...item.create[m.PASTA_MENU_PATH],pickupPrice:1}}}),/changed since preview/);
 await assert.rejects(m.applyItem(db,{...item,migration:'other'}),/Unexpected/);
 assert.deepEqual(writes,[]);
});
