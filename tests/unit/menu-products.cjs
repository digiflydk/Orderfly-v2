const {test}=require('node:test'),assert=require('node:assert/strict');
const {loadTs}=require('../helpers/load-ts.cjs');
function fixture(){
 const rows=new Map([
  ['brands/a',{status:'active'}],['brands/b',{status:'active'}],
  ['locations/l',{brandId:'a',isActive:true}],['locations/foreign',{brandId:'b',isActive:true}],
  ['products/one',{brandId:'a',locationIds:['l'],isActive:true,price:20,productName:'One',privateCost:3}],
  ['products/shared',{brandId:'a',locationIds:[],isActive:true,price:30,productName:'Shared'}],
  ['products/foreign',{brandId:'b',locationIds:[],isActive:true,price:40}],
  ['products/draft',{brandId:'a',locationIds:['l'],isActive:false}],
  ['products/test',{brandId:'a',locationIds:['l'],isActive:true,isTestData:true}],
  ['products/elsewhere',{brandId:'a',locationIds:['another'],isActive:true}],
 ]),queries=[];
 const snap=path=>({id:path.split('/')[1],exists:rows.has(path),data:()=>rows.get(path)});
 const query=(name,filters=[])=>({
  doc:id=>({get:async()=>snap(name+'/'+id)}),
  where:(field,op,value)=>query(name,[...filters,[field,op,value]]),
  get:async()=>{
   queries.push({name,filters});
   const docs=[...rows].filter(([key,data])=>key.startsWith(name+'/')&&filters.every(([field,op,value])=>{
    const actual=field==='__name__'?key.split('/')[1]:data[field];return op==='=='?actual===value:op==='array-contains'?Array.isArray(actual)&&actual.includes(value):value.includes(actual);
   })).map(([key])=>snap(key));
   return {docs};
  },
 });
 const api=loadTs('src/lib/server/menu-products.ts',{'server-only':{},'firebase-admin/firestore':{FieldPath:{documentId:()=> '__name__'}},'@/lib/firebase-admin':{getAdminDb:()=>({collection:name=>query(name)})}});
 return {api,rows,queries};
}
test('public menu queries the native brand and returns only active public fields at the selected location',async()=>{
 const f=fixture(),products=await f.api.publicMenuProducts('l');
 assert.deepEqual(products.map(p=>p.id).sort(),['one','shared']);
 assert.equal(Object.hasOwn(products[0],'privateCost'),false);
 assert.ok(f.queries.filter(q=>q.name==='products').every(q=>q.filters.some(([key,op,value])=>key==='brandId'&&op==='=='&&value==='a')));
 // Categories are read for the native location only; categoryShownAt drops a foreign brand's category.
 assert.ok(f.queries.filter(q=>q.name==='categories').every(q=>q.filters.some(([key,op,value])=>key==='locationIds'&&op==='array-contains'&&value==='l')));
});
test('IDs cannot reveal inactive, test, other-company or other-location products',async()=>{
 const f=fixture(),products=await f.api.publicMenuProducts('l',['one','foreign','draft','test','elsewhere'],'a');
 assert.deepEqual(products.map(p=>p.id),['one']);
 assert.deepEqual(await f.api.publicMenuProducts('l',['one'],'b'),[]);
 await assert.rejects(f.api.publicMenuProducts('../foreign',['one'],'a'));
});
test('upsell products follow the menu: a product outside the shown categories is not offered',async()=>{
 const f=fixture();
 f.rows.set('categories/pizza',{brandId:'a',locationIds:['l'],isActive:true});
 f.rows.set('categories/drinks',{brandId:'a',locationIds:['l'],isActive:false});
 Object.assign(f.rows.get('products/one'),{categoryId:'pizza'});Object.assign(f.rows.get('products/shared'),{categoryId:'drinks'});
 assert.deepEqual((await f.api.publicMenuProducts('l',undefined,'a')).map(p=>p.id),['one']);
});
test('disabled native locations and suspended brands do not read products',async()=>{
 for(const path of ['locations/l','brands/a']){
  const f=fixture();Object.assign(f.rows.get(path),path.startsWith('locations')?{isActive:false}:{status:'suspended'});
  assert.deepEqual(await f.api.publicMenuProducts('l',['one'],'a'),[]);assert.deepEqual(f.queries,[]);
 }
});
test('combo-only metadata survives scoped component hydration but is excluded from standalone search',async()=>{
 const f=fixture();f.rows.set('products/dip',{brandId:'a',locationIds:['l'],isActive:true,price:0,productName:'Chili',comboOnly:true});
 const products=await f.api.publicMenuProducts('l',['one','dip'],'a');
 assert.equal(products.find(p=>p.id==='dip').comboOnly,true);
 const {searchMenu}=loadTs('src/lib/menu-display.ts');
 assert.deepEqual(searchMenu(products,'').map(p=>p.id),['one']);
 f.rows.set('products/espresso',{brandId:'a',locationIds:['l'],isActive:true,price:30,productName:'Espresso',dineInOnly:true});
 const withEspresso=await f.api.publicMenuProducts('l',['one','espresso'],'a');
 assert.equal(withEspresso.find(p=>p.id==='espresso').dineInOnly,true,'restaurant-only flag reaches the storefront');
 assert.deepEqual(searchMenu(withEspresso,'').map(p=>p.id),['one'],'restaurant-only products are not sold in the webshop');
 assert.deepEqual(searchMenu(products,'Chili'),[]);
});
