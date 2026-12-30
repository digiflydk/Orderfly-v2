const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const modulePromise=import('../../scripts/migrations/esmeralda-steak-menu-photo-2026-12-30.mjs');

async function fixture(){
 const m=await modulePromise,data=new Map(),writes=[];
 data.set(m.COMBO_PATH,{brandId:m.BRAND_ID,locationIds:[m.LOCATION_ID],comboName:'Steak-menu – 3 retter',description:m.OLD_TEXT,imageUrl:'https://example.test/entrecote.avif',pickupPrice:199,dineInOnly:true});
 data.set(m.TRANSLATIONS_PATH,{brandId:m.BRAND_ID,locationId:m.LOCATION_ID,entries:[{da:m.OLD_TEXT,en:'Old'}]});
 const ref=path=>({path,collection:c=>({doc:d=>ref(`${path}/${c}/${d}`)}),get:async()=>snap(path)});
 const snap=path=>({exists:data.has(path),data:()=>structuredClone(data.get(path))});
 const merge=(r,v)=>{writes.push(r.path);data.set(r.path,{...data.get(r.path),...v});};
 const db={collection:c=>({doc:d=>ref(`${c}/${d}`)}),runTransaction:async f=>f({get:async r=>snap(r.path),update:merge,set:merge})};
 return {m,data,db,writes};
}

test('sets the owner photo and starter text on the dine-in steak menu, adds English, and is idempotent',async()=>{
 const {m,data,db,writes}=await fixture();
 assert.ok(fs.existsSync(`public${m.NEW.imageUrl}`));
 const items=await m.plan(db);assert.deepEqual(writes,[]);assert.equal(items.length,1);
 await m.applyItem(db,items[0]);
 const combo=data.get(m.COMBO_PATH);
 assert.equal(combo.imageUrl,m.NEW.imageUrl);assert.match(combo.description,/^Tomatsuppe eller bruschetta/);
 assert.equal(combo.pickupPrice,199);assert.equal(combo.dineInOnly,true);
 const en=Object.fromEntries(data.get(m.TRANSLATIONS_PATH).entries.map(e=>[e.da,e.en]));
 assert.equal(en[m.OLD_TEXT],'Old');assert.match(en[m.NEW.description],/^Tomato soup or bruschetta/);
 assert.deepEqual(await m.plan(db),[]);
});

test('refuses another brand, another combo, an edited text, a missing combo and a change after preview',async()=>{
 for(const mutate of [(m,d)=>d.get(m.COMBO_PATH).brandId='other',(m,d)=>d.get(m.COMBO_PATH).comboName='Steak & fries',
  (m,d)=>d.get(m.COMBO_PATH).description='Changed in admin',(m,d)=>d.delete(m.COMBO_PATH),(m,d)=>d.get(m.TRANSLATIONS_PATH).locationId='other']){
  const {m,data,db}=await fixture();mutate(m,data);await assert.rejects(m.plan(db));
 }
 const {m,data,db,writes}=await fixture(),[item]=await m.plan(db);
 data.get(m.TRANSLATIONS_PATH).entries.push({da:'x',en:'y'});
 await assert.rejects(m.applyItem(db,item),/changed since preview/);
 await assert.rejects(m.applyItem(db,{...item,migration:'other'}),/Unexpected/);
 assert.deepEqual(writes,[]);
});
