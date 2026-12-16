const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { loadTs } = require('../helpers/load-ts.cjs');
class AuthorityError extends Error { constructor(code, status=403) { super(code); this.status=status; } }
class SoldOutError extends Error { constructor(status) { super('sold_out_conflict'); this.status=status; } }
const origin='https://brand.example';
const menu={fallbackUsed:false,categories:[{id:'pizza',categoryName:'Pizza'},{id:'drinks',categoryName:'Drikke'}],productsByCategory:{
 pizza:[{id:'p1',productName:'Margherita',categoryId:'pizza'},{id:'combo-part',productName:'Dip',categoryId:'hidden',comboOnly:true},{id:'dine',productName:'Bordret',categoryId:'pizza',dineInOnly:true}],
 drinks:[{id:'d1',productName:'Cola',categoryId:'drinks'}]},
 // Sold online but in a category hidden here (combo component / linked option); a duplicate and a restaurant-only dish are not listed twice/at all.
 offMenuProducts:[{id:'side',productName:'Pommes',categoryId:'hidden'},{id:'d1',productName:'Cola',categoryId:'drinks'},{id:'dine2',productName:'Bordvin',categoryId:'hidden',dineInOnly:true}]};
function fixture(options={}) {
 const calls=[];
 const mocks={'server-only':{},'@/lib/access/authority':{AuthorityError},'@/lib/url':{getOrigin:async()=>origin},
  '@/lib/firebase-admin':{getAdminDb:()=>({runTransaction:async(run,opts)=>{calls.push(['transaction',opts]);return run('TX');}})},
  '@/lib/server/catalog':{getMenuForRender:async scope=>{calls.push(['menu',scope]);return options.menu??menu;}},
  '@/lib/server/sold-out':{SoldOutError,readSoldOutState:async(b,l)=>{calls.push(['state',b,l]);return {items:{p1:{until:1,markedAt:0,markedBy:'t'}},revision:4};},
   saveSoldOut:async(input,source)=>{calls.push(['save',input,source]);if(options.error)throw options.error;return {success:true,items:{},revision:5};}},
  './location-editor':{locationEditor:async(source,scope)=>{calls.push(['editor',source,scope]);if(options.denied)throw new AuthorityError('forbidden');return {actorId:'a',authorize:async tx=>calls.push(['authorize',tx])};}}};
 return {...loadTs('src/lib/orders/sold-out-route.ts',mocks),calls};
}
const command={brandId:'b',locationId:'l',productId:'p1',soldOut:true,expectedRevision:4,requestId:randomUUID()};
const post=(body=JSON.stringify(command),headers={},url='https://brand.example/api/terminal/orders/sold-out')=>new Request(url,{method:'POST',body,headers:{origin,'content-type':'application/json',...headers}});
test('POST passes the parsed command and the fixed source, and replies without caching',async()=>{
 for(const source of ['terminal','kds','merchant']){
  const f=fixture(),response=await f.soldOutRoutes(source).POST(post());
  assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
  assert.deepEqual(await response.json(),{success:true,items:{},revision:5});assert.deepEqual(f.calls,[['save',command,source]]);
 }
});
test('POST rejects cross-site, malformed and oversized requests before any save',async()=>{
 const cases=[[post(undefined,{origin:'https://evil.example'}),403,'forbidden'],[post(undefined,{'sec-fetch-site':'cross-site'}),403,'forbidden'],
  [post(undefined,{'content-type':'text/plain'}),400,'sold_out_invalid'],[post(undefined,{},'https://brand.example/api/terminal/orders/sold-out?x=1'),400,'sold_out_invalid'],
  [post(undefined,{'content-encoding':'gzip'}),400,'sold_out_invalid'],[post('{bad'),400,'sold_out_invalid'],[post(JSON.stringify({pad:'x'.repeat(5000)})),400,'sold_out_invalid']];
 for(const [request,status,error] of cases){const f=fixture(),response=await f.soldOutRoutes('kds').POST(request);assert.equal(response.status,status);assert.equal((await response.json()).error,error);assert.equal(f.calls.length,0);}
});
test('POST maps authority and domain failures to Danish replies without leaking details',async()=>{
 const cases=[[new AuthorityError('unauthorized',401),401,'unauthorized','Log ind igen'],[new AuthorityError('forbidden'),403,'forbidden','adgang'],
  [new AuthorityError('unavailable',503),503,'sold_out_unavailable','ikke tilgængelig'],[new SoldOutError(409),409,'sold_out_conflict','ændret'],
  [new SoldOutError(404),404,'sold_out_product','sælges ikke online'],[new SoldOutError(400),400,'sold_out_invalid','Ugyldig'],[Error('private database failure'),503,'sold_out_unavailable','ikke tilgængelig']];
 for(const [error,status,code,text] of cases){
  const response=await fixture({error}).soldOutRoutes('terminal').POST(post()),body=await response.json();
  assert.equal(response.status,status);assert.equal(body.error,code);assert.equal(body.success,false);assert.match(body.message,new RegExp(text));assert.doesNotMatch(JSON.stringify(body),/private/);
 }
});
test('GET authorizes the scope read-only first, then returns online products in menu order with the fresh markings',async()=>{
 const f=fixture(),response=await f.soldOutRoutes('kds').GET(new Request('https://brand.example/api/kds/orders/sold-out?brandId=b&locationId=l'));
 assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');
 assert.deepEqual(await response.json(),{success:true,revision:4,items:{p1:{until:1,markedAt:0,markedBy:'t'}},products:[
  {id:'p1',name:'Margherita',categoryName:'Pizza'},{id:'d1',name:'Cola',categoryName:'Drikke'},{id:'combo-part',name:'Dip',categoryName:'Øvrige varer'},{id:'side',name:'Pommes',categoryName:'Øvrige varer'}]});
 assert.deepEqual(f.calls.slice(0,3),[['editor','kds',{brandId:'b',locationId:'l'}],['transaction',{readOnly:true}],['authorize','TX']]);
 const fallback=fixture({menu:{fallbackUsed:true,categories:[{id:'__virtual_menu__',categoryName:'Menu'}],productsByCategory:{__virtual_menu__:[{id:'p1',productName:'Margherita',categoryId:'pizza'}]},offMenuProducts:[]}});
 assert.deepEqual((await (await fallback.soldOutRoutes('terminal').GET(new Request('https://x/?brandId=b&locationId=l'))).json()).products,[{id:'p1',name:'Margherita',categoryName:'Menu'}]);
});
test('GET rejects bad scopes and denied staff without reading the menu or markings',async()=>{
 for(const query of ['brandId=b','brandId=b&locationId=l&locationId=m','brandId=b&locationId=l&x=1','brandId=b&locationId=../l']){
  const f=fixture(),response=await f.soldOutRoutes('merchant').GET(new Request(`https://x/?${query}`));
  assert.equal(response.status,400);assert.equal((await response.json()).error,'sold_out_invalid');assert.equal(f.calls.length,0);
 }
 const f=fixture({denied:true}),response=await f.soldOutRoutes('kds').GET(new Request('https://x/?brandId=b&locationId=l'));
 assert.equal(response.status,403);assert.ok(!f.calls.some(([kind])=>kind==='menu'||kind==='state'));
});
