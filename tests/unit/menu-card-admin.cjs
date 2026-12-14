const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTs}=require('../helpers/load-ts.cjs');

const VIEW='orderfly.menu_cards:view',EDIT='orderfly.menu_cards:edit',QR='orderfly.qr_codes:create';
class AuthorityError extends Error{constructor(code,status=403){super(code);this.status=status;}}

function seed(){
 return new Map(Object.entries({
  'brands/b1':{name:'Esmeralda',slug:'esmeralda'},'brands/b2':{name:'Andet',slug:'andet'},
  'locations/l1':{brandId:'b1',name:'Amager',slug:'amager',isActive:true},
  'locations/l2':{brandId:'b1',name:'Lukket',slug:'lukket',isActive:false},
  'locations/l3':{brandId:'b1',name:'Østerbro',slug:'osterbro',isActive:true},
  'locations/x1':{brandId:'b2',name:'Fremmed',slug:'fremmed',isActive:true},
  'products/p1':{brandId:'b1',productName:'Margherita',description:'Tomat og ost',price:95,isActive:true,locationIds:['l1'],categoryId:'pizza',sortOrder:2,imageUrl:'https://img/p1.jpg'},
  'products/p2':{brandId:'b1',productName:'Cola',description:'',price:30,isActive:true,locationIds:[],categoryId:'drinks',sortOrder:1,priceMenuCard:25,translations:{en:{productName:'Coke'}}},
  'products/p3':{brandId:'b1',productName:'Gammel ret',price:50,isActive:false,locationIds:['l1'],categoryId:'pizza'},
  'products/p4':{brandId:'b1',productName:'Kun Østerbro',price:50,isActive:true,locationIds:['l3'],categoryId:'pizza'},
  'products/p5':{brandId:'b1',productName:'QA-1-1 Product TEST',price:1,isActive:true,locationIds:['l1']},
  'products/f1':{brandId:'b2',productName:'Fremmed ret',price:50,isActive:true,locationIds:['l1']},
  'categories/pizza':{categoryName:'Pizza',isActive:true,locationIds:['l1'],sortOrder:1},
  'categories/drinks':{categoryName:'Drikkevarer',isActive:true,locationIds:['l1'],brandId:'b1',sortOrder:0},
  'categories/old':{categoryName:'Gammel',isActive:false,locationIds:['l1']},
  'categories/foreign':{categoryName:'Fremmed',isActive:true,locationIds:['l1'],brandId:'b2'},
 }));
}

// Deep copy that keeps Firestore-like timestamps (objects with toDate) as they are.
const clone=value=>!value||typeof value!=='object'||typeof value.toDate==='function'?value:Array.isArray(value)?value.map(clone):Object.fromEntries(Object.entries(value).map(([key,item])=>[key,clone(item)]));

function fixture({grants={[VIEW]:{b1:['l1','l2','l3']},[EDIT]:{b1:['l1','l2','l3']},[QR]:{b1:['l1']}},batch=2,gemini=items=>items.map(item=>({id:item.id,productName:item.productName&&`EN ${item.productName}`,description:item.description&&`EN ${item.description}`}))}={}){
 const store=seed(),writes=[],batches=[];let transactions=0;
 const snap=(path)=>({id:path.split('/').pop(),exists:store.has(path),data:()=>store.get(path)&&clone(store.get(path))});
 const ref=path=>({path,get:async()=>snap(path)});
 const query=(name,filters=[])=>({
  where:(field,op,value)=>query(name,[...filters,[field,op,value]]),
  get:async()=>({docs:[...store.keys()].filter(path=>path.startsWith(name+'/')&&path.split('/').length===2).map(snap).filter(doc=>filters.every(([field,op,value])=>op==='=='?doc.data()[field]===value:(doc.data()[field]||[]).includes(value)))}),
 });
 const db={
  doc:ref,
  getAll:async(...refs)=>Promise.all(refs.map(r=>r.get())),
  collection:name=>({doc:id=>ref(`${name}/${id}`),...query(name)}),
  runTransaction:async fn=>{transactions++;const staged=[];const result=await fn({get:r=>r.get(),set:(r,data,options)=>staged.push([options?.merge?'merge':'set',r.path,data])});
   for(const [kind,path,data] of staged){writes.push([kind,path,data]);store.set(path,kind==='set'?data:{...store.get(path),...data});}return result;},
 };
 const can=(permission,brandId,locationIds)=>{const grant=grants[permission]?.[brandId];return grant!==undefined&&(grant===null||locationIds!==null&&locationIds.every(id=>grant.includes(id)));};
 const admin=loadTs('src/lib/menu-card/admin.ts',{
  'server-only':{},'@/lib/firebase-admin':{getAdminDb:()=>db},'@/lib/access/authority':{AuthorityError},
  'firebase-admin/firestore':{FieldValue:{serverTimestamp:()=>'SERVER_TIME',delete:()=>'DELETE_FIELD'}},
  '@/lib/access/orderfly-session':{
   requireOrderflyAccess:async(brandId,locationIds,permission)=>{if(!can(permission,brandId,locationIds))throw new AuthorityError('forbidden');},
   orderflySession:async()=>({actorId:'actor-1'}),verifiedOrderflyIdentity:async()=>({provider:'opsfly',subject:'actor-1'}),
  },
  '@/lib/access/native-catalog':{nativeCatalog:async permission=>{
   if(!grants[permission])throw new AuthorityError('forbidden');
   const brands=Object.keys(grants[permission]).map(id=>({id,name:store.get(`brands/${id}`).name,status:'active'}));
   const locations=[...store.keys()].filter(key=>key.startsWith('locations/')).map(key=>({id:key.split('/')[1],...store.get(key)}))
    .filter(row=>grants[permission][row.brandId]!==undefined&&(grants[permission][row.brandId]===null||grants[permission][row.brandId].includes(row.id)))
    .map(row=>({id:row.id,name:row.name,brandId:row.brandId,isActive:row.isActive===true}));
   return {brands,locations};
  }},
  '@/lib/server/public-allergens':{getPublicAllergens:async()=>[{id:'a1',allergenName:'Gluten',isActive:true},{id:'a2',allergenName:'Mælk',isActive:true,translations:{en:{allergenName:'Milk'}}}]},
  '@/ai/flows/translate-menu-text':{MAX_TRANSLATION_BATCH:batch,suggestMenuTranslations:async items=>{batches.push(items);return gemini(items);}},
 });
 return {admin,store,writes,batches,transactions:()=>transactions};
}
const card=(productIds,extra={})=>({published:true,coverProductId:null,sections:[{id:'pizza',title:{da:'Pizza',en:'Pizza'},productIds}],...extra});
// Combo Deals (comboMenus) and a combo-only component, added per test so the base catalogue stays as it is.
const combo=(extra={})=>({brandId:'b1',locationIds:['l1'],comboName:'Pizzamenu',description:'Pizza og sodavand',pickupPrice:149,deliveryPrice:194,isActive:true,activeDays:[],activeTimeSlots:[],
 productGroups:[{id:'g1',groupName:'Vælg pizza',productIds:['p1','k1']},{id:'g2',groupName:'Vælg sodavand',productIds:['p2']}],...extra});
function withCombos(f){
 f.store.set('products/k1',{brandId:'b1',productName:'Hawaii',price:105,isActive:true,comboOnly:true,locationIds:['l1'],categoryId:'pizza'});
 f.store.set('products/fk',{brandId:'b2',productName:'Fremmed komponent',price:1,isActive:true});
 for(const [id,data] of Object.entries({
  m1:combo({imageUrl:'https://img/m1.jpg'}),
  m2:combo({comboName:'Frokostmenu',pickupPrice:89,endDate:{toDate:()=>new Date('2020-01-01T00:00:00Z')}}),
  m3:combo({comboName:'Østerbro-menu',locationIds:['l3']}),
  m4:combo({comboName:'Alle afdelinger',locationIds:[]}),
  mx:combo({brandId:'b2',comboName:'Fremmed menu',productGroups:[{id:'g',groupName:'Fremmed',productIds:['fk']}]}),
 }))f.store.set(`comboMenus/${id}`,data);
 return f;
}
const save=(f,input)=>f.admin.saveMenuCard({brandId:'b1',locationId:'l1',revision:0,card:card(['p1']),...input});
const rejectsWith=(promise,code)=>assert.rejects(promise,error=>error.code===code);

test('editor read requires view on the exact brand and location and reports capabilities',async()=>{
 const f=fixture({grants:{[VIEW]:{b1:['l1']}}});
 const editor=await f.admin.readMenuCardEditor({brandId:'b1',locationId:'l1'});
 assert.deepEqual([editor.canEdit,editor.canCreateQr],[false,false]);
 assert.equal(editor.card,null);assert.equal(editor.locationName,'Amager');
 assert.equal(editor.publicUrl,'https://esmeralda.orderfly.dk/menukort/amager');
 assert.equal(editor.previewPath,'/esmeralda/menukort/amager?preview=1');
 assert.deepEqual(editor.products.map(p=>[p.id,p.visible]),[['p2',true],['p1',true],['p3',false]],'other locations, other brands and test data are excluded; sorted by sortOrder');
 assert.deepEqual(editor.categories,[{id:'drinks',name:'Drikkevarer'},{id:'pizza',name:'Pizza'}]);
 for(const scope of [{brandId:'b1',locationId:'l3'},{brandId:'b2',locationId:'x1'},{brandId:'b2',locationId:'l1'}])
  await assert.rejects(f.admin.readMenuCardEditor(scope),AuthorityError);
 await rejectsWith(f.admin.readMenuCardEditor({brandId:'b1/x',locationId:'l1'}),'invalid_input');
});

test('saving requires edit; view alone and other brands or locations are rejected without writes',async()=>{
 const viewer=fixture({grants:{[VIEW]:{b1:null}}});
 await assert.rejects(save(viewer),AuthorityError);
 const f=fixture({grants:{[VIEW]:{b1:null},[EDIT]:{b1:['l1']}}});
 await assert.rejects(save(f,{locationId:'l3',card:card(['p4'])}),AuthorityError);
 await assert.rejects(save(f,{brandId:'b2',locationId:'x1',card:card([])}),AuthorityError);
 assert.equal(viewer.writes.length+f.writes.length,0);
});

test('every product and the cover must exist, belong to the brand and be sold at the location',async()=>{
 const f=fixture();
 for(const value of [card(['f1']),card(['p4']),card(['missing']),card(['p1'],{coverProductId:'f1'})])
  await rejectsWith(save(f,{card:value}),'invalid_product');
 await rejectsWith(save(f,{card:{...card(['p1']),sections:[{id:'a',title:{da:'A'},productIds:['p1']},{id:'b',title:{da:'B'},productIds:['p1']}]}}),'invalid_input');
 assert.equal(f.writes.length,0);
 // Brand-wide products count as sold everywhere; inactive dishes may stay on the stored card.
 await save(f,{card:card(['p1','p2','p3'],{coverProductId:'p2'})});
 assert.deepEqual(f.writes.filter(([,path])=>!path.includes('menuCardTranslations')).map(([kind,path])=>[kind,path]),[['set','brands/b1/menuCards/l1']]);
});

test('the editor offers the brand\'s menus that name the location, with pickup price, image and visibility',async()=>{
 const f=withCombos(fixture());
 f.store.set('comboMenus/m5',combo({comboName:'Udsolgt menu',productGroups:[{id:'g',groupName:'Vælg',productIds:['missing']}]}));
 const editor=await f.admin.readMenuCardEditor({brandId:'b1',locationId:'l1'});
 assert.deepEqual(editor.combos,[
  {id:'m2',name:'Frokostmenu',price:89,imageUrl:null,visible:false},
  {id:'m1',name:'Pizzamenu',price:149,imageUrl:'https://img/m1.jpg',visible:true},
  {id:'m5',name:'Udsolgt menu',price:149,imageUrl:null,visible:false},
 ],'other brands, other locations and menus without an explicit location are not offered; an expired menu and a menu with a dish not sold here are not visible');
});

test('every menu and a menu cover must exist, belong to the brand and name the location; a menu stands once on the card',async()=>{
 const f=withCombos(fixture());
 const menus=(comboIds,extra={})=>({...card(['p1'],extra),sections:[{id:'menuer',title:{da:'Menuer'},productIds:['p1'],comboIds}]});
 for(const value of [menus(['mx']),menus(['m3']),menus(['m4']),menus(['missing']),menus([],{coverComboId:'mx'})])
  await rejectsWith(save(f,{card:value}),'invalid_combo');
 await assert.rejects(save(f,{card:menus(['mx'])}),error=>error.message==='En valgt menu findes ikke længere eller sælges ikke i denne afdeling. Genindlæs menukortet.');
 for(const value of [
  {...card(['p1']),sections:[{id:'a',title:{da:'A'},productIds:[],comboIds:['m1']},{id:'b',title:{da:'B'},productIds:[],comboIds:['m1']}]},
  menus(['m1','m1']),
  menus(['m1'],{coverProductId:'p1',coverComboId:'m1'}),
 ])await rejectsWith(save(f,{card:value}),'invalid_input');
 assert.equal(f.writes.length,0,'nothing is saved');
 // An expired menu may stay on the stored card (it is hidden for guests).
 const saved=await save(f,{card:menus(['m1','m2'],{coverComboId:'m1'})});
 assert.deepEqual([saved.coverComboId,saved.sections[0].comboIds],['m1',['m1','m2']]);
 assert.deepEqual(f.store.get('brands/b1/menuCards/l1').sections[0].comboIds,['m1','m2']);
 const editor=await f.admin.readMenuCardEditor({brandId:'b1',locationId:'l1'});
 assert.deepEqual([editor.card.coverComboId,editor.card.sections[0].comboIds],['m1',['m1','m2']]);
});

test('saving translates a menu\'s name, description, group names and components that are not on the card',async()=>{
 const f=withCombos(fixture());
 const value={...card([]),sections:[{id:'menuer',title:{da:'Menuer',en:'Menus'},productIds:[],comboIds:['m1']}]};
 // Another brand's product is never read in as a component: the menu is then incomplete and hidden, as in the storefront.
 f.store.get('comboMenus/m1').productGroups.push({id:'g3',groupName:'Fremmed',productIds:['fk']});
 assert.equal((await save(f,{card:value})).translated,true);
 assert.equal(f.batches.length,0);
 f.store.get('comboMenus/m1').productGroups.pop();
 assert.equal((await save(f,{revision:1,card:value})).translated,true);
 assert.deepEqual(f.batches.flat().map(item=>item.productName||item.description).sort(),['Hawaii','Margherita','Pizza og sodavand','Pizzamenu','Vælg pizza','Vælg sodavand'],'Cola has English');
});

test('an inactive location cannot be read or saved',async()=>{
 const f=fixture();
 await rejectsWith(f.admin.readMenuCardEditor({brandId:'b1',locationId:'l2'}),'location_inactive');
 await rejectsWith(save(f,{locationId:'l2',card:card([])}),'location_inactive');
 assert.equal(f.writes.length,0);
});

test('saving stores ownership and audit fields and detects a concurrent save',async()=>{
 const f=fixture();
 assert.equal((await save(f)).revision,1);
 assert.deepEqual(f.store.get('brands/b1/menuCards/l1'),{published:true,coverProductId:null,coverComboId:null,sections:[{id:'pizza',title:{da:'Pizza',en:'Pizza'},productIds:['p1'],comboIds:[]}],brandId:'b1',locationId:'l1',revision:1,updatedAt:'SERVER_TIME',updatedBy:'actor-1'});
 const stale=save(f,{card:card(['p2'])});
 await assert.rejects(stale,error=>error.code==='conflict'&&error.status===409&&/ændret af en anden/.test(error.message));
 assert.deepEqual(f.store.get('brands/b1/menuCards/l1').sections[0].productIds,['p1']);
 assert.equal((await save(f,{revision:1,card:card(['p2'])})).revision,2);
 const editor=await f.admin.readMenuCardEditor({brandId:'b1',locationId:'l1'});
 assert.equal(editor.card.revision,2);assert.deepEqual(editor.card.sections[0].productIds,['p2']);
});

test('saving translates every text the card shows without English and keeps person-written English',async()=>{
 const f=fixture();
 f.store.get('products/p1').allergenIds=['a1','a2'];
 const untitled={published:true,coverProductId:'p1',sections:[{id:'pizza',title:{da:'Pizza'},productIds:['p1','p2']},{id:'drinks',title:{da:'Drikkevarer',en:'Drinks'},productIds:[]}]};
 assert.equal((await save(f,{card:untitled})).translated,true);
 const sent=f.batches.flat().map(item=>item.productName||item.description);
 assert.deepEqual(sent.sort(),['Gluten','Margherita','Pizza','Tomat og ost'],'Cola (Coke), Mælk (Milk) and the empty Drinks section are not translated');
 assert.ok(f.batches.flat().some(item=>item.description==='Tomat og ost'&&item.productName===''),'a description is sent as a description');
 assert.ok(f.batches.every(items=>items.length<=2),'texts are sent in batches');
 const stored=f.store.get('brands/b1/menuCardTranslations/l1');
 assert.deepEqual(Object.fromEntries(stored.entries.map(e=>[e.da,e.en])),{Pizza:'EN Pizza',Margherita:'EN Margherita',Gluten:'EN Gluten','Tomat og ost':'EN Tomat og ost'});
 assert.equal(stored.brandId,'b1');assert.equal(stored.locationId,'l1');
 assert.deepEqual(f.writes.filter(([,path])=>path.startsWith('products/')),[],'products are never written');
 // Nothing new: no Gemini call. A changed Danish description is translated again and the old entry is dropped.
 const calls=f.batches.length;
 await save(f,{revision:1,card:untitled});
 assert.equal(f.batches.length,calls);
 f.store.get('products/p1').description='Tomat, ost og basilikum';
 await save(f,{revision:2,card:untitled});
 assert.deepEqual(f.batches.slice(calls).flat().map(item=>item.description),['Tomat, ost og basilikum']);
 const entries=f.store.get('brands/b1/menuCardTranslations/l1').entries.map(e=>e.da);
 assert.ok(entries.includes('Tomat, ost og basilikum')&&!entries.includes('Tomat og ost'));
});

test('a failed translation keeps the saved card and reports it',async()=>{
 const f=fixture({gemini:()=>{throw new Error('quota');}});
 const result=await save(f,{card:{published:true,coverProductId:null,sections:[{id:'pizza',title:{da:'Pizza'},productIds:['p1']}]}});
 assert.equal(result.translated,false);assert.equal(result.revision,1);
 assert.equal(f.store.get('brands/b1/menuCards/l1').revision,1);
 assert.equal(f.store.get('brands/b1/menuCardTranslations/l1').attemptedAt,'SERVER_TIME');
 assert.deepEqual(f.store.get('brands/b1/menuCardTranslations/l1').entries,[]);
});

test('a failed batch keeps the others; texts that cannot be sent stay Danish and are not retried; entries of a concurrent run survive',async()=>{
 let call=0,f;
 const long='M'.repeat(121);
 f=fixture({gemini:items=>{
  call++;
  if(call===1)throw new Error('translation_failed');
  // Another run stores an entry while this one is translating.
  if(call===3){const doc=f.store.get('brands/b1/menuCardTranslations/l1');f.store.set('brands/b1/menuCardTranslations/l1',{...doc,entries:[...doc.entries,{da:'Ny ret',en:'New dish'}]});}
  return items.map(item=>({id:item.id,productName:item.productName&&`EN ${item.productName}`,description:item.description&&`EN ${item.description}`}));
 }});
 f.store.get('products/p1').productName=long;
 f.store.set('brands/b1/menuCardTranslations/l1',{entries:[{da:'Gammel ret',en:'Old dish'}]});
 const value={published:true,coverProductId:null,sections:[{id:'a',title:{da:'Pizza'},productIds:['p1']},{id:'b',title:{da:'Drikke'},productIds:['p2']}]};
 const stored=()=>Object.fromEntries(f.store.get('brands/b1/menuCardTranslations/l1').entries.map(e=>[e.da,e.en]));
 assert.equal((await save(f,{card:value})).translated,false,'a failed batch is reported');
 assert.deepEqual(stored(),{[long]:long,'Tomat og ost':'EN Tomat og ost'},'the over-long name stays Danish, the other batch is stored, a known entry no longer on the card is dropped');
 const before=f.batches.length;
 assert.equal((await save(f,{revision:1,card:value})).translated,true);
 assert.deepEqual(f.batches.slice(before).flat().map(item=>item.productName).sort(),['Drikke','Pizza'],'only the failed texts are retried; the over-long name is not');
 assert.equal(stored()['Ny ret'],'New dish','an entry another run added meanwhile is kept');
 assert.equal(stored().Pizza,'EN Pizza');
});

test('a text that is both a name and a description counts as translated once it is stored',async()=>{
 const f=fixture();
 f.store.get('products/p1').allergenIds=['a1'];f.store.get('products/p1').description='Gluten';
 assert.equal((await save(f,{card:{published:true,coverProductId:null,sections:[{id:'a',title:{da:'Pizza'},productIds:['p1']}]}})).translated,true);
});

test('a run that started before a newer save does not drop entries the newer card uses again',async()=>{
 let f;
 f=fixture({gemini:items=>{
  // While this run translates, the card is saved again and uses Gammel ret again.
  const cardDoc=f.store.get('brands/b1/menuCards/l1');f.store.set('brands/b1/menuCards/l1',{...cardDoc,revision:cardDoc.revision+1});
  return items.map(item=>({id:item.id,productName:item.productName&&`EN ${item.productName}`,description:''}));
 }});
 f.store.set('brands/b1/menuCardTranslations/l1',{entries:[{da:'Gammel ret',en:'Old dish'}]});
 await save(f,{card:{published:true,coverProductId:null,sections:[{id:'a',title:{da:'Pizza'},productIds:['p2']}]}});
 const stored=Object.fromEntries(f.store.get('brands/b1/menuCardTranslations/l1').entries.map(e=>[e.da,e.en]));
 assert.deepEqual(stored,{'Gammel ret':'Old dish',Pizza:'EN Pizza'},'the card changed meanwhile, so nothing is pruned');
});

test('the dashboard lists every viewable active location with its card status and dish count',async()=>{
 const f=fixture();
 f.store.set('brands/b1/menuCards/l1',{brandId:'b1',locationId:'l1',published:true,coverProductId:null,sections:[{id:'a',title:{da:'A'},productIds:['p1','p2']},{id:'b',title:{da:'B'},productIds:['p3'],comboIds:['m1']}],revision:2,updatedAt:{toDate:()=>new Date('2026-12-14T10:00:00Z')}});
 f.store.set('brands/b1/menuCards/l3',{brandId:'b1',locationId:'l3',published:false,coverProductId:null,sections:[],revision:1});
 f.store.set('locations/l4',{brandId:'b1',name:'Ny',slug:'ny',isActive:true});
 assert.deepEqual(await f.admin.readMenuCardOverview(),[
  {brandId:'b1',brandName:'Esmeralda',locationId:'l1',locationName:'Amager',status:'published',dishes:4,updatedAt:'2026-12-14T10:00:00.000Z'},
  {brandId:'b1',brandName:'Esmeralda',locationId:'l3',locationName:'Østerbro',status:'draft',dishes:0,updatedAt:null},
 ],'inactive locations and locations outside the grant are not listed');
 assert.equal(f.writes.length,0);
 await assert.rejects(fixture({grants:{}}).admin.readMenuCardOverview(),AuthorityError,'no view grant, no dashboard');
});
