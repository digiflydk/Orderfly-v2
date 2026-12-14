const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTs}=require('../helpers/load-ts.cjs');
const {fixture,form}=require('../helpers/product-save-fixture.cjs');

const edit=overrides=>form({id:'hellerup',creationKey:undefined,locationIds:['l2'],...overrides});

test('menu card price and English text are saved with a new product',async()=>{
 const f=fixture();
 const result=await f.actions.createOrUpdateProduct(null,form({priceMenuCard:'35',enProductName:' Still water ',enDescription:''}));
 assert.equal(result.ok,true,JSON.stringify(result));
 const saved=f.records.get('products/'+result.id);
 assert.equal(saved.priceMenuCard,35);assert.equal(saved.price,20);
 assert.deepEqual(saved.translations,{en:{productName:'Still water'}});
 assert.equal(Object.hasOwn(saved,'enProductName'),false);assert.equal(Object.hasOwn(saved,'enDescription'),false);
});

test('a product without English text stores no translations',async()=>{
 const f=fixture();const result=await f.actions.createOrUpdateProduct(null,form({enProductName:'',enDescription:''}));
 assert.equal(result.ok,true,JSON.stringify(result));
 const saved=f.records.get('products/'+result.id);
 assert.equal(Object.hasOwn(saved,'translations'),false);assert.equal(Object.hasOwn(saved,'priceMenuCard'),false);
});

test('emptying the menu card price removes it and keeps the ordering prices',async()=>{
 const f=fixture();f.records.set('products/hellerup',{...f.records.get('products/hellerup'),priceMenuCard:70});
 const result=await f.actions.createOrUpdateProduct(null,edit({price:'50',priceDelivery:'60',priceMenuCard:''}));
 assert.equal(result.ok,true,JSON.stringify(result));
 const saved=f.records.get('products/hellerup');
 assert.equal(Object.hasOwn(saved,'priceMenuCard'),false);assert.equal(saved.price,50);assert.equal(saved.priceDelivery,60);
});

test('"Kun i menuer" stores comboOnly on create and edit; an edit without the field keeps it',async()=>{
 const f=fixture();
 const created=await f.actions.createOrUpdateProduct(null,form({comboOnly:'true'}));
 assert.equal(created.ok,true,JSON.stringify(created));
 assert.equal(f.records.get('products/'+created.id).comboOnly,true);
 let result=await f.actions.createOrUpdateProduct(null,edit({comboOnly:'true'}));
 assert.equal(result.ok,true,JSON.stringify(result));assert.equal(f.records.get('products/hellerup').comboOnly,true);
 result=await f.actions.createOrUpdateProduct(null,edit({}));
 assert.equal(result.ok,true,JSON.stringify(result));assert.equal(f.records.get('products/hellerup').comboOnly,true);
 result=await f.actions.createOrUpdateProduct(null,edit({comboOnly:'false'}));
 assert.equal(result.ok,true,JSON.stringify(result));assert.equal(f.records.get('products/hellerup').comboOnly,false);
});

test('the menu card price never reaches the ordering menu projection',()=>{
 const {menuProduct}=loadTs('src/lib/server/menu-products.ts',{'server-only':{},'@/lib/firebase-admin':{getAdminDb:()=>{throw Error('no db');}}});
 assert.equal(Object.hasOwn(menuProduct({id:'p',productName:'x',price:50,priceMenuCard:70}),'priceMenuCard'),false);
});

test('emptying one English field removes only that key; emptying both removes the translation',async()=>{
 const f=fixture();f.records.set('products/hellerup',{...f.records.get('products/hellerup'),translations:{en:{productName:'Water',description:'Cold'}}});
 let result=await f.actions.createOrUpdateProduct(null,edit({enProductName:'Sparkling water',enDescription:''}));
 assert.equal(result.ok,true,JSON.stringify(result));
 assert.deepEqual(f.records.get('products/hellerup').translations,{en:{productName:'Sparkling water'}});
 result=await f.actions.createOrUpdateProduct(null,edit({enProductName:'',enDescription:''}));
 assert.equal(result.ok,true,JSON.stringify(result));
 assert.equal(Object.hasOwn(f.records.get('products/hellerup'),'translations'),false);
});

test('an edit without English fields keeps the stored translation',async()=>{
 const f=fixture();f.records.set('products/hellerup',{...f.records.get('products/hellerup'),translations:{en:{productName:'Water'}},priceMenuCard:70});
 const result=await f.actions.createOrUpdateProduct(null,edit({}));
 assert.equal(result.ok,true,JSON.stringify(result));
 const saved=f.records.get('products/hellerup');
 assert.deepEqual(saved.translations,{en:{productName:'Water'}});assert.equal(saved.priceMenuCard,70);
});

for(const overrides of [{enProductName:'x'.repeat(121)},{enDescription:'x'.repeat(1001)},{priceMenuCard:'-1'}])test(`rejects invalid menu card input ${Object.keys(overrides)[0]}`,async()=>{
 const f=fixture(),before={...f.records.get('products/hellerup')};
 const result=await f.actions.createOrUpdateProduct(null,edit(overrides));
 assert.equal(result.ok,false);assert.equal(f.writes.length,0);assert.deepEqual(f.records.get('products/hellerup'),before);
});

function suggestion({allowed=true,translate}={}){
 const calls={access:[],translate:[],db:0};
 const mocks={'server-only':{},
  '@/lib/firebase-admin':{getAdminDb:()=>{calls.db++;throw Error('Firestore must not be used');}},
  '@/lib/access/orderfly-session':{requireOrderflyAccess:async(...args)=>{calls.access.push(args);if(!allowed)throw Error('forbidden');}},
  '@/ai/genkit':{ai:{definePrompt:()=>async({items})=>{calls.translate.push(items);return translate?translate(items):{output:{items:items.map(i=>({id:i.id,productName:i.productName&&'EN '+i.productName,description:i.description&&'EN '+i.description}))}};}}}};
 return{calls,suggest:loadTs('src/app/superadmin/products/translation-actions.ts',mocks).suggestProductTranslation};
}

test('suggestion translates the current Danish text with catalogue edit access and saves nothing',async()=>{
 const {calls,suggest}=suggestion();
 const result=await suggest({brandId:'b',locationIds:['l'],productName:'Husets sandwich',description:''});
 assert.deepEqual(result,{ok:true,suggestion:{productName:'EN Husets sandwich',description:''}});
 assert.deepEqual(calls.access,[['b',['l'],'orderfly.catalog:edit']]);
 assert.deepEqual(calls.translate,[[{id:'product',productName:'Husets sandwich',description:''}]]);
 assert.equal(calls.db,0);
});

test('suggestion for an all-location product checks brand-wide access',async()=>{
 const {calls,suggest}=suggestion();
 await suggest({brandId:'b',locationIds:[],productName:'Vand',description:'Koldt'});
 assert.deepEqual(calls.access,[['b',null,'orderfly.catalog:edit']]);
});

test('suggestion rejects unauthorized users before calling Gemini',async()=>{
 const {calls,suggest}=suggestion({allowed:false});
 const result=await suggest({brandId:'c',locationIds:['foreign'],productName:'Vand',description:''});
 assert.equal(result.ok,false);assert.equal(calls.translate.length,0);assert.equal(calls.db,0);
});

for(const input of [{productName:'',description:'  '},{productName:'x'.repeat(121),description:''},{productName:'Vand',description:'',extra:'x'}])test(`suggestion rejects empty, too long or unknown input ${JSON.stringify(input).slice(0,40)}`,async()=>{
 const {calls,suggest}=suggestion();
 const result=await suggest({brandId:'b',locationIds:['l'],...input});
 assert.equal(result.ok,false);assert.equal(calls.access.length,0);assert.equal(calls.translate.length,0);
});

test('a failed or empty Gemini answer gives the Danish retry message',async()=>{
 for(const translate of [()=>{throw Error('quota');},()=>({output:{items:[]}})]){
  const {calls,suggest}=suggestion({translate});
  const result=await suggest({brandId:'b',locationIds:['l'],productName:'Vand',description:''});
  assert.deepEqual(result,{ok:false,error:'Oversættelsen kunne ikke laves. Prøv igen.'});assert.equal(calls.db,0);
 }
});

function allergenActions(){
 const sets=[];
 const db={collection:()=>({doc:(id='new')=>({id,set:async(data,options)=>{sets.push({id,data,options});}})})};
 const actions=loadTs('src/app/superadmin/allergens/actions.ts',{'server-only':{},'next/cache':{revalidatePath:()=>{},revalidateTag:()=>{}},'next/navigation':{redirect:()=>{}},
  '@/lib/firebase-admin':{getAdminDb:()=>db},'@/lib/access/orderfly-session':{requirePlatformSuperuser:async()=>({superuser:true})}});
 return{sets,actions};
}
const allergenForm=values=>{const data=new FormData();for(const[k,v]of Object.entries(values))data.append(k,v);return data;};

test('allergen English name is saved, trimmed, and an empty field deletes it',async()=>{
 const {sets,actions}=allergenActions();
 await actions.createOrUpdateAllergen(null,allergenForm({id:'a',allergenName:'Mælk',isActive:'on',enAllergenName:' Milk '}));
 assert.deepEqual(sets[0].data.translations,{en:{allergenName:'Milk'}});assert.deepEqual(sets[0].options,{merge:true});
 await actions.createOrUpdateAllergen(null,allergenForm({id:'a',allergenName:'Mælk',isActive:'on',enAllergenName:''}));
 assert.equal(sets[1].data.translations?.constructor?.name,'DeleteTransform');
 assert.equal(Object.hasOwn(sets[1].data,'enAllergenName'),false);
});

test('allergen English name longer than 60 characters is rejected',async()=>{
 const {sets,actions}=allergenActions();
 const result=await actions.createOrUpdateAllergen(null,allergenForm({id:'a',allergenName:'Mælk',enAllergenName:'x'.repeat(61)}));
 assert.equal(result.error,true);assert.equal(sets.length,0);
});
