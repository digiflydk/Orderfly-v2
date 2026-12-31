const {test}=require('node:test');
const assert=require('node:assert/strict');
const modulePromise=import('../../scripts/migrations/esmeralda-prices-2027-01-01.mjs');

async function fixture(){
 const m=await modulePromise,data=new Map(),writes=[];
 for(const p of m.PRODUCTS)data.set(`products/${p.id}`,{brandId:m.BRAND_ID,locationIds:[m.LOCATION_ID],productName:p.productName,price:p.from,priceDelivery:p.from,isActive:true});
 const snap=path=>({exists:data.has(path),data:()=>structuredClone(data.get(path))});
 const ref=path=>({path,get:async()=>snap(path)});
 const db={collection:c=>({doc:d=>ref(`${c}/${d}`)}),runTransaction:async f=>f({get:async r=>snap(r.path),update:(r,v)=>{writes.push(r.path);data.set(r.path,{...data.get(r.path),...v});}})};
 return {m,data,db,writes};
}
const PEPPERONI='products/9e6202ff-1f3a-4ed8-81f8-1615c13be554';

test('sets every price the four products have, and is idempotent',async()=>{
 const {m,data,db,writes}=await fixture();
 delete data.get(PEPPERONI).priceDelivery;data.get(PEPPERONI).priceMenuCard=89;
 const items=await m.plan(db);assert.deepEqual(writes,[]);assert.equal(items.length,4);
 for(const item of items)await m.applyItem(db,item);
 const prices=Object.fromEntries([...data.values()].map(d=>[d.productName,[d.price,d.priceDelivery,d.priceMenuCard]]));
 assert.deepEqual(prices,{'2. Italiana':[95,95,undefined],'3. Hawaii':[95,95,undefined],'4. Pepperoni':[95,undefined,95],'41. Steak burger':[139,139,undefined]});
 assert.deepEqual(await m.plan(db),[]);
});

test('refuses another brand, a wrong name, an unexpected price, a missing product and a change after preview',async()=>{
 for(const mutate of [d=>d.get(PEPPERONI).brandId='other',d=>d.get(PEPPERONI).productName='Cola',d=>d.get(PEPPERONI).price=92,d=>d.get(PEPPERONI).priceMenuCard=99,d=>d.get(PEPPERONI).isTestData=true,d=>d.delete(PEPPERONI)]){
  const {m,data,db}=await fixture();mutate(data);await assert.rejects(m.plan(db));
 }
 const {m,data,db,writes}=await fixture(),items=await m.plan(db);
 data.get(PEPPERONI).price=90;
 await assert.rejects(m.applyItem(db,items.find(i=>i.path===PEPPERONI)),/has price 90, expected 89/);
 await assert.rejects(m.applyItem(db,{...items[0],prices:{price:1}}),/changed since preview/);
 await assert.rejects(m.applyItem(db,{...items[0],id:'other'}),/Unexpected/);
 assert.deepEqual(writes,[]);
});
