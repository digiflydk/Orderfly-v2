const {test}=require('node:test');
const assert=require('node:assert/strict');
const modulePromise=import('../../scripts/migrations/esmeralda-weekend-hours-2026-12-19.mjs');
const day=(open,close)=>({isOpen:true,open,close});
async function fixture(){
 const m=await modulePromise,data=new Map(),writes=[];
 data.set(`locations/${m.LOCATION_ID}`,{brandId:m.BRAND_ID,slug:'amager',name:'Amager',openingHours:{monday:day('11:00','23:59'),friday:day('11:00','23:45'),saturday:day('11:00','23:55'),sunday:day('09:00','23:55')}});
 data.set('locations/other',{brandId:'other',slug:'amager',openingHours:{saturday:day('09:00','23:00')}});
 const snapshot=path=>({exists:data.has(path),data:()=>structuredClone(data.get(path))});
 const db={collection:c=>({doc:id=>({path:`${c}/${id}`,get:async()=>snapshot(`${c}/${id}`)})}),runTransaction:async f=>f({get:async r=>snapshot(r.path),update:(r,v)=>{writes.push(r.path);const doc=structuredClone(data.get(r.path));for(const [k,val] of Object.entries(v)){const [a,b]=k.split('.');if(b)doc[a][b]=val;else doc[a]=val;}data.set(r.path,doc);}})};
 return {m,data,db,writes};
}
test('sets Saturday and Sunday to 11:00–22:00 on Esmeralda Amager only, keeps other days and is idempotent',async()=>{
 const {m,data,db,writes}=await fixture(),other=structuredClone(data.get('locations/other'));
 const items=await m.plan(db);assert.deepEqual(writes,[]);
 assert.deepEqual(items,[{path:`locations/${m.LOCATION_ID}`,days:['saturday','sunday'],hours:{isOpen:true,open:'11:00',close:'22:00'}}]);
 await m.applyItem(db,items[0]);assert.deepEqual(writes,[`locations/${m.LOCATION_ID}`]);
 const hours=data.get(`locations/${m.LOCATION_ID}`).openingHours;
 assert.deepEqual(hours.saturday,day('11:00','22:00'));assert.deepEqual(hours.sunday,day('11:00','22:00'));
 assert.deepEqual(hours.monday,day('11:00','23:59'));assert.deepEqual(hours.friday,day('11:00','23:45'));
 assert.deepEqual(data.get('locations/other'),other);assert.deepEqual(await m.plan(db),[]);
});
test('refuses a missing or foreign location and a change made after the preview',async()=>{
 for(const mutate of [(m,d)=>d.delete(`locations/${m.LOCATION_ID}`),(m,d)=>d.get(`locations/${m.LOCATION_ID}`).brandId='other',(m,d)=>delete d.get(`locations/${m.LOCATION_ID}`).openingHours]){
  const {m,data,db}=await fixture();mutate(m,data);await assert.rejects(m.plan(db));
 }
 const {m,data,db,writes}=await fixture(),items=await m.plan(db);
 data.get(`locations/${m.LOCATION_ID}`).openingHours.saturday=day('11:00','22:00');
 await assert.rejects(m.applyItem(db,items[0]),/changed since preview/);assert.deepEqual(writes,[]);
});
