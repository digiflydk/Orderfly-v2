const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTs}=require('../helpers/load-ts.cjs');

const VIEW='orderfly.menu_cards:view',EDIT='orderfly.menu_cards:edit',CATALOG='orderfly.catalog:edit',QR='orderfly.qr_codes:create';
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

function fixture({grants={[VIEW]:{b1:['l1','l2','l3']},[EDIT]:{b1:['l1','l2','l3']},[CATALOG]:{b1:null},[QR]:{b1:['l1']}},batch=2}={}){
 const store=seed(),writes=[],authorized=[],batches=[];let transactions=0;
 const snap=(path)=>({id:path.split('/').pop(),exists:store.has(path),data:()=>store.get(path)&&clone(store.get(path))});
 const ref=path=>({path,get:async()=>snap(path)});
 const query=(name,filters=[])=>({
  where:(field,op,value)=>query(name,[...filters,[field,op,value]]),
  get:async()=>({docs:[...store.keys()].filter(path=>path.startsWith(name+'/')&&path.split('/').length===2).map(snap).filter(doc=>filters.every(([field,op,value])=>op==='=='?doc.data()[field]===value:(doc.data()[field]||[]).includes(value)))}),
 });
 const db={
  doc:ref,
  collection:name=>({doc:id=>ref(`${name}/${id}`),...query(name)}),
  runTransaction:async fn=>{transactions++;const staged=[];const result=await fn({get:r=>r.get(),set:(r,data)=>staged.push(['set',r.path,data]),update:(r,data)=>staged.push(['update',r.path,data])});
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
  '@/lib/access/scoped-data':{authorizeTransaction:async(_tx,_identity,data,permission,kind)=>{
   authorized.push([data.brandId,permission,kind]);
   if(!can(permission,data.brandId,data.locationIds?.length?data.locationIds:null))throw new AuthorityError('forbidden');
  }},
  '@/ai/flows/translate-menu-text':{MAX_TRANSLATION_BATCH:batch,suggestMenuTranslations:async items=>{batches.push(items);return items.map(item=>({id:item.id,productName:item.productName&&`EN ${item.productName}`,description:item.description&&`EN ${item.description}`}));}},
 });
 return {admin,store,writes,authorized,batches,transactions:()=>transactions};
}
const card=(productIds,extra={})=>({published:true,coverProductId:null,sections:[{id:'pizza',title:{da:'Pizza',en:'Pizza'},productIds}],...extra});
const save=(f,input)=>f.admin.saveMenuCard({brandId:'b1',locationId:'l1',revision:0,card:card(['p1']),...input});
const rejectsWith=(promise,code)=>assert.rejects(promise,error=>error.code===code);

test('editor read requires view on the exact brand and location and reports capabilities',async()=>{
 const f=fixture({grants:{[VIEW]:{b1:['l1']},[CATALOG]:{b1:['l1']}}});
 const editor=await f.admin.readMenuCardEditor({brandId:'b1',locationId:'l1'});
 assert.deepEqual([editor.canEdit,editor.canTranslate,editor.canCreateQr],[false,true,false]);
 assert.equal(editor.card,null);assert.equal(editor.locationName,'Amager');
 assert.equal(editor.publicUrl,'https://esmeralda.orderfly.dk/menukort/amager');
 assert.equal(editor.previewPath,'/esmeralda/menukort/amager?preview=1');
 assert.deepEqual(editor.products.map(p=>[p.id,p.visible]),[['p2',true],['p1',true],['p3',false]],'other locations, other brands and test data are excluded; sorted by sortOrder');
 assert.deepEqual(editor.products.find(p=>p.id==='p2').en,{productName:'Coke',description:''});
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
 assert.deepEqual(f.writes.map(([kind,path])=>[kind,path]),[['set','brands/b1/menuCards/l1']]);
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
 assert.deepEqual(f.store.get('brands/b1/menuCards/l1'),{...card(['p1']),brandId:'b1',locationId:'l1',revision:1,updatedAt:'SERVER_TIME',updatedBy:'actor-1'});
 const stale=save(f,{card:card(['p2'])});
 await assert.rejects(stale,error=>error.code==='conflict'&&error.status===409&&/ændret af en anden/.test(error.message));
 assert.deepEqual(f.store.get('brands/b1/menuCards/l1').sections[0].productIds,['p1']);
 assert.equal((await save(f,{revision:1,card:card(['p2'])})).revision,2);
 const editor=await f.admin.readMenuCardEditor({brandId:'b1',locationId:'l1'});
 assert.equal(editor.card.revision,2);assert.deepEqual(editor.card.sections[0].productIds,['p2']);
});

test('translation suggestions require menu-card and catalogue edit, batch the missing fields and never write',async()=>{
 for(const grants of [{[EDIT]:{b1:['l1']}},{[CATALOG]:{b1:null}}]){
  const f=fixture({grants});
  await assert.rejects(f.admin.suggestMenuCardTranslations({brandId:'b1',locationId:'l1',productIds:['p1']}),AuthorityError);
  assert.equal(f.batches.length,0);
 }
 const f=fixture();
 await rejectsWith(f.admin.suggestMenuCardTranslations({brandId:'b1',locationId:'l1',productIds:['f1']}),'invalid_product');
 const result=await f.admin.suggestMenuCardTranslations({brandId:'b1',locationId:'l1',productIds:['p1','p2','p3']});
 assert.deepEqual(f.batches.map(items=>items.map(item=>item.id)),[['p1','p2'],['p3']]);
 assert.deepEqual(f.batches[0][1],{id:'p2',productName:'',description:''},'existing English is not re-translated');
 assert.deepEqual(result[0],{id:'p1',productName:'EN Margherita',description:'EN Tomat og ost'});
 assert.equal(f.writes.length,0);assert.equal(f.transactions(),0);
});

test('saving translations writes only translations.en on own-brand products with catalogue edit',async()=>{
 const f=fixture();
 await f.admin.saveProductTranslations({brandId:'b1',translations:[{id:'p1',productName:' Margherita ',description:'Tomato and cheese',loaded:{productName:'',description:''}},{id:'p2',productName:'',description:'',loaded:{productName:'Coke',description:''}}]});
 assert.deepEqual(f.writes.map(([kind,path,data])=>[kind,path,Object.keys(data).sort()]),[
  ['update','products/p1',['translations.en.description','translations.en.productName','updatedAt']],
  ['update','products/p2',['translations.en.description','translations.en.productName','updatedAt']],
 ]);
 assert.equal(f.writes[0][2]['translations.en.productName'],'Margherita');
 assert.equal(f.writes[1][2]['translations.en.productName'],'DELETE_FIELD','an empty text removes the translation');
 assert.ok(f.authorized.every(([brand,permission,kind])=>brand==='b1'&&permission===CATALOG&&kind==='locations'));
 await rejectsWith(f.admin.saveProductTranslations({brandId:'b1',translations:[{id:'f1',productName:'X',description:'',loaded:{productName:'',description:''}}]}),'invalid_product');
 await rejectsWith(f.admin.saveProductTranslations({brandId:'b1',translations:[{id:'p1',productName:'x'.repeat(121),description:'',loaded:{productName:'',description:''}}]}),'invalid_input');
 const limited=fixture({grants:{[CATALOG]:{b1:['l1']}}});
 await assert.rejects(limited.admin.saveProductTranslations({brandId:'b1',translations:[{id:'p2',productName:'Coke',description:'',loaded:{productName:'Coke',description:''}}]}),AuthorityError,'a brand-wide product needs brand-wide catalogue edit');
 await rejectsWith(f.admin.saveProductTranslations({brandId:'b1',translations:[{id:'p2',productName:'Cola',description:'',loaded:{productName:'',description:''}}]}),'conflict','English text changed since loading is not overwritten');
 assert.equal(f.writes.length+limited.writes.length,2);
});

test('the dashboard lists every viewable active location with its card status and dish count',async()=>{
 const f=fixture();
 f.store.set('brands/b1/menuCards/l1',{brandId:'b1',locationId:'l1',published:true,coverProductId:null,sections:[{id:'a',title:{da:'A'},productIds:['p1','p2']},{id:'b',title:{da:'B'},productIds:['p3']}],revision:2,updatedAt:{toDate:()=>new Date('2026-12-14T10:00:00Z')}});
 f.store.set('brands/b1/menuCards/l3',{brandId:'b1',locationId:'l3',published:false,coverProductId:null,sections:[],revision:1});
 f.store.set('locations/l4',{brandId:'b1',name:'Ny',slug:'ny',isActive:true});
 assert.deepEqual(await f.admin.readMenuCardOverview(),[
  {brandId:'b1',brandName:'Esmeralda',locationId:'l1',locationName:'Amager',status:'published',dishes:3,updatedAt:'2026-12-14T10:00:00.000Z'},
  {brandId:'b1',brandName:'Esmeralda',locationId:'l3',locationName:'Østerbro',status:'draft',dishes:0,updatedAt:null},
 ],'inactive locations and locations outside the grant are not listed');
 assert.equal(f.writes.length,0);
 await assert.rejects(fixture({grants:{}}).admin.readMenuCardOverview(),AuthorityError,'no view grant, no dashboard');
});
