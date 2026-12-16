const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {loadTs}=require('../helpers/load-ts.cjs');
const {checkout}=require('../helpers/checkout-fixture.cjs');
const {basketTotals}=loadTs('src/lib/basket-totals.ts');
const {freeDeliveryDiscounts}=loadTs('src/lib/automatic-discounts.ts');
const {activeStandardDiscounts}=loadTs('src/lib/discount-activity.ts');
const {standardDiscountSchema}=loadTs('src/lib/standard-discount-schema.ts');
const {discountSchema}=loadTs('src/lib/discount-schema.ts');
const {discountReservationMessage}=loadTs('src/lib/discount-reservations.ts',{'@/lib/server/firestore-compat':{}});

const freeDelivery=minOrderValue=>({id:'fd',brandId:'b',locationIds:['l'],discountName:'Gratis levering',discountType:'free_delivery',discountMethod:'percentage',minOrderValue,isActive:true,orderTypes:['delivery'],activeDays:[],activeTimeSlots:[],timeSlotValidationType:'orderTime'});
const code={id:'d',code:'SAVE10',applicationType:'code',discountType:'percentage',discountValue:10,allowStacking:false};
const pizza={id:'p',cartItemId:'1',itemType:'product',productName:'Pizza',basePrice:100,price:100,quantity:1,toppings:[],categoryId:'pizza'};
const deliveryCustomer={street:'Testvej 1',zipCode:'2300',city:'København'};

test('PO decision 2: free delivery uses the subtotal before the code discount in the basket and at checkout',async()=>{
 assert.deepEqual(freeDeliveryDiscounts([freeDelivery(100),{...freeDelivery(50),discountType:'cart'}],100).map(d=>d.id),['fd']);
 assert.deepEqual(freeDeliveryDiscounts([freeDelivery(100)],99.99),[]);
 for(const [minimum,free] of [[100,true],[101,false]]){
  const basket=basketTotals({cartItems:[pizza],appliedDiscount:code,standardDiscounts:[freeDelivery(minimum)],deliveryType:'delivery',location:{deliveryFee:30},brand:{},includeBagFee:false});
  assert.equal(basket.voucherDiscount.amount,10);assert.equal(basket.freeDeliveryDiscountApplied,free);
  const f=await checkout({kind:'code',deliveryType:'delivery',discountOrderTypes:['delivery'],standardDiscounts:[freeDelivery(minimum)],
   locationOverrides:{deliveryFee:30},customerOverrides:deliveryCustomer,expectedCartDiscount:10,paymentOverrides:{deliveryFee:free?0:30}});
  assert.equal(f.result.success,true,f.result.error);
  const order=f.records.get('orders/ORD-TEST');
  assert.equal(order.paymentDetails.deliveryFee,free?0:30);
  assert.equal(order.paymentDetails.deliveryFee,basket.freeDeliveryDiscountApplied?0:basket.deliveryFee);
 }
 // One helper decides it everywhere; the managed quote reuses the same list (delivery-native-checkout.cjs).
 const actions=fs.readFileSync('src/app/checkout/actions.ts','utf8');
 assert.equal(actions.match(/freeDeliveryDiscounts\(/g).length,1);
 assert.match(actions,/freeDeliveryCampaignIds:freeDeliveryCampaigns\.map/);
 assert.doesNotMatch(actions,/discountType\s*===\s*'free_delivery'/);
});

test('a code the basket no longer qualifies for is refused in Danish and never silently charged',async()=>{
 const seed=[['discounts/d',{id:'d',brandId:'b',isActive:true,locationIds:['l'],orderTypes:['pickup'],activeDays:[],activeTimeSlots:[],discountType:'percentage',discountValue:10,code:'SAVE10',usedCount:0,usageLimit:0,perCustomerLimit:0,minOrderValue:150}]];
 const f=await checkout({kind:'code',seed});
 assert.equal(f.result.success,false);assert.match(f.result.error,/Minimumsbeløbet på 150,00 kr\. er ikke nået\./);
 assert.equal(f.events.includes('stripe'),false);
 const api=(await checkout({createOnly:true,seed})).actions;
 const refused=await api.validateDiscountAction('SAVE10','b','l',100,'pickup','test@example.test',['p'],100);
 assert.equal(refused.success,false);assert.match(refused.message,/Minimumsbeløbet/);
 // The client re-checks the applied code whenever the basket (items or quantities) changes.
 const client=fs.readFileSync('src/components/checkout/checkout-client.tsx','utf8');
 assert.match(client,/item\.quantity/);assert.match(client,/er fjernet, fordi kurven er ændret/);
});

test('codes are trimmed and the browser gets only the fields the basket prices with',async()=>{
 const seed=[['discounts/d',{id:'d',brandId:'b',isActive:true,locationIds:['l'],orderTypes:['pickup'],activeDays:[],activeTimeSlots:[],discountType:'percentage',discountValue:10,code:'SAVE10',usedCount:7,usageLimit:0,perCustomerLimit:0,assignedToCustomerId:undefined,applicationHistory:[{code:'OLD'}]}]];
 const api=(await checkout({createOnly:true,seed})).actions;
 const result=await api.validateDiscountAction('  save10 ','b','l',100,'pickup','test@example.test',['p'],100);
 assert.equal(result.success,true,result.message);
 assert.deepEqual(Object.keys(result.discount).sort(),['allowStacking','applicationType','code','discountType','discountValue','id']);
 for(const blank of ['   ','']) assert.equal((await api.validateDiscountAction(blank,'b','l',100,'pickup')).success,false);
});

test('legacy referenceId, missing lists and serialised timestamps never break the active filter',()=>{
 const now=new Date('2026-12-16T12:00:00Z');
 const legacy={id:'old',brandId:'b',discountName:'Gammel',discountType:'product',referenceId:'p',discountMethod:'percentage',discountValue:10,isActive:true,orderTypes:['pickup'],endDate:{_seconds:4102444800,_nanoseconds:0}};
 const [normalised]=activeStandardDiscounts([legacy],'pickup',now);
 assert.deepEqual(normalised.referenceIds,['p']);assert.deepEqual(normalised.activeDays,[]);assert.ok(normalised.endDate instanceof Date);
 assert.equal(normalised.referenceIds.includes('p'),true);
 assert.deepEqual(activeStandardDiscounts([{...legacy,orderTypes:undefined}],'pickup',now),[]);
 assert.deepEqual(activeStandardDiscounts([{...legacy,endDate:'not a date'}],'pickup',now),[]);
 assert.deepEqual(activeStandardDiscounts([{...legacy,endDate:{_seconds:946684800,_nanoseconds:0}}],'pickup',now),[]);
 // Friday 22:00–02:00 covers Saturday 01:00 (Copenhagen), via the shared schedule rule.
 const overnight={...legacy,activeDays:['friday'],activeTimeSlots:[{start:'22:00',end:'02:00'}]};
 assert.equal(activeStandardDiscounts([overnight],'pickup',new Date('2026-12-19T00:30:00Z')).length,1);
 assert.equal(activeStandardDiscounts([overnight],'pickup',new Date('2026-12-19T02:30:00Z')).length,0);
 // The server action no longer takes a test list that bypasses the filters.
 assert.doesNotMatch(fs.readFileSync('src/app/superadmin/standard-discounts/actions.ts','utf8'),/discountsForTest|pickupTime/);
 assert.equal(fs.existsSync('src/app/superadmin/discount-validation'),false);
});

test('standard discounts and codes validate dates and time slots; one code schema serves form and action',()=>{
 const base={brandId:'b',locationIds:['l'],discountName:'Kurv',discountType:'cart',discountMethod:'percentage',discountValue:10,minOrderValue:100,orderTypes:['pickup'],timeSlotValidationType:'orderTime'};
 assert.equal(standardDiscountSchema.safeParse(base).success,true);
 const ended=standardDiscountSchema.safeParse({...base,startDate:new Date('2026-12-20'),endDate:new Date('2026-12-19')});
 assert.equal(ended.success,false);assert.equal(ended.error.issues[0].message,'Slutdatoen skal være på eller efter startdatoen.');
 for(const slot of [{start:'25:00',end:'26:00'},{start:'',end:'10:00'},{start:'10:00'},{start:'10:00',end:'10:00'}])
  assert.equal(standardDiscountSchema.safeParse({...base,activeTimeSlots:[slot]}).success,false,JSON.stringify(slot));
 assert.equal(standardDiscountSchema.safeParse({...base,activeTimeSlots:[{start:'22:00',end:'02:00'}]}).success,true);
 // Marketing Display fields are gone; old values are dropped harmlessly.
 const parsed=standardDiscountSchema.parse({...base,discountImageUrl:'not a url',discountHeading:'x'});
 assert.equal('discountImageUrl' in parsed,false);assert.equal('discountHeading' in parsed,false);
 assert.doesNotMatch(fs.readFileSync('src/components/superadmin/standard-discount-form-page.tsx','utf8'),/Marketing Display|discountImageUrl/);
 const codeBase={brandId:'b',locationIds:['l'],code:'  summer ',discountType:'percentage',discountValue:10,orderTypes:['pickup'],usageLimit:0,perCustomerLimit:0};
 assert.equal(discountSchema.parse(codeBase).code,'SUMMER');
 assert.equal(discountSchema.safeParse({...codeBase,startDate:'2026-12-20',endDate:'2026-12-19'}).success,false);
 assert.equal(discountSchema.safeParse({...codeBase,activeTimeSlots:[{start:'9:00',end:'10:00'}]}).success,false);
 for(const file of ['src/components/superadmin/discount-form-page.tsx','src/app/superadmin/discounts/actions.ts']){
  const source=fs.readFileSync(file,'utf8');
  assert.match(source,/import \{ discountSchema \} from '@\/lib\/discount-schema'/);assert.doesNotMatch(source,/z\.object\(/);
 }
});

test('reservation errors reach customers in Danish',()=>{
 assert.equal(discountReservationMessage(Error('Discount usage limit reached or reserved by another checkout')),'Rabatten er brugt op eller i gang i en anden betaling. Prøv igen om lidt, eller fjern rabatkoden.');
 for(const internal of [Error('Reservation scope mismatch'),Error('Firestore unavailable'),'x']) assert.match(discountReservationMessage(internal),/^Ordren kunne ikke reserveres/);
});

class AuthorityError extends Error { constructor(code,status=403){super(code);this.status=status;} }
function customerActions({customerAccess=true}={}){
 const checks=[],queries=[];
 const rows={c1:{brandId:'b',fullName:'Ann',email:'ann@example.dk',normalizedEmail:'ann@example.dk'},foreign:{brandId:'x',fullName:'Other',email:'o@example.dk'}};
 const query=(filters=[])=>({where:(k,op,v)=>query([...filters,[k,v]]),limit:n=>({get:async()=>{queries.push({filters,limit:n});return {docs:Object.entries(rows).filter(([,r])=>filters.every(([k,v])=>r[k]===v)).map(([id,r])=>({id,data:()=>r}))};}}),
  get:async()=>{throw Error('unbounded customer read');}});
 const db={collection:()=>({...query(),doc:id=>({get:async()=>({id,exists:id in rows,data:()=>rows[id]})})})};
 const api=loadTs('src/app/superadmin/discounts/actions.ts',{
  'next/cache':{revalidatePath(){}},'next/navigation':{redirect(){}},'firebase-admin/firestore':{Timestamp:{}},
  '@/lib/firebase-admin':{getAdminDb:()=>db},'@/lib/access/authority':{AuthorityError},'@/lib/access/scoped-data':{},
  '@/lib/marketing/config':{},'@/lib/server/promotion-timestamp':{},'@/lib/discount-record':{},
  '@/lib/access/orderfly-session':{requireOrderflyAccess:async(brandId,locations,permission)=>{checks.push(permission);if(permission==='orderfly.customers:view'&&!customerAccess)throw new AuthorityError('forbidden');}},
 });
 return {api,checks,queries};
}
test('the discount customer picker needs customer access and searches a bounded exact e-mail',async()=>{
 const denied=customerActions({customerAccess:false});
 assert.deepEqual(await denied.api.getDiscountCustomers('b','ann@example.dk','c1'),{available:false,customers:[]});
 assert.deepEqual(denied.checks,['orderfly.discounts:view','orderfly.customers:view']);assert.deepEqual(denied.queries,[]);
 const allowed=customerActions();
 assert.deepEqual(await allowed.api.getDiscountCustomers('b'),{available:true,customers:[]});
 assert.deepEqual(allowed.queries,[]);
 const found=await allowed.api.getDiscountCustomers('b',' ANN@example.dk ','foreign');
 assert.deepEqual(found.customers,[{id:'c1',name:'Ann',email:'ann@example.dk'}]);
 assert.ok(allowed.queries.length===2&&allowed.queries.every(q=>q.limit===10&&q.filters[0][0]==='brandId'&&q.filters[0][1]==='b'));
 assert.deepEqual((await allowed.api.getDiscountCustomers('b','','c1')).customers.map(c=>c.id),['c1']);
 assert.deepEqual(await allowed.api.getDiscountCustomers('../b'),{available:false,customers:[]});
});
