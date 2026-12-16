const {test}=require('node:test'),assert=require('node:assert/strict');
const {loadTs}=require('../helpers/load-ts.cjs');
const schemas=loadTs('src/lib/superadmin/topping-catalog-schema.ts');

// One fake Firestore for every catalogue action: equality, array-contains(-any)
// and limit queries; staged transaction writes are applied only on success.
function fixture(){
 const identity={provider:'firebase',subject:'owner'},principal=loadTs('src/lib/access/authority.ts',{'server-only':{}}).principalKey(identity);
 const rows=new Map([
  ['brands/b',{foodCategories:[]}],['brands/c',{foodCategories:['pizza']}],
  ['locations/l1',{brandId:'b',isActive:true}],['locations/l2',{brandId:'b',isActive:true}],['locations/o1',{brandId:'c',isActive:true}],
  ['categories/cat',{categoryName:'Pizza',locationIds:['l1','l2'],isActive:true}],
  ['topping_groups/g',{groupName:'Extras',locationIds:['l1','l2'],minSelection:0,maxSelection:0}],
  ['toppings/t',{groupId:'g',toppingName:'Cheese',price:5,isActive:true,isDefault:true,maxQuantity:1,locationIds:['l1','l2']}],
  ['toppings/u',{groupId:'g',toppingName:'Ham',price:5,isActive:true,isDefault:false,maxQuantity:1,locationIds:['l1','l2']}],
  ['products/p',{brandId:'b',productName:'Margherita',categoryId:'cat',locationIds:[],isActive:true,toppingGroupIds:['g'],allergenIds:['milk']}],
  ['allergens/milk',{allergenName:'Mælk'}],['allergens/egg',{allergenName:'Æg'}],
  ['food_categories/pizza',{name:'Pizzeria'}],['food_categories/thai',{name:'Thai'}],
  ['platformAdminControl/access-v1',{principals:[{id:principal,active:true}],companies:[{id:'co',active:true,locationIds:['l1','l2'],orderflyBrandIds:['b']}],roles:[{id:'owner',name:'Owner',companyId:'co',kind:'company_user',active:true,permissions:['orderfly.catalog:view','orderfly.catalog:edit','orderfly.catalog:create','orderfly.catalog:delete']}],memberships:[{id:'m',principalId:principal,companyId:'co',locationIds:null,roleIds:['owner'],active:true}]}],
 ]);
 let seq=0;const writes=[];
 const snapshot=path=>({id:path.split('/')[1],ref:{path},exists:rows.has(path),data:()=>structuredClone(rows.get(path))});
 const matches=(data,[field,op,value])=>op==='array-contains'?Array.isArray(data[field])&&data[field].includes(value):op==='array-contains-any'?Array.isArray(data[field])&&value.some(item=>data[field].includes(item)):data[field]===value;
 const query=(collection,filters=[],limit=Infinity)=>({
  where:(field,op,value)=>query(collection,[...filters,[field,op,value]],limit),limit:n=>query(collection,filters,n),
  doc:(id='new'+(++seq))=>({path:collection+'/'+id,id,get:async()=>snapshot(collection+'/'+id),set:async data=>{writes.push(collection+'/'+id);rows.set(collection+'/'+id,{...rows.get(collection+'/'+id),...data});}}),
  get:async()=>{const docs=[...rows.keys()].filter(path=>path.startsWith(collection+'/')&&filters.every(filter=>matches(rows.get(path),filter))).slice(0,limit).map(snapshot);return{docs,size:docs.length,empty:!docs.length};},
 });
 const db={collection:query,runTransaction:async fn=>{const staged=[];const result=await fn({get:async ref=>ref.path?snapshot(ref.path):ref.get(),set:(ref,data)=>staged.push([ref.path,data]),update:(ref,data)=>staged.push([ref.path,{...rows.get(ref.path),...data}]),create:(ref,data)=>staged.push([ref.path,data]),delete:ref=>staged.push([ref.path,null])});for(const [path,data]of staged){writes.push(path);if(data)rows.set(path,data);else rows.delete(path);}return result;}};
 const session={verifiedOrderflyIdentity:async()=>identity,orderflyReadGrants:async()=>[{brandId:'b',locationIds:null}],requirePlatformSuperuser:async()=>({superuser:true})};
 const common={'server-only':{},'@/lib/firebase-admin':{getAdminDb:()=>db},'@/lib/access/orderfly-session':session,'./orderfly-session':session,'next/cache':{revalidatePath:()=>{},revalidateTag:()=>{}},'next/navigation':{redirect:()=>{throw Error('REDIRECT');}}};
 class Timestamp{static now(){return new Timestamp();}static fromDate(){return new Timestamp();}}
 const load=(file,extra={})=>loadTs(file,{...common,...extra});
 return{rows,writes,
  categories:()=>load('src/app/superadmin/categories/actions.ts'),
  toppings:()=>load('src/app/superadmin/toppings/actions.ts',{'@/app/superadmin/products/actions':{getProducts:async()=>[]}}),
  allergens:()=>load('src/app/superadmin/allergens/actions.ts'),
  foodCategories:()=>load('src/app/superadmin/food-categories/actions.ts'),
  combos:()=>load('src/app/superadmin/combos/actions.ts',{'firebase-admin/firestore':{Timestamp},'../products/actions':{getProductsByIds:async ids=>ids.map(id=>({...rows.get('products/'+id),id}))},
   '@/lib/access/scoped-data':{mutateScopedDocument:async(collection,id,permission,scope,update)=>db.runTransaction(async tx=>{const after=await update(null,tx);tx.set({path:collection+'/'+id},after);})}}),
 };
}
const form=values=>{const data=new FormData();for(const [key,value]of Object.entries(values))for(const v of [value].flat())if(v!==undefined)data.append(key,String(v));return data;};
const category=(extra={})=>form({id:'cat',categoryName:'Pizza',locationIds:['l1','l2'],isActive:'on',...extra});
const group=(extra={})=>form({id:'g',groupName:'Extras',locationIds:['l1','l2'],minSelection:0,maxSelection:0,...extra});
const option=(extra={})=>form({id:'u',groupId:'g',toppingName:'Ham',price:5,isActive:'on',maxQuantity:1,locationIds:['l1','l2'],...extra});

test('a category used by products of its own brand cannot be deleted; other brands are neither counted nor named',async()=>{
 const f=fixture();f.rows.set('products/foreign',{brandId:'c',productName:'Secret',categoryId:'cat',locationIds:['o1']});
 const refused=await f.categories().deleteCategory('cat');
 assert.equal(refused.error,true);assert.match(refused.message,/bruges af 1 produkt\./);assert.match(refused.message,/deaktivér kategorien/);assert.doesNotMatch(refused.message,/Secret/);assert.deepEqual(f.writes,[]);
 f.rows.delete('products/p');
 assert.equal((await f.categories().deleteCategory('cat')).error,false);assert.equal(f.rows.has('categories/cat'),false);
});

test('a category keeps every location its products are sold at, and stays active while active products use it',async()=>{
 const f=fixture(),api=f.categories();
 const shrink=await api.createOrUpdateCategory(null,category({locationIds:['l1']}));
 assert.equal(shrink.error,true);assert.match(shrink.message,/lokationer, du fjerner/);
 const deactivate=await api.createOrUpdateCategory(null,category({isActive:undefined}));
 assert.equal(deactivate.error,true);assert.match(deactivate.message,/aktive produkter \(1\)/);assert.deepEqual(f.writes,[]);
 f.rows.get('products/p').locationIds=['l1'];
 await assert.rejects(api.createOrUpdateCategory(null,category({locationIds:['l1']})),/REDIRECT/);
 assert.deepEqual(f.rows.get('categories/cat').locationIds,['l1']);
 f.rows.get('products/p').isActive=false;
 await assert.rejects(api.createOrUpdateCategory(null,category({locationIds:['l1'],isActive:undefined})),/REDIRECT/);
 assert.equal(f.rows.get('categories/cat').isActive,false);
});

test('a topping group cannot drop a location where a product using it is sold',async()=>{
 const f=fixture(),api=f.toppings();
 for(const id of ['t','u'])f.rows.get('toppings/'+id).locationIds=['l1'];
 const refused=await api.createOrUpdateToppingGroup(null,group({locationIds:['l1']}));
 assert.equal(refused.error,true);assert.match(refused.message,/Tilvalgsgruppen bruges af 1 produkt/);assert.deepEqual(f.writes,[]);
 f.rows.get('products/p').locationIds=['l1'];
 await assert.rejects(api.createOrUpdateToppingGroup(null,group({locationIds:['l1']})),/REDIRECT/);
 assert.deepEqual(f.rows.get('topping_groups/g').locationIds,['l1']);
});

test('an option cannot drop a location where a product override or condition uses it',async()=>{
 for(const reference of [{toppingOverrides:{u:{price:0}}},{toppingGroupConditions:{g2:['u']}}]){
  const f=fixture(),api=f.toppings();Object.assign(f.rows.get('products/p'),reference);
  const refused=await api.createOrUpdateTopping(null,option({locationIds:['l1']}));
  assert.equal(refused.error,true);assert.match(refused.message,/Tilvalget bruges af 1 produkt/);assert.deepEqual(f.writes,[]);
 }
 const f=fixture();
 await assert.rejects(f.toppings().createOrUpdateTopping(null,option({locationIds:['l1']})),/REDIRECT/,'unreferenced options may shrink');
 assert.deepEqual(f.rows.get('toppings/u').locationIds,['l1']);
});

test('a single-choice group has at most one active default option',async()=>{
 const single='En gruppe med ét valg kan højst have ét standardvalg pr. lokation.';
 const at=(...locationIds)=>({isDefault:true,locationIds});
 assert.equal(schemas.singleChoiceDefaultError({selectionMode:'single'},[at('l1'),at('l1','l2')]),single);
 assert.equal(schemas.singleChoiceDefaultError({maxSelection:1},[at('l1'),at('l1')]),single);
 assert.equal(schemas.singleChoiceDefaultError({maxSelection:1},[at('l1'),{...at('l1'),isActive:false}]),null);
 assert.equal(schemas.singleChoiceDefaultError({selectionMode:'multiple',maxSelection:0},[at('l1'),at('l1')]),null);
 // One default per restaurant is valid in a group shared by several locations (#971 review).
 assert.equal(schemas.singleChoiceDefaultError({selectionMode:'single'},[at('l1'),at('l2')]),null);
 // An edit of an option outside an older clash is not refused; the clashing option itself is.
 const legacy=[at('l1'),at('l1'),{isDefault:false,locationIds:['l1']}];
 assert.equal(schemas.singleChoiceDefaultError({selectionMode:'single'},legacy,legacy[2]),null);
 assert.equal(schemas.singleChoiceDefaultError({selectionMode:'single'},legacy,legacy[0]),single);
 const f=fixture();f.rows.get('topping_groups/g').selectionMode='single';
 const second=await f.toppings().createOrUpdateTopping(null,option({isDefault:'on'}));
 assert.equal(second.error,true);assert.match(second.message,/højst have ét standardvalg pr. lokation/);assert.deepEqual(f.writes,[]);
 const g=fixture();g.rows.get('toppings/u').isDefault=true;
 const toSingle=await g.toppings().createOrUpdateToppingGroup(null,group({selectionMode:'single'}));
 assert.equal(toSingle.error,true);assert.match(toSingle.message,/højst have ét standardvalg/);assert.deepEqual(g.writes,[]);
});

test('admin topping groups follow the saved order, then name',async()=>{
 const f=fixture();
 f.rows.set('topping_groups/a',{groupName:'Alpha',locationIds:['l1'],sortOrder:2});
 f.rows.set('topping_groups/z',{groupName:'Zulu',locationIds:['l1'],sortOrder:1});
 assert.deepEqual((await f.toppings().getToppingGroups()).map(row=>row.id),['z','a','g']);
});

test('an allergen used by a product cannot be deleted and invalid ids are refused',async()=>{
 const f=fixture(),api=f.allergens();
 const refused=await api.deleteAllergen('milk');
 assert.equal(refused.error,true);assert.match(refused.message,/Deaktivér det i stedet/);assert.ok(f.rows.has('allergens/milk'));
 assert.equal((await api.deleteAllergen('../milk')).error,true);
 assert.equal((await api.createOrUpdateAllergen(null,form({id:'a/b',allergenName:'Mælk'}))).error,true);
 assert.deepEqual(f.writes,[]);
 assert.equal((await api.deleteAllergen('egg')).error,false);assert.equal(f.rows.has('allergens/egg'),false);
});

test('a food category referenced by a brand cannot be deleted; saving returns a result instead of redirecting',async()=>{
 const f=fixture(),api=f.foodCategories();
 const refused=await api.deleteFoodCategory('pizza');
 assert.equal(refused.error,true);assert.match(refused.message,/bruges af et eller flere brands/);assert.ok(f.rows.has('food_categories/pizza'));
 assert.equal((await api.deleteFoodCategory('a/b')).error,true);
 assert.equal((await api.createOrUpdateFoodCategory(null,form({id:'a/b',name:'Sushi'}))).error,true);
 assert.deepEqual(f.writes,[]);
 assert.equal((await api.deleteFoodCategory('thai')).error,false);
 assert.deepEqual(await api.createOrUpdateFoodCategory(null,form({id:'pizza',name:'Pizza'})),{message:'Køkkentypen er gemt.',error:false});
 assert.equal(f.rows.get('food_categories/pizza').name,'Pizza');
});

test('an active combo only accepts products sold at every combo location; inactive products and inactive combos still save',async()=>{
 const combo=(active=true)=>form({brandId:'b',comboName:'Pizza menu',description:'',locationIds:['l1','l2'],pickupPrice:'100',orderTypes:'pickup',...(active?{isActive:'on'}:{}),productGroups:JSON.stringify([{id:'x',groupName:'Pizza',productIds:['p'],minSelection:1,maxSelection:1}])});
 {
  const f=fixture();Object.assign(f.rows.get('products/p'),{locationIds:['l1']});
  const refused=await f.combos().createOrUpdateCombo(null,combo());
  assert.equal(refused.error,true);assert.match(refused.message,/Margherita.*sælges ikke på alle/);assert.deepEqual(f.writes,[]);
 }
 for(const [patch,active] of [[{locationIds:['l1']},false],[{isActive:false},true]]){
  const f=fixture();Object.assign(f.rows.get('products/p'),patch);
  await assert.rejects(f.combos().createOrUpdateCombo(null,combo(active)),/REDIRECT/);assert.equal(f.writes.length,1);
 }
 const f=fixture();await assert.rejects(f.combos().createOrUpdateCombo(null,combo()),/REDIRECT/);
 assert.equal(f.writes.length,1);
});
