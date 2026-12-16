const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),ts=require('typescript');
const {loadTs}=require('../helpers/load-ts.cjs');
const f=require('../helpers/cart-fixture.cjs');
const {checkout}=require('../helpers/checkout-fixture.cjs');
const model=loadTs('src/lib/catalog/read-model.ts');
const scope={brandId:'b',locationId:'l'};

test('option groups apply where the product has them and they are assigned; a location is open only when active',()=>{
 const group={id:'g',locationIds:['l']};
 assert.equal(model.optionGroupInScope(group,{toppingGroupIds:['g']},'l'),true);
 assert.equal(model.optionGroupInScope(group,{toppingGroupIds:[]},'l'),false);
 assert.equal(model.optionGroupInScope(group,{},'l'),false);
 assert.equal(model.optionGroupInScope({id:'g',locationIds:[]},{toppingGroupIds:['g']},'l'),false,'an empty group location list is no location');
 assert.equal(model.optionGroupInScope(group,{toppingGroupIds:['g']},'other'),false);
 assert.equal(model.locationOpen({isActive:true}),true);
 for(const location of [{isActive:false},{},{isActive:'yes'},null,undefined])assert.equal(model.locationOpen(location),false,JSON.stringify(location));
 // Every catalog reader uses the shared predicates instead of inline copies.
 for(const file of ['src/lib/cart-restore.ts','src/lib/checkout-items.ts','src/lib/combo-modifiers.ts'])assert.match(fs.readFileSync(file,'utf8'),/optionGroupInScope\(g, product, scope\.locationId\)/,file);
 for(const file of ['src/lib/server/menu-products.ts','src/app/cart-actions.ts','src/lib/menu-card/public.ts'])assert.match(fs.readFileSync(file,'utf8'),/locationOpen\(/,file);
});

test('predicates: empty locationIds is every location for products only; categories, combos and discounts name their locations',()=>{
 assert.equal(model.soldAtLocation({locationIds:[]},'l'),true);
 assert.equal(model.soldAtLocation({},'l'),true);
 assert.equal(model.soldAtLocation({locationIds:['other']},'l'),false);
 assert.equal(model.assignedToLocation({locationIds:[]},'l'),false);
 assert.equal(model.assignedToLocation({},'l'),false);
 assert.equal(model.assignedToLocation({locationIds:['l']},'l'),true);
 const product={brandId:'b',isActive:true,locationIds:[],productName:'Pizza'};
 assert.equal(model.productAvailableAt(product,scope),true);
 for(const change of [{brandId:'other'},{isActive:false},{isActive:'yes'},{isTestData:true},{description:'DO NOT PREPARE'},{locationIds:['other']}])
  assert.equal(model.productAvailableAt({...product,...change},scope),false,JSON.stringify(change));
 const category={id:'c',brandId:'b',isActive:true,locationIds:['l']};
 assert.equal(model.categoryShownAt(category,scope),true);
 assert.equal(model.categoryShownAt({...category,brandId:undefined},scope),true,'legacy category without brand is shared');
 for(const change of [{isActive:false},{brandId:'other'},{locationIds:[]}])assert.equal(model.categoryShownAt({...category,...change},scope),false);
 assert.equal(model.menuCategoryIds([{...category,isActive:false}],scope),null,'no shown category: virtual menu, no restriction');
 const shown=model.menuCategoryIds([category,{...category,id:'off',isActive:false}],scope);
 assert.deepEqual([...shown],['c']);
 assert.equal(model.inMenuCategory({categoryId:'c'},shown),true);
 assert.equal(model.inMenuCategory({categoryId:'off'},shown),false);
 assert.equal(model.inMenuCategory({},shown),false);
 assert.equal(model.inMenuCategory({categoryId:'off'},null),true);
});

function menu(categories,products){
 const db={collection:name=>{const q={where:()=>q,get:async()=>({docs:(name==='categories'?categories:products).map(data=>({id:data.id,data:()=>data}))})};return q;}};
 return loadTs('src/lib/server/catalog.ts',{'server-only':{},'next/cache':{unstable_cache:fn=>fn},'@/lib/firebase-admin':{getAdminDb:()=>db},'@/lib/storefront-media':{storefrontMedia:data=>data}}).getMenuForRender(scope);
}
test('the menu hides products whose category is inactive, missing or elsewhere instead of moving them to the first category',async()=>{
 const p=(id,categoryId)=>({id,brandId:'b',isActive:true,locationIds:['l'],categoryId,productName:id});
 const result=await menu([{id:'pizza',brandId:'b',isActive:true,locationIds:['l'],sortOrder:1},{id:'drinks',brandId:'b',isActive:false,locationIds:['l']},{id:'foreign',brandId:'x',isActive:true,locationIds:['l']}],
  [p('margherita','pizza'),p('cola','drinks'),p('orphan','deleted'),p('foreign-cat','foreign'),p('none')]);
 assert.equal(result.fallbackUsed,false);
 assert.deepEqual(result.categories.map(c=>c.id),['pizza']);
 assert.deepEqual(Object.fromEntries(Object.entries(result.productsByCategory).map(([id,list])=>[id,list.map(x=>x.id)])),{pizza:['margherita']});
 // Combo components and restaurant-only dishes stay in the menu data for combos and the QR menu card.
 const carried=await menu([{id:'pizza',brandId:'b',isActive:true,locationIds:['l']},{id:'sides',brandId:'b',isActive:false,locationIds:['l']}],
  [p('margherita','pizza'),{...p('dip','sides'),comboOnly:true},{...p('espresso','sides'),dineInOnly:true},p('cola','sides')]);
 assert.deepEqual(carried.productsByCategory.pizza.map(x=>x.id),['margherita','dip','espresso']);
 assert.deepEqual(carried.offMenuProducts.map(x=>x.id),['cola'],'the QR menu card still gets a dish whose webshop category is hidden');
 const {searchMenu}=loadTs('src/lib/menu-display.ts');
 assert.deepEqual(searchMenu(carried.productsByCategory.pizza,'').map(x=>x.id),['margherita'],'the webshop never lists them on their own');
 const shown=model.menuCategoryIds([{id:'pizza',brandId:'b',isActive:true,locationIds:['l']}],scope);
 assert.equal(model.carriedByMenu({categoryId:'sides',comboOnly:true},shown),true);
 assert.equal(model.carriedByMenu({categoryId:'sides'},shown),false);
 const fallback=await menu([],[p('margherita','pizza'),p('cola','drinks')]);
 assert.equal(fallback.fallbackUsed,true);assert.deepEqual(fallback.productsByCategory.__virtual_menu__.map(x=>x.id),['margherita','cola']);
});

test('cart restore drops products of a hidden category and combos without an explicit location',()=>{
 const restore=catalog=>f.restoreCartItems([f.choice],catalog,f.scope);
 const shown={id:'pizza',brandId:'b',isActive:true,locationIds:['l'],categoryName:'Pizza'};
 assert.equal(restore({...f.catalog(),categories:[shown]}).removed,0);
 assert.equal(restore({...f.catalog(),categories:[{...shown,isActive:false}]}).removed,0,'no shown category: virtual menu');
 assert.equal(restore({...f.catalog(),categories:[{...shown,id:'drinks'},{...shown,isActive:false}]}).removed,1,'inactive category');
 assert.equal(restore({...f.catalog(),categories:[{...shown,id:'drinks'}]}).removed,1,'missing category');
 // Combo components keep their own rules: the combo decides, not the component's category.
 assert.equal(f.restoreCartItems([f.comboChoice],{...f.catalog(),categories:[{...shown,id:'drinks'}]},f.scope).removed,0);
 const catalog=f.catalog();catalog.combos[0].locationIds=[];
 assert.equal(f.restoreCartItems([f.comboChoice],catalog,f.scope).removed,1);
 const {comboEligible}=loadTs('src/lib/combo-eligibility.ts');
 assert.equal(comboEligible({...f.combo,locationIds:[]},{...f.scope}),false);
});

function restoreAction(locationActive=true){
 const collections=[];
 const query=name=>{collections.push(name);const q={where:()=>q,get:async()=>({docs:name==='categories'?[{id:'drinks',data:()=>({brandId:'b',isActive:true,locationIds:['l']})}]:[]})};return q;};
 const db={collection:name=>({...query(name),doc:id=>({id,get:async()=>({exists:true,data:()=>({brandId:'b',isActive:name==='locations'?locationActive:true})})})}),
  getAll:async(...refs)=>refs.map(ref=>({id:ref.id,exists:true,data:()=>({...f.product,id:ref.id})}))};
 const {restoreCartAction}=loadTs('src/app/cart-actions.ts',{'@/lib/firebase-admin':{getAdminDb:()=>db},'@/app/superadmin/standard-discounts/actions':{getActiveStandardDiscounts:async()=>[]},'@/lib/server/sold-out':{readSoldOutProductIds:async()=>[]}});
 return {collections,restoreCartAction};
}
test('restore action reads the location categories for the restore',async()=>{
 const {collections,restoreCartAction}=restoreAction();
 const result=await restoreCartAction({...f.scope,now:undefined,choices:[f.choice]});
 assert.ok(collections.includes('categories'));assert.equal(result.removed,1);
});
test('restore action refuses an inactive location before reading its catalog',async()=>{
 const {collections,restoreCartAction}=restoreAction(false);
 await assert.rejects(restoreCartAction({...f.scope,now:undefined,choices:[f.choice]}),/context is invalid/);
 assert.deepEqual(collections.filter(name=>['products','categories','toppings'].includes(name)),[]);
});

test('checkout refuses a product whose category the menu hides, and an inactive location',async()=>{
 const pizza=['categories/pizza',{brandId:'b',isActive:true,locationIds:['l']}];
 assert.equal((await checkout({seed:[pizza]})).result.success,true);
 const hidden=await checkout({seed:[['categories/pizza',{brandId:'b',isActive:false,locationIds:['l']}],['categories/drinks',{brandId:'b',isActive:true,locationIds:['l']}]]});
 assert.equal(hidden.result.success,false);assert.match(hidden.result.error,/no longer available/);
 assert.equal(hidden.writes.some(w=>w.ref.collection==='orders'),false);
 const closed=await checkout({seed:[pizza],locationOverrides:{isActive:false}});
 assert.equal(closed.result.success,false);assert.match(closed.result.error,/does not currently offer/,'existing fulfillment check');
});

test('an inactive location keeps its confirmation and review pages; the menu page itself refuses it',async()=>{
 const code=ts.transpileModule(fs.readFileSync('src/app/[brandSlug]/[locationSlug]/layout.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const layout=active=>{const mod={exports:{}};new Function('require','module','exports',code)(name=>({
  'next/navigation':{notFound:()=>{throw Error('NOT_FOUND');}},
  '@/lib/data/brand-location':{getBrandAndLocation:async()=>({brand:{id:'b'},location:{id:'l',brandId:'b',isActive:active},brandMatchesLocation:true})},
  '@/lib/delivery/quotes/adoption':{managedDeliveryRequired:async()=>false},
  'react/jsx-runtime':require('react/jsx-runtime'),
 })[name]??{},mod,mod.exports);return mod.exports.default({children:null,params:Promise.resolve({brandSlug:'b',locationSlug:'l'})});};
 await assert.doesNotReject(layout(false));
 await assert.doesNotReject(layout(true));
 const page=fs.readFileSync('src/app/[brandSlug]/[locationSlug]/page.tsx','utf8');
 assert.match(page,/!locationOpen\(location\)\) notFound\(\)/);
});
