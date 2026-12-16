const {test}=require('node:test');
const assert=require('node:assert/strict');
const {fixture,formData,brand,location}=require('../helpers/brand-location-fixture.cjs');
const redirected=result=>assert.rejects(result,error=>error.digest?.startsWith('NEXT_REDIRECT;'));
const owned={...location,brandId:'b'};
const seed=(...rows)=>[['brands/b',{...brand}],['brands/c',{...brand,id:'c',name:'CPH QA',slug:'cph-qa',companyRegNo:'87654321'}],['locations/l',structuredClone(owned)],...rows];
const audits=f=>[...f.records.entries()].filter(([key])=>key.startsWith('auditLogs/')).map(([,value])=>value);

// #972 finding 1: deleting a referenced location would lock every record that points at it.
for(const [label,row] of [
 ['produkter',['products/p',{brandId:'b',locationIds:['l']}]],
 ['kategorier',['categories/k',{brandId:'b',locationIds:['other','l']}]],
 ['tilvalg',['toppings/t',{groupId:'g',locationIds:['l']}]],
 ['upsells',['upsells/u',{brandId:'b',locationIds:['l']}]],
 ['QR-koder',['qrCodes/q',{brandId:'b',locationId:'l'}]],
 ['ordrer',['orders/o',{brandId:'b',locationId:'l',status:'Delivered'}]],
 ['printere',['locations/l/printers/p1',{name:'Køkken'}]],
 ['terminal-login',['terminalCredentials/l',{username:'kasse'}]],
 ['QR-menukort',['brands/b/menuCards/l',{revision:1}]],
])test(`a location used by ${label} cannot be deleted`,async()=>{
 const f=seed(row);const db=fixture(f);
 const result=await db.locations.deleteLocation('l');
 assert.equal(result.error,true);assert.match(result.message,new RegExp(label));assert.match(result.message,/Deaktivér lokationen/);
 assert.ok(db.records.has('locations/l'));assert.equal(db.writes.length,0);
});

test('an unused location is deleted with an audit entry; another location\'s references do not block it',async()=>{
 const f=fixture(seed(['products/p',{brandId:'b',locationIds:['other']}],['orders/o',{brandId:'b',locationId:'other'}]));
 const result=await f.locations.deleteLocation('l');
 assert.equal(result.error,false);assert.equal(f.records.has('locations/l'),false);
 assert.deepEqual(audits(f).map(a=>[a.action,a.brandId,a.locationId,a.actorId]),[['location_deleted','b','l','actor-1']]);
 assert.equal((await f.locations.deleteLocation('l')).error,true);
});

// #972 finding 6: a brand delete must not leave locations, products and orders behind.
for(const [label,row] of [['lokationer',['locations/l',owned]],['produkter',['products/p',{brandId:'b'}]],['ordrer',['orders/o',{brandId:'b'}]]])
 test(`a brand with ${label} cannot be deleted and suspension is suggested`,async()=>{
  const f=fixture([['brands/b',{...brand}],row]);
  const result=await f.brands.deleteBrand('b');
  assert.equal(result.error,true);assert.match(result.message,new RegExp(label));assert.match(result.message,/suspenderet/);
  assert.ok(f.records.has('brands/b'));assert.equal(f.writes.length,0);
 });

test('an empty brand is deleted with an audit entry',async()=>{
 const f=fixture([['brands/b',{...brand}],['locations/x',{...location,brandId:'c'}]]);
 assert.equal((await f.brands.deleteBrand('b')).error,false);assert.equal(f.records.has('brands/b'),false);
 assert.deepEqual(audits(f).map(a=>[a.action,a.brandId]),[['brand_deleted','b']]);
});

// #972 finding 2: the brand of a location is locked once it is valid.
test('a location cannot move to another brand, but a missing brand can still be repaired',async()=>{
 const f=fixture(seed());
 const result=await f.locations.createOrUpdateLocation(null,formData({...owned,brandId:'c'}));
 assert.equal(result.error,true);assert.match(result.message,/Brandet på en lokation kan ikke ændres/);
 assert.equal(f.records.get('locations/l').brandId,'b');assert.equal(f.writes.length,0);
 const repair=fixture(seed(['locations/l',{...location,brandId:'deleted-brand'}]));
 await redirected(repair.locations.createOrUpdateLocation(null,formData({...location,brandId:'c'})));
 assert.equal(repair.records.get('locations/l').brandId,'c');
});

// #972 findings 3 and 4: the slug is the menu address.
test('renaming keeps the address and a slug change needs confirmation and is audited',async()=>{
 const rename=fixture(seed());
 await redirected(rename.locations.createOrUpdateLocation(null,formData({...owned,name:'Amager Strand'})));
 assert.equal(rename.records.get('locations/l').slug,'amager');assert.equal(audits(rename).length,0);
 const f=fixture(seed());
 const refused=await f.locations.createOrUpdateLocation(null,formData({...owned,slug:'amager-strand'}));
 assert.equal(refused.error,true);assert.match(refused.message,/Bekræft ændringen af adresse/);assert.equal(f.writes.length,0);
 const form=formData({...owned,slug:'amager-strand'});form.set('confirmSlugChange','on');
 await redirected(f.locations.createOrUpdateLocation(null,form));
 assert.equal(f.records.get('locations/l').slug,'amager-strand');
 assert.deepEqual(audits(f).map(a=>[a.action,a.oldSlug,a.newSlug,a.locationId]),[['location_slug_changed','amager','amager-strand','l']]);
});

test('new or changed location slugs are validated and unique per brand',async()=>{
 for(const slug of ['Amager Øst','-amager','a','amager_ost']){
  const f=fixture(seed());const result=await f.locations.createOrUpdateLocation(null,formData({...owned,id:undefined,slug}));
  assert.equal(result.error,true,slug);assert.equal(f.writes.length,0);
 }
 const taken=fixture(seed(['locations/m',{...owned,id:'m',slug:'vesterbro'}]));
 const duplicate=await taken.locations.createOrUpdateLocation(null,formData({...owned,id:undefined,slug:'vesterbro'}));
 assert.equal(duplicate.error,true);assert.match(duplicate.message,/bruges allerede/);assert.equal(taken.writes.length,0);
 const form=formData({...owned,slug:'vesterbro'});form.set('confirmSlugChange','on');
 assert.match((await taken.locations.createOrUpdateLocation(null,form)).message,/bruges allerede/);
 const otherBrand=fixture(seed(['locations/m',{...owned,id:'m',brandId:'c',slug:'vesterbro'}]));
 await redirected(otherBrand.locations.createOrUpdateLocation(null,formData({...owned,id:undefined,slug:'vesterbro'})));
 assert.equal(otherBrand.records.get('locations/new').slug,'vesterbro');
});

test('a stored legacy slug stays valid when other fields change, and a missing slug is generated from the name',async()=>{
 const legacy=fixture(seed(['locations/l',{...owned,slug:'Amager_Old'}]));
 await redirected(legacy.locations.createOrUpdateLocation(null,formData({...owned,slug:'Amager_Old',minOrder:100})));
 assert.equal(legacy.records.get('locations/l').minOrder,100);
 const created=fixture(seed());
 await redirected(created.locations.createOrUpdateLocation(null,formData({...owned,id:undefined,name:'Østerbro Å',slug:''})));
 assert.equal(created.records.get('locations/new').slug,'oesterbro-aa');
});

test('opening hours of an open day must be HH:MM; a closed day may be empty',async()=>{
 const hours=patch=>({...owned.openingHours,...patch});
 const f=fixture(seed());
 const result=await f.locations.createOrUpdateLocation(null,formData({...owned,openingHours:hours({monday:{isOpen:true,open:'25:00',close:'22:00'}})}));
 assert.equal(result.error,true);assert.match(result.message,/TT:MM/);assert.equal(f.writes.length,0);
 await redirected(f.locations.createOrUpdateLocation(null,formData({...owned,openingHours:hours({tuesday:{isOpen:false,open:'',close:''}})})));
});

// #972 finding 5: one location without a slug must not break lookups for the brand.
test('active location lookup ignores locations without slug and matches lower-case addresses',async()=>{
 const f=fixture(seed(['locations/l',{...owned,isActive:true,slug:'amager'}],['locations/x',{...owned,id:'x',isActive:true,slug:undefined}]));
 assert.equal((await f.locations.getActiveLocationBySlug('b','amager')).id,'l');
 assert.equal((await f.locations.getActiveLocationBySlug('b','Amager')).id,'l');
 assert.equal(await f.locations.getActiveLocationBySlug('b','missing'),null);
 assert.equal(await f.locations.getActiveLocationBySlug('c','amager'),null);
});

test('the brand list reads only the listed owners',async()=>{
 const f=fixture([['brands/b',{...brand,ownerId:'u',subscriptionPlanId:'p'}],['users/u',{name:'QA Owner'}],['users/other',{name:'Other'}],['subscription_plans/p',{name:'Basic'}]]);
 const overview=await f.brands.getBrandOverview();
 assert.equal(overview.superuser,true);
 assert.deepEqual(overview.brands.map(b=>[b.id,b.ownerName,b.planName]),[['b','QA Owner','Basic']]);
});

// #972 finding 7: checkout refuses a suspended brand.
test('checkout refuses a suspended brand without creating an order',async()=>{
 const {checkout}=require('../helpers/checkout-fixture.cjs');
 const {result,records}=await checkout({brandOverrides:{status:'suspended'}});
 assert.equal(result.success,false);assert.equal(result.error,'Restauranten tager ikke imod bestillinger lige nu.');
 assert.equal([...records.keys()].some(key=>key.startsWith('orders/')),false);
});
