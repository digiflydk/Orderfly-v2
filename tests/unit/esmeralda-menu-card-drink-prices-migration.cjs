const {test}=require('node:test');
const assert=require('node:assert/strict');
const modulePromise=import('../../scripts/migrations/esmeralda-menu-card-drink-prices-2026-12-26.mjs');

async function fixture(){
 const m=await modulePromise,data=new Map(),writes=[];
 for(const p of m.PRODUCTS)data.set(`products/${p.id}`,{brandId:m.BRAND_ID,locationIds:[m.LOCATION_ID],productName:p.productName,price:p.from,isActive:true});
 const ref=path=>({path,get:async()=>snap(path)});
 const snap=path=>({exists:data.has(path),data:()=>structuredClone(data.get(path))});
 const db={collection:c=>({doc:d=>ref(`${c}/${d}`)}),runTransaction:async f=>f({get:async r=>snap(r.path),update:(r,v)=>{writes.push(r.path);data.set(r.path,{...data.get(r.path),...v});}})};
 return {m,data,db,writes};
}

test('sets the nemPOS drink prices as menu card prices only, and is idempotent',async()=>{
 const {m,data,db,writes}=await fixture();
 data.get('products/7695f60b-5712-4f85-8592-4138cdc8a59c').priceMenuCard=30;
 const items=await m.plan(db);assert.deepEqual(writes,[]);assert.equal(items.length,7);
 for(const item of items)await m.applyItem(db,item);
 for(const p of m.PRODUCTS){const d=data.get(`products/${p.id}`);assert.equal(d.priceMenuCard,p.to);assert.equal(d.price,p.from);}
 assert.equal(data.get('products/909b4bbb-d7e1-4e29-84aa-9cb3db895c23').priceMenuCard,25);
 assert.equal(data.get('products/65de460c-6278-421f-8d48-2fcb108f0fe5').priceMenuCard,35);
 assert.deepEqual(await m.plan(db),[]);
});

test('refuses another brand, a wrong name, an unexpected price, a missing product and a change after preview',async()=>{
 const id='f10a57a7-ecfa-4f70-86b0-b0b435120440';
 for(const mutate of [d=>d.get(`products/${id}`).brandId='other',d=>d.get(`products/${id}`).productName='Cola',d=>d.get(`products/${id}`).priceMenuCard=22,d=>d.get(`products/${id}`).isTestData=true,d=>d.delete(`products/${id}`)]){
  const {m,data,db}=await fixture();mutate(data);await assert.rejects(m.plan(db));
 }
 const {m,data,db,writes}=await fixture(),items=await m.plan(db);
 data.get(`products/${id}`).price=21;
 await assert.rejects(m.applyItem(db,items.find(i=>i.id===id)),/shows 21 kr. on the menu card, expected 20/);
 await assert.rejects(m.applyItem(db,{...items[0],priceMenuCard:99}),/Unexpected/);
 assert.deepEqual(writes,[]);
});
