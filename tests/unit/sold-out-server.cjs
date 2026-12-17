const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { loadTs } = require('../helpers/load-ts.cjs');
class AuthorityError extends Error { constructor(code, status=403) { super(code); this.status=status; } }
const hours = Object.fromEntries(['monday','tuesday','wednesday','thursday','friday','saturday','sunday'].map(day=>[day,{isOpen:true,open:'11:00',close:'21:00'}]));
const command = (extra={}) => ({brandId:'b',locationId:'l',productId:'p',soldOut:true,expectedRevision:0,requestId:randomUUID(),...extra});
function fixture(options={}) {
 const rows=new Map([['locations/l',{brandId:'b',openingHours:hours,...options.location}],['products/p',{brandId:'b',isActive:true,productName:'Pizza',...options.product}],['products/foreign',{brandId:'other',isActive:true,productName:'Burger'}],...(options.rows??[])]), writes=[],calls=[],reads=[];
 let serial=Promise.resolve();
 const snapshot=path=>({data:()=>structuredClone(rows.get(path))});
 const db={collection:n=>({doc:id=>({path:`${n}/${id}`,get:async()=>{if(options.readError)throw Error('private database failure');return snapshot(`${n}/${id}`);}})}),runTransaction:run=>{
  const task=serial.then(async()=>{const staged=[],tx={get:async ref=>{assert.equal(staged.length,0,'reads precede writes');reads.push(ref.path);return snapshot(ref.path);},set:(ref,value)=>staged.push(['set',ref.path,value]),create:(ref,value)=>{assert.equal(rows.has(ref.path),false);staged.push(['create',ref.path,value]);}};
   const result=await run(tx);for(const [,path,value]of staged)rows.set(path,value);writes.push(...staged);return result;
  });serial=task.catch(()=>{});return task;
 }};
 const mocks={'server-only':{},'@/lib/firebase-admin':{getAdminDb:()=>db,getAdminFieldValue:()=>({serverTimestamp:()=>'SERVER_TIME'})},'@/lib/access/authority':{AuthorityError,principalKey:()=>'employee'},
 './kds-scope':{resolveKdsScope:async()=>({identity:{subject:'employee'},locations:[{brandId:'b',locationId:'l'}]})},
 '@/lib/access/scoped-data':{authorizeTransaction:async(tx,identity,scope,permission,kind)=>{calls.push({source:'kds',scope,permission,kind});}},
 '@/lib/terminal-auth/access':{getOrderTerminalActor:async source=>({actorId:source,kind:source}),authorizeOrderTerminalTransaction:async(tx,actor,scope)=>{calls.push({source:actor.kind,scope});if(actor.kind==='terminal'&&scope.locationId!==(options.terminalLocation??'l'))throw new AuthorityError('forbidden');}}};
 return {...loadTs('src/lib/server/sold-out.ts',mocks),rows,writes,calls,reads};
}
test('marking saves until next opening with revision, audit and idempotent retry for every source',async()=>{
 for(const source of ['terminal','kds','merchant']){
  const f=fixture(),cmd=command(),result=await f.saveSoldOut(cmd,source);
  assert.equal(result.revision,1);assert.deepEqual(Object.keys(result.items),['p']);
  const doc=f.rows.get('locationSoldOut/l');assert.equal(doc.brandId,'b');assert.equal(doc.revision,1);assert.ok(doc.items.p.until>Date.now());
  assert.equal(doc.items.p.markedBy,source==='kds'?'employee':source==='merchant'?'admin':'terminal');
  const audit=f.writes.find(w=>w[1].startsWith('auditLogs/'))[2];
  assert.deepEqual({...audit,fingerprint:undefined},{action:'product_sold_out',actorId:doc.items.p.markedBy,fingerprint:undefined,brandId:'b',locationId:'l',productId:'p',until:doc.items.p.until,revision:1,createdAt:'SERVER_TIME'});
  assert.deepEqual(await f.saveSoldOut(cmd,source),result);assert.equal(f.writes.length,2,'a retried request writes nothing');
  await assert.rejects(f.saveSoldOut({...cmd,soldOut:false},source),e=>e.status===409,'same requestId with another payload');
  if(source==='kds')assert.equal(f.calls[0].permission,'orderfly.orders:edit');else assert.equal(f.calls[0].source,source==='merchant'?'admin':'terminal');
 }
});
test('unmarking clears the product and prunes expired entries',async()=>{
 const expired={until:Date.now()-1,markedAt:1,markedBy:'x'},kept={until:Date.now()+60_000,markedAt:1,markedBy:'x'};
 const f=fixture({rows:[['locationSoldOut/l',{brandId:'b',locationId:'l',revision:4,items:{old:expired,p:kept,q:kept}}]]});
 const result=await f.saveSoldOut(command({soldOut:false,expectedRevision:4}),'terminal');
 assert.deepEqual(result,{success:true,items:{q:kept},revision:5});assert.deepEqual(f.rows.get('locationSoldOut/l').items,{q:kept});
 assert.ok(!f.reads.includes('products/p'),'unmarking does not read the product');
 assert.equal(f.writes.find(w=>w[1].startsWith('auditLogs/'))[2].action,'product_back_in_stock');
});
test('wrong location, foreign products, unsellable products, stale revisions and bad input are rejected without writes',async()=>{
 const cases=[[{terminalLocation:'other'},command(),'terminal',403],[{},command({productId:'foreign'}),'kds',404],[{},command({productId:'missing'}),'kds',404],
  [{product:{isActive:false}},command(),'kds',404],[{product:{dineInOnly:true}},command(),'kds',404],[{product:{locationIds:['other']}},command(),'kds',404],
  [{location:{brandId:'other'}},command(),'kds',403],[{rows:[['locationSoldOut/l',{brandId:'other',items:{},revision:0}]]},command(),'kds',403],
  [{},command({expectedRevision:1}),'kds',409],[{},command({requestId:'bad'}),'kds',400],[{},command({productId:'../x'}),'kds',400],[{},command({extra:true}),'kds',400]];
 for(const [options,cmd,source,status] of cases){const f=fixture(options);await assert.rejects(f.saveSoldOut(cmd,source),e=>e.status===status);assert.equal(f.writes.length,0);}
 const f=fixture({rows:[['locationSoldOut/l',{brandId:'b',items:{},revision:0}]]}),results=await Promise.allSettled([f.saveSoldOut(command(),'kds'),f.saveSoldOut(command(),'kds')]);
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1,'concurrent edits on one revision: one wins');
});
test('reads ignore other brands and expired markings, and only strict reads surface errors',async()=>{
 const now=Date.now(),items={live:{until:now+60_000,markedAt:1,markedBy:'x'},old:{until:now-1,markedAt:1,markedBy:'x'}};
 const f=fixture({rows:[['locationSoldOut/l',{brandId:'b',locationId:'l',revision:3,items}]]});
 assert.deepEqual(await f.readSoldOutProductIds('b','l'),['live']);assert.deepEqual(await f.readSoldOutProductIds('other','l'),[]);assert.deepEqual(await f.readSoldOutProductIds('b','none'),[]);
 assert.deepEqual(await f.readSoldOutState('b','l'),{items:{live:items.live},revision:3});assert.deepEqual(await f.readSoldOutState('other','l'),{items:{},revision:0});
 const broken=fixture({readError:true});
 assert.deepEqual(await broken.readSoldOutProductIds('b','l'),[]);await assert.rejects(broken.readSoldOutProductIds('b','l',{strict:true}));
});
