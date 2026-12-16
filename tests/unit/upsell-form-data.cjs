const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
function load(path,mocks={}) {
  const mod={exports:{}};
  const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  new Function('require','module','exports',code)(name=>name in mocks ?mocks[name]:name==='@/lib/server/menu-products'?{}:name==='@/lib/server/upsell-linked-options'?require('../helpers/load-ts.cjs').loadTs('src/lib/server/upsell-linked-options.ts'):name==='@/lib/server/upsell-cart'?require('../helpers/load-ts.cjs').loadTs('src/lib/server/upsell-cart.ts'):name==='@/lib/upsell-rules'?require('../helpers/load-ts.cjs').loadTs('src/lib/upsell-rules.ts'):name==='@/app/superadmin/standard-discounts/actions'?{getActiveStandardDiscounts:async()=>[]}:name.includes('promotion-timestamp')?require('../helpers/load-ts.cjs').loadTs('src/lib/server/promotion-timestamp.ts',{'server-only':{}}):name.includes('promotion-calendar')?require('../helpers/load-ts.cjs').loadTs('src/lib/promotion-calendar.ts'):name.startsWith('@/lib/')?require('../helpers/load-ts.cjs').loadTs(`src/${name.slice(2)}.ts`,{'server-only':{}}):require(name),mod,mod.exports);
  return mod.exports;
}
const {upsellFormData}=load('src/lib/upsell-form-data.ts');
const serialization=load('src/lib/upsell-serialization.ts');
const {UpsellValidationFeedback}=load('src/components/superadmin/upsell-validation-feedback.tsx');
const {renderToStaticMarkup}=require('react-dom/server');
const values={excludeProductIds:['p3'],excludeCategoryIds:['drinks'],excludeComboIds:['menu'],brandId:'brand-cph',locationIds:['location-m3'],upsellName:'Andre købte også',description:'',imageUrl:'',offerType:'product',offerProductIds:['p1','p2'],offerCategoryIds:[],discountType:'none',isActive:true,orderTypes:['pickup','delivery'],activeDays:['monday'],tags:['Popular'],triggerConditions:[{id:'t1',type:'cart_value_over',referenceId:'100'}],activeTimeSlots:[{start:'11:00',end:'22:00'}],startDate:new Date('2026-09-07T09:00:00Z')};
test('controlled create values satisfy the real server parser and persist native IDs',async()=>{
  let saved;
  const api=load('src/app/superadmin/upsells/actions.ts',{
    '@/lib/upsell-serialization':serialization,
    '@/lib/access/orderfly-session':{verifiedOrderflyIdentity:async()=>({provider:'firebase',subject:'actor'})},
    '@/lib/access/location-catalog':{},
    '@/lib/access/scoped-data':{getScopedDocument:async(_,id)=>({data:()=>({brandId:id==='foreign'?'other':'brand-cph',locationIds:['location-m3']})}),mutateScopedDocument:async(collection,id,permission,scope,update)=>{assert.equal(collection,'upsells');assert.equal(permission,'orderfly.catalog:create');assert.equal(scope,'locations');saved=await update(null,{get:async()=>({exists:true,data:()=>({brandId:'brand-cph'})})});const check=v=>{assert.notEqual(v,undefined);if(v&&typeof v==='object')Object.values(v).forEach(check);};check(saved);}},
    '@/lib/promotion-rules':{},'next/cache':{revalidatePath:()=>{}},'next/navigation':{redirect:()=>{throw Error('REDIRECT');}},'../products/actions':{},
    '@/lib/firebase-admin':{admin:{firestore:{Timestamp:{now:()=>0,fromDate:d=>d.toISOString()}}},getAdminDb:()=>({collection:()=>({doc:()=>({id:'new-upsell',set:async data=>{const check=v=>{assert.notEqual(v,undefined,'Firestore rejects undefined');if(v && typeof v==='object')Object.values(v).forEach(check);};check(data);saved=data;}})})})},
  });
  await assert.rejects(api.createOrUpdateUpsell(null,upsellFormData(values)),/REDIRECT/);
  assert.equal(saved.brandId,'brand-cph');
  await assert.rejects(api.createOrUpdateUpsell(null,upsellFormData({...values,afterUpsellId:'parent',controlPercent:15,automaticBadges:false,badgeOverrides:{p1:'none',p2:'recommended'}})),/REDIRECT/);
  assert.equal(saved.afterUpsellId,'parent');assert.equal(saved.controlPercent,15);assert.equal(saved.automaticBadges,false);assert.deepEqual(saved.badgeOverrides,{p1:'none',p2:'recommended'});
  const prior=saved;const invalidParent=await api.createOrUpdateUpsell(null,upsellFormData({...values,afterUpsellId:'foreign'}));assert.equal(invalidParent.error,true);assert.equal(saved,prior);
  for(const k of ['excludeProductIds','excludeCategoryIds','excludeComboIds'])assert.deepEqual(saved[k],values[k]);
  assert.deepEqual(saved.locationIds,['location-m3']);
  assert.deepEqual(saved.offerProductIds,['p1','p2']);
  assert.deepEqual(saved.orderTypes,['pickup','delivery']);
  assert.deepEqual(saved.triggerConditions,values.triggerConditions);
  assert.deepEqual(saved.activeTimeSlots,values.activeTimeSlots);
  assert.equal(saved.startDate.toDate().toISOString(),'2026-09-06T22:00:00.000Z'); // September 7 starts at Copenhagen midnight.
  await assert.rejects(api.createOrUpdateUpsell(null,upsellFormData({...values,imageUrl:undefined,description:undefined,discountValue:undefined})),/REDIRECT/);
  assert.equal(saved.imageUrl,null);assert.equal(saved.description,null);
  assert.equal('discountValue' in saved,false);assert.equal(saved.createdAt,0);
  saved=null;
  const invalid=await api.createOrUpdateUpsell(null,upsellFormData({...values,locationIds:[]}));
  assert.equal(invalid.error,true);assert.equal(saved,null);
  assert.ok(invalid.errors.some(e=>e.path[0]==='locationIds'));
  const missingTrigger=await api.createOrUpdateUpsell(null,upsellFormData({...values,triggerConditions:[]}));
  assert.equal(missingTrigger.error,true);assert.equal(saved,null);
  const summary=renderToStaticMarkup(UpsellValidationFeedback({state:missingTrigger}));
  const inline=renderToStaticMarkup(UpsellValidationFeedback({state:missingTrigger,field:'triggerConditions'}));
  assert.match(summary,/role="alert"/);
  assert.match(summary,/At least one trigger condition is required/);
  assert.match(inline,/id="triggerConditions-error"/);
  assert.match(inline,/At least one trigger condition is required/);
  await assert.rejects(api.createOrUpdateUpsell(null,upsellFormData(values)),/REDIRECT/);
  assert.deepEqual(saved.locationIds,['location-m3']);
});
test('persistent feedback renders non-validation failures and disappears on success',()=>{
  assert.match(renderToStaticMarkup(UpsellValidationFeedback({state:{error:true,message:'Unable to save. Try again.'}})),/Unable to save/);
  assert.equal(renderToStaticMarkup(UpsellValidationFeedback({state:null})), '');
  assert.equal(renderToStaticMarkup(UpsellValidationFeedback({state:{error:false,message:'Saved'}})), '');
});
test('existing upsell and nested related data expose Dates rather than Firestore prototypes',async()=>{
  class Timestamp {toDate(){return new Date('2026-09-07T10:00:00Z');}}
  const api=load('src/app/superadmin/upsells/actions.ts',{
    '@/lib/access/orderfly-session':{},'@/lib/access/location-catalog':{},
    '@/lib/access/scoped-data':{getScopedDocument:async()=>({id:'existing',data:()=>({brandId:'b',startDate:new Timestamp(),createdAt:new Timestamp(),nested:{updatedAt:new Timestamp()}})})},
    '@/lib/upsell-serialization':serialization,'@/lib/promotion-rules':{},'next/cache':{},'next/navigation':{},'../products/actions':{},
    '@/lib/firebase-admin':{getAdminDb:()=>({collection:()=>({doc:()=>({get:async()=>({id:'existing',exists:true,data:()=>({brandId:'b',startDate:new Timestamp(),createdAt:new Timestamp(),nested:{updatedAt:new Timestamp()}})})})})})},
  });
  const upsell=await api.getUpsellById('existing');
  assert.ok(upsell.startDate instanceof Date);assert.ok(upsell.createdAt instanceof Date);
  assert.ok(upsell.nested.updatedAt instanceof Date);assert.equal(upsell.id,'existing');
});
test('edit includes locked brand and preserves category offer / unchecked activation',()=>{
  const data=upsellFormData({...values,isActive:false,offerType:'category',offerCategoryIds:['c1'],offerProductIds:[],discountType:'percentage',discountValue:10},'existing');
  assert.equal(data.get('id'),'existing');assert.equal(data.get('brandId'),'brand-cph');
  assert.equal(data.has('isActive'),false);assert.equal(data.get('discountValue'),'10');
  assert.deepEqual(data.getAll('offerCategoryIds'),['c1']);assert.deepEqual(data.getAll('offerProductIds'),[]);
});
test('actual form prevents native reset, keeps Hellerup on failed submit and retries',()=>{
  const path='src/components/superadmin/upsell-form-page.tsx';
  const ui=new Proxy({}, {get:(_,key)=>key});
  const mocks=Object.fromEntries([...fs.readFileSync(path,'utf8').matchAll(/from ['"]([^'"]+)['"]/g)].map(m=>[m[1],ui]));
  let pending=false, serverState=null, attempts=[];
  const draft=structuredClone(values);
  const form={control:{},watch:key=>draft[key],getValues:()=>draft,setValue:(key,value)=>draft[key]=value,formState:{}};
  Object.assign(mocks,{
    zod:require('zod'),'@hookform/resolvers/zod':{zodResolver:()=>{}},
    'react-hook-form':{useForm:()=>form,useFieldArray:()=>({fields:[]})},
    react:{useEffect:()=>{},useMemo:fn=>fn(),useState:v=>[v,()=>{}],useTransition:()=>[pending,fn=>fn()],useActionState:()=>[serverState,data=>{attempts.push(data);serverState={error:true,message:'Correct trigger'};},pending]},
    '@/hooks/use-toast':{useToast:()=>({toast:()=>{}})},'@/lib/upsell-form-data':{upsellFormData},
  });
  const {UpsellFormPage}=load(path,mocks);
  const render=()=>UpsellFormPage({brands:[],locations:[],products:[],categories:[]}).props.children;
  let prevented=0;
  const event={preventDefault:()=>{prevented++;}};
  const first=render();assert.equal(first.props.action,undefined);
  const findFeedback=node=>{
    if(!node || typeof node!=='object')return [];
    if(Array.isArray(node))return node.flatMap(findFeedback);
    return [...(node.type==='UpsellValidationFeedback'?[node]:[]),...findFeedback(node.props?.children)];
  };
  const mounted=findFeedback(first);
  assert.equal(mounted.length,2,'form must mount both summary and inline feedback');
  assert.ok(mounted.some(node=>node.props.field==='triggerConditions'));
  first.props.onSubmit(event);
  assert.equal(prevented,1);assert.deepEqual(draft.locationIds,['location-m3']);
  render().props.onSubmit(event);
  assert.equal(attempts.length,2);
  assert.deepEqual(attempts[1].getAll('locationIds'),['location-m3']);
  pending=true;render().props.onSubmit(event);assert.equal(attempts.length,2);
});

test('upsell administration rejects denied access without touching business data',async()=>{
 const deny=async()=>{throw Error('forbidden');};
 const api=load('src/app/superadmin/upsells/actions.ts',{
  '@/lib/upsell-serialization':serialization,'@/lib/promotion-rules':{},'next/cache':{},'next/navigation':{},'../products/actions':{},
  '@/lib/access/orderfly-session':{verifiedOrderflyIdentity:deny},'@/lib/access/location-catalog':{listLocationCatalog:deny},
  '@/lib/access/scoped-data':{getScopedDocument:deny,listScopedDocuments:deny,mutateScopedDocument:deny},
  '@/lib/firebase-admin':{getAdminDb:()=>({})},
 });
 assert.equal((await api.createOrUpdateUpsell(null,upsellFormData(values))).error,true);
 assert.equal((await api.deleteUpsell('existing')).error,true);
 await assert.rejects(api.getUpsellById('existing'),/forbidden/);
 await assert.rejects(api.getUpsells(),/forbidden/);
 await assert.rejects(api.getProductsForBrand('b'),/forbidden/);
 await assert.rejects(api.getCategoriesForBrand('b'),/forbidden/);
});
