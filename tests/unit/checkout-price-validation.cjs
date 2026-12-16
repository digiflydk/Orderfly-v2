const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const {loadTs}=require('../helpers/load-ts.cjs');
function load(path,mocks={}) {
 const mod={exports:{}};
 const code=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','module','exports',code)(name=>['./money','@/lib/money'].includes(name)?require('../helpers/load-ts.cjs').loadTs('src/lib/money.ts'):name === '@/lib/server/firestore-compat' && mocks['firebase/firestore'] ? {...mocks['firebase/firestore'],db:mocks['@/lib/firebase']?.db} : name in mocks ?mocks[name]:require(name),mod,mod.exports);return mod.exports;
}
const rules=load('src/lib/promotion-rules.ts');
const pricing=loadTs('src/lib/checkout-price-validation.ts');
const automatic=load('src/lib/automatic-discounts.ts');
const scope={brandId:'b',locationId:'l',deliveryType:'pickup',now:new Date('2026-09-07T10:00:00Z')};
const catalog=[{id:'p',categoryId:'pizza',tags:[],price:100,isCombo:false}];
const item={id:'p',name:'Pizza',quantity:3,unitPrice:100,totalPrice:300};
const offer={id:'d',brandId:'b',locationIds:['l'],isActive:true,orderTypes:['pickup'],activeDays:[],activeTimeSlots:[],discountType:'product',referenceIds:['p'],discountMethod:'percentage',discountValue:20};
test('rejects manipulated unit and line prices independently of eligibility or campaign existence',()=>{
 for(const offers of [[],[offer],[{...offer,discountMethod:'buy_x_pay_y',buyQuantity:3,payQuantity:2}]]) {
  for(const patch of [{unitPrice:1,totalPrice:3},{unitPrice:100,totalPrice:1},{unitPrice:1,totalPrice:300},{unitPrice:NaN},{totalPrice:Infinity},{quantity:1.5}]) {
   assert.throws(()=>pricing.validateCheckoutPrices([{...item,...patch}],catalog,offers,[],scope));
  }
 }
 assert.throws(()=>pricing.validateCheckoutPrices([{...item,unitPrice:1,totalPrice:3}],[{...catalog[0],isCombo:true}],[],[],scope));
});
test('accepts genuine product/category discounts and base prices, rejects expired and cross-scope discounts',()=>{
 pricing.validateCheckoutPrices([item],catalog,[],[],scope);
 pricing.validateCheckoutPrices([{...item,unitPrice:80,totalPrice:240}],catalog,[offer],[],scope);
 pricing.validateCheckoutPrices([{...item,unitPrice:70,totalPrice:210}],catalog,[{...offer,discountType:'category',referenceIds:['pizza'],discountMethod:'fixed_amount',discountValue:30}],[],scope);
 for(const patch of [{isActive:false},{brandId:'foreign'},{locationIds:['other']},{endDate:new Date('2000-01-01')}]) assert.throws(()=>pricing.validateCheckoutPrices([{...item,unitPrice:80,totalPrice:240}],catalog,[{...offer,...patch}],[],scope));
});
test('accepts triggered upsell price but rejects untriggered, self-triggered or excessive reduction',()=>{
 const upsell={...offer,discountType:'percentage',discountValue:10,offerType:'product',offerProductIds:['soda'],offerCategoryIds:[],triggerConditions:[{type:'product_in_cart',referenceId:'p'}]};
 const soda={id:'soda',name:'Soda',quantity:1,unitPrice:22.5,totalPrice:22.5};
 const sodaCatalog={id:'soda',categoryId:'drink',tags:[],price:25,isCombo:false};
 pricing.validateCheckoutPrices([item,soda],[...catalog,sodaCatalog],[],[upsell],scope);
 assert.throws(()=>pricing.validateCheckoutPrices([soda],[sodaCatalog],[],[upsell],scope));
 assert.throws(()=>pricing.validateCheckoutPrices([item,{...soda,unitPrice:1,totalPrice:1}],[...catalog,sodaCatalog],[],[upsell],scope));
 assert.throws(()=>pricing.validateCheckoutPrices([soda],[sodaCatalog],[],[{...upsell,triggerConditions:[{type:'product_in_cart',referenceId:'soda'}]}],scope));
});
test('actual checkout action rejects tampering before side effects, allows valid discounted line past validation',async()=>{
 const path='src/app/checkout/actions.ts';
 const mocks=Object.fromEntries([...fs.readFileSync(path,'utf8').matchAll(/from ['"]([^'"]+)['"]/g)].map(m=>[m[1],{}]));
 let identityCalls=0;let writes=0;
 Object.assign(mocks,{
  // External request cookies are absent; execute the real card calculation so
  // this pricing fixture still traverses the production no-entitlement path.
  'next/headers':{cookies:async()=>({get:()=>undefined})},
  '@/lib/loyalty/discount-card/checkout':loadTs('src/lib/loyalty/discount-card/checkout.ts',{'server-only':{}}),
  '@/lib/checkout-price-validation':pricing,'@/lib/promotion-rules':rules,'@/lib/automatic-discounts':automatic,
  '@/lib/customer-identity':loadTs('src/lib/customer-identity.ts'),
  '@/lib/synthetic-product':loadTs('src/lib/synthetic-product.ts'),
  '@/lib/catalog/read-model':loadTs('src/lib/catalog/read-model.ts'),
  '@/lib/checkout-schema':loadTs('src/lib/checkout-schema.ts'),
  '@/lib/merchant-payment-methods':loadTs('src/lib/merchant-payment-methods.ts'),
  '@/lib/checkout-items':loadTs('src/lib/checkout-items.ts'),
  '@/lib/fulfillment-time':loadTs('src/lib/fulfillment-time.ts'),
  stripe:{default:class Stripe {}},'@/lib/firebase':{db:{}},
  '@/lib/checkout-customer-identity':{findCheckoutCustomer:async()=>{if(++identityCalls===2)throw Error('AFTER_PRICE_VALIDATION');return {ref:{id:'c'},exists:()=>true,data:()=>({brandId:'b',email:'test@example.test',normalizedEmail:'test@example.test'})};}},
  '@/lib/checkout-public-error':loadTs('src/lib/checkout-public-error.ts'),
  '@/lib/server/payment-settings':{getActiveStripeSecretKey:async()=> 'test-placeholder'},
  '@/lib/payments/merchant-agreement':{resolveMerchantAgreement:async()=>({provider:'stripe',binding:{provider:'stripe',mode:'test',owner:{brandId:'b',locationId:'l'},reference:`projects/orderfly-39325/secrets/orderfly-stripe-${'a'.repeat(64)}-test/versions/1`,revision:1},credentials:{secretKey:'sk_test_fixture',publishableKey:'pk_test_fixture',webhookSecret:'whsec_fixture'}})},
  '@/lib/url':{getOrigin:async()=> 'https://example.test'},'@/lib/brand-subdomain':loadTs('src/lib/brand-subdomain.ts'),
  '@/app/superadmin/brands/actions':{getBrandById:async()=>({id:'b',slug:'brand'})},
  '@/app/superadmin/locations/actions':{getLocationById:async()=>({id:'l',brandId:'b',slug:'location',isActive:true,deliveryTypes:['pickup'],allowPreOrder:true,prep_time:20,delivery_time:20,openingHours:Object.fromEntries(['monday','tuesday','wednesday','thursday','friday','saturday','sunday'].map(day=>[day,{isOpen:true,open:'12:00',close:'22:00'}]))})},
  '@/app/superadmin/standard-discounts/actions':{getActiveStandardDiscounts:async()=>[offer]},
  'firebase/firestore':{doc:(_,collection,id)=>({collection,id}),getDoc:async ref=>({id:ref.id,exists:()=>ref.collection==='products',data:()=>({brandId:'b',locationIds:['l'],categoryId:'pizza',price:100,isActive:true,productName:'Pizza'})}),collection:()=>({}),where:()=>({}),query:()=>({}),getDocs:async()=>({docs:[]}),setDoc:async()=>{writes++;}},
 });
 const api=load(path,mocks);
 // The action logs the stage it failed in; 'customer' proves the price check was passed.
 let stages=[];const logError=console.error;
 async function run(line){identityCalls=0;stages=[];console.error=(...a)=>{try{const e=JSON.parse(a[0]);if(e.event==='checkout_failed')stages.push(e.stage);}catch{logError(...a);}};try{return await runAction(line);}finally{console.error=logError;}}
 async function runAction(line){return api.createStripeCheckoutSessionAction([line],{email:'test@example.test',name:'Test',phone:'12345678',subscribeToNewsletter:false,acceptTerms:true},'pickup','b','l',{subtotal:300,deliveryFee:0,discountTotal:0,tips:0,taxes:0},null,'brand','location');}
 const bad=await run({...item,unitPrice:1,totalPrice:3});assert.equal(bad.success,false);assert.match(bad.error,/Basket prices/);assert.equal(identityCalls,1);assert.equal(writes,0);assert.deepEqual(stages,['validation']);
 // Customer persistence failures now return a safe public error rather than the
 // injected internal exception. Failing in the customer stage proves the valid price passed
 // validation (the price check's customer lookup is reused, not repeated), while no customer/order write was attempted.
 const valid=await run({...item,unitPrice:80,totalPrice:240});assert.equal(valid.success,false);assert.equal(valid.retryable,true);assert.equal(identityCalls,1);assert.deepEqual(stages,['customer']);assert.equal(writes,0);
});

// PO decision 2026-12-16: an upsell discounts at most as many units as trigger it; more are charged at the normal price.
const capUpsell={...offer,id:'u',discountType:'percentage',discountValue:50,offerType:'product',offerProductIds:['soda'],offerCategoryIds:[],triggerConditions:[{type:'product_in_cart',referenceId:'p'}]};
const sodaLine={id:'soda',categoryId:'drink',tags:[],price:25,isCombo:false};
const pizzas=quantity=>({id:'p',name:'Pizza',quantity,unitPrice:100,totalPrice:100*quantity});
const sodas=(quantity,unitPrice=12.5,upsellId='u')=>({id:'soda',name:'Soda',upsellId,quantity,unitPrice,totalPrice:unitPrice*quantity});
test('upsell price covers at most the triggering units, excess units must be at the normal price',()=>{
 const rows=new Set();
 assert.deepEqual(pricing.validateCheckoutPrices([pizzas(2),sodas(2)],[...catalog,sodaLine],[],[capUpsell],scope,rows),['u']);
 assert.deepEqual([...rows],[1]);
 assert.throws(()=>pricing.validateCheckoutPrices([pizzas(1),sodas(3)],[...catalog,sodaLine],[],[capUpsell],scope),/højst 1 stk/,'100 colas for one pizza');
 // The same units split across lines draw on one allowance per campaign.
 assert.throws(()=>pricing.validateCheckoutPrices([pizzas(1),sodas(1),{...sodas(1),upsellId:undefined}],[...catalog,sodaLine,sodaLine],[],[capUpsell],scope),/højst 0 stk|Basket prices/);
 // Excess at the normal price in its own line is accepted; only the discounted line is counted as upsell revenue.
 rows.clear();
 pricing.validateCheckoutPrices([pizzas(1),sodas(1),sodas(2,25,undefined)],[...catalog,sodaLine,sodaLine],[],[capUpsell],scope,rows);
 assert.deepEqual([...rows],[1]);assert.equal(pricing.verifiedUpsellAmount([pizzas(1),sodas(1),sodas(2,25,undefined)],rows),12.5);
 // A campaign without a discount is not capped.
 pricing.validateCheckoutPrices([pizzas(1),sodas(5,25)],[...catalog,sodaLine],[],[{...capUpsell,discountType:'none',discountValue:undefined}],scope);
});
test('cart restore keeps the offer price for the capped units and moves the excess to a normal-price line',()=>{
 const f=require('../helpers/cart-fixture.cjs');
 const soda={id:'soda',brandId:'b',locationIds:['l'],isActive:true,productName:'Soda',price:25,categoryId:'drink'};
 const c={...f.catalog(),products:[structuredClone(f.product),soda],upsells:[{...capUpsell,triggerConditions:[{type:'product_in_cart',referenceId:'pizza'}]}]};
 const choices=[{...f.choice,quantity:1},{id:'soda',cartItemId:'soda-line',upsellId:'u',itemType:'product',quantity:3,toppings:[],offered:true}];
 const {items}=f.restoreCartItems(choices,c,f.scope);
 assert.deepEqual(items.map(i=>[i.cartItemId,i.quantity,i.price,i.upsellId]),[['line',1,75,undefined],['soda-line',1,12.5,'u'],['soda-line-1',2,25,undefined]]);
 // Restoring the result again is stable and the checkout accepts it.
 const again=f.restoreCartItems(f.cartChoices(items),c,f.scope).items;
 assert.deepEqual(again.map(i=>[i.cartItemId,i.quantity,i.price]),items.map(i=>[i.cartItemId,i.quantity,i.price]));
 const {checkoutItems}=loadTs('src/lib/checkout-items.ts');
 const lines=[{id:'pizza',categoryId:'pizza',tags:[],price:75,isCombo:false},sodaLine,sodaLine];
 assert.deepEqual(pricing.validateCheckoutPrices(checkoutItems(again),lines,[],c.upsells,f.scope),['u']);
 // More pizzas raise the allowance: the offer line grows back only through the customer's own choice.
 const more=f.restoreCartItems([{...f.choice,quantity:3},{...choices[1]}],c,f.scope).items;
 assert.deepEqual(more.map(i=>[i.quantity,i.price]),[[3,75],[3,12.5]]);
});
test('schedules: time slots past midnight belong to the day they start; dates fail closed',()=>{
 const {scheduledNow}=loadTs('src/lib/promotion-schedule.ts');
 const at=iso=>new Date(iso); // Copenhagen is UTC+1 in December.
 const night={activeDays:['friday'],activeTimeSlots:[{start:'22:00',end:'02:00'}]};
 assert.equal(scheduledNow(night,at('2026-12-18T22:30:00Z')),true,'Friday 23:30');
 assert.equal(scheduledNow(night,at('2026-12-19T00:30:00Z')),true,'Saturday 01:30 is still Friday night');
 assert.equal(scheduledNow(night,at('2026-12-19T02:30:00Z')),false,'Saturday 03:30');
 assert.equal(scheduledNow(night,at('2026-12-18T00:30:00Z')),false,'Friday 01:30 belongs to Thursday night');
 assert.equal(scheduledNow({activeTimeSlots:[{start:'11:00',end:'15:00'}]},at('2026-12-18T13:00:00Z')),true);
 assert.equal(scheduledNow({startDate:'not a date'},at('2026-12-18T13:00:00Z')),false);
 assert.equal(scheduledNow({startDate:{_seconds:Date.parse('2026-12-19T00:00:00Z')/1000},endDate:null},at('2026-12-18T13:00:00Z')),false);
 assert.equal(scheduledNow({startDate:'',endDate:'2026-12-31T00:00:00Z'},at('2026-12-18T13:00:00Z')),true);
 // The checkout uses the same rule for an upsell running past midnight.
 const late={...scope,now:at('2026-12-19T00:30:00Z')};
 pricing.validateCheckoutPrices([pizzas(1),sodas(1)],[...catalog,sodaLine],[],[{...capUpsell,...night}],late);
 assert.throws(()=>pricing.validateCheckoutPrices([pizzas(1),sodas(1)],[...catalog,sodaLine],[],[{...capUpsell,...night,activeDays:['saturday']}],late));
});
test('a line is priced by the upsell whose units it claims, and legacy upsells without scope lists are ignored (#974 review)',()=>{
 const base={...offer,discountType:'percentage',offerType:'product',offerProductIds:['soda'],offerCategoryIds:[],triggerConditions:[{type:'product_in_cart',referenceId:'p'}]};
 const a={...base,id:'A',discountValue:50},b={...base,id:'B',discountValue:10};
 const pizza={...item,quantity:1,totalPrice:100},sodaCatalog={id:'soda',categoryId:'drink',tags:[],price:25,isCombo:false};
 const soda=(upsellId,unitPrice)=>({id:'soda',name:'Soda',quantity:1,unitPrice,totalPrice:unitPrice,upsellId});
 const lines=[...catalog,sodaCatalog,sodaCatalog];
 assert.throws(()=>pricing.validateCheckoutPrices([pizza,soda('B',12.5),soda('A',12.5)],lines,[],[a,b],scope));
 pricing.validateCheckoutPrices([pizza,soda('B',22.5),soda('A',12.5)],lines,[],[a,b],scope);
 const legacy={...a};delete legacy.locationIds;delete legacy.orderTypes;
 pricing.validateCheckoutPrices([pizza,soda(undefined,25)],[...catalog,sodaCatalog],[],[legacy],scope);
 assert.throws(()=>pricing.validateCheckoutPrices([pizza,soda('A',12.5)],[...catalog,sodaCatalog],[],[legacy],scope));
 const partial={...a};delete partial.offerCategoryIds;delete partial.triggerConditions;
 pricing.validateCheckoutPrices([pizza,soda(undefined,25)],[...catalog,sodaCatalog],[],[partial],scope);
 assert.throws(()=>pricing.validateCheckoutPrices([pizza,soda('A',12.5)],[...catalog,sodaCatalog],[],[partial],scope));
});
