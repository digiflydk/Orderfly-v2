// Migration scripts/migrations/esmeralda-menu-card-english-2026-12-14.mjs: Work-written English for the Amager QR menu card.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const load=import('../../scripts/migrations/esmeralda-menu-card-english-2026-12-14.mjs');
async function fixture(translations){
 const m=await load,data=new Map(),writes=[];
 data.set(`locations/${m.LOCATION_ID}`,{brandId:m.BRAND_ID,isActive:true});
 data.set(`brands/${m.BRAND_ID}/menuCards/${m.LOCATION_ID}`,{brandId:m.BRAND_ID,locationId:m.LOCATION_ID,published:true});
 if(translations)data.set(m.TARGET_PATH,translations);
 const snap=path=>({exists:data.has(path),data:()=>structuredClone(data.get(path))});
 const db={doc:path=>({path,get:async()=>snap(path)}),runTransaction:async fn=>fn({get:async r=>snap(r.path),set:(r,v,o)=>{assert.deepEqual(o,{merge:true});writes.push(r.path);data.set(r.path,{...data.get(r.path),...v});}})};
 return {m,data,db,writes};
}
const english=(data,m)=>Object.fromEntries(data.get(m.TARGET_PATH).entries.map(e=>[e.da,e.en]));

test('stores English for every text on the card, keeps other entries, and is idempotent',async()=>{
 const {m,data,db,writes}=await fixture({brandId:'oeypKaMyYcQjIwaa1PtV',locationId:'eibiesSbluQTmp3mUqly',entries:[{da:'Forretter',en:'Appetisers'},{da:'Ny ret',en:'New dish'}],attemptedAt:'t'});
 const items=await m.plan(db);
 assert.equal(items.length,1);assert.deepEqual(writes,[],'plan writes nothing');
 assert.deepEqual(items[0].changes.find(c=>c.da==='Forretter'),{da:'Forretter',from:'Appetisers',to:'Starters'});
 await m.applyItem(db,items[0]);
 assert.deepEqual(writes,[m.TARGET_PATH]);
 const stored=english(data,m);
 assert.equal(stored.Forretter,'Starters');assert.equal(stored['Ny ret'],'New dish','entries not in the migration stay');
 assert.equal(stored['34. Husets sandwich'],'34. House sandwich');
 assert.equal(stored['Frokost: Pizza + sodavand'],'Lunch: Pizza + soft drink','campaign menus are covered');assert.equal(stored['Vælg pizza'],'Choose a pizza');
 assert.equal(stored['Menu´er & tilbud'],'Menus & offers','section titles added after 1.11.1');
 assert.ok([...m.ENGLISH.keys()].every(da=>stored[da]===m.ENGLISH.get(da)));
 assert.ok([...m.ENGLISH.keys()].some(da=>da.includes('\r\n')),'descriptions are keyed exactly as stored, line breaks included');
 assert.deepEqual(await m.plan(db),[],'idempotent');
});

test('creates the document when the card has none yet',async()=>{
 const {m,data,db}=await fixture();
 const [item]=await m.plan(db);
 assert.equal(item.changes.length,m.ENGLISH.size);assert.ok(item.changes.every(c=>c.from===null));
 await m.applyItem(db,item);
 assert.equal(data.get(m.TARGET_PATH).brandId,m.BRAND_ID);assert.equal(data.get(m.TARGET_PATH).locationId,m.LOCATION_ID);
 assert.equal(data.get(m.TARGET_PATH).entries.length,m.ENGLISH.size);
});

test('fails closed for a foreign or missing card and for a change after the preview',async()=>{
 for(const mutate of [
  (m,d)=>d.delete(`brands/${m.BRAND_ID}/menuCards/${m.LOCATION_ID}`),
  (m,d)=>{d.get(`locations/${m.LOCATION_ID}`).brandId='other';},
  (m,d)=>d.set(m.TARGET_PATH,{brandId:'other',locationId:m.LOCATION_ID,entries:[]}),
 ]){
  const {m,data,db}=await fixture();mutate(m,data);
  await assert.rejects(m.plan(db));
 }
 const {m,data,db,writes}=await fixture();
 const [item]=await m.plan(db);
 data.set(m.TARGET_PATH,{brandId:m.BRAND_ID,locationId:m.LOCATION_ID,entries:[{da:'Pizza',en:'Changed by staff'}]});
 await assert.rejects(m.applyItem(db,item),/changed since preview/);
 assert.deepEqual(writes,[]);
});
