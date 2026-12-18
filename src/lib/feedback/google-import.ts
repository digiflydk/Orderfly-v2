import 'server-only';
import {parseManualGoogleReviews} from './google-manual';
import { getAdminDb } from '@/lib/firebase-admin';
import { scope, assertOwnedLocation, googleCredentials, readGoogleConnection } from './google-connection';
import { fetchGoogleReviews, type GoogleReview } from './google-client';
type Db = ReturnType<typeof getAdminDb>;
const HOUR=3600000, DAY=24*HOUR;
const importRef=(db:Db,locationId:string)=>db.collection('googleFeedbackImports').doc(locationId);
export async function readGoogleImport(brandId:string, locationId:string) {
  const {db}=await scope(brandId,locationId);
  const [data,connection]=await Promise.all([importRef(db,locationId).get().then(s=>s.data()),readGoogleConnection(db,brandId,locationId)]);
  const own=data?.brandId===brandId, valid=own && data?.expiresAt?.toMillis()>Date.now();
  return {...connection, showPublicly:own && data?.showPublicly===true, status:own ? String(data?.status || 'never') : 'never', importedAt:own ? data?.importedAt?.toDate().toISOString() ?? null : null, reviews:valid ? data!.reviews as GoogleReview[] : []};
}
async function sync(db:Db,brandId:string,locationId:string,actor:string) {
  const credentials=await googleCredentials(db,brandId,locationId);
  const ref=importRef(db,locationId), now=Date.now(), runId=crypto.randomUUID();
  if(!credentials) {
    await db.runTransaction(async tx=>{if((await tx.get(ref)).data()?.leaseUntil?.toMillis()>now)return;tx.set(ref,{brandId,locationId,status:'GOOGLE_AUTH',attemptedAt:new Date(now)},{merge:true});});
    return {ok:false,message:'Google-forbindelsen mangler. Forbind Google-profilen først.'};
  }
  const locked=await db.runTransaction(async tx=>{
    const current=(await tx.get(ref)).data();
    if(current?.leaseUntil?.toMillis()>now) return false;
    tx.set(ref,{brandId,locationId,status:'running',runId,attemptedAt:new Date(now),leaseUntil:new Date(now+30*60000),expiresAt:current?.expiresAt ?? new Date(now+29*DAY)},{merge:true}); return true;
  });
  if(!locked) return {ok:false,message:'En import er allerede i gang.'};
  try {
    const reviews=await fetchGoogleReviews(credentials.parent,await credentials.token());
    if(Buffer.byteLength(JSON.stringify(reviews),'utf8')>800000) throw new Error('GOOGLE_LIMIT');
    await db.runTransaction(async tx=>{
      const current=(await tx.get(ref)).data(); if(current?.runId!==runId) throw new Error('STALE_IMPORT');
      // Publication is the editor's choice and survives every re-import.
      tx.set(ref,{brandId,locationId,reviews,status:'success',showPublicly:current?.showPublicly===true,attemptedAt:new Date(now),importedAt:new Date(),expiresAt:new Date(Date.now()+29*DAY),importedBy:actor});
    });
    return {ok:true,message:`${reviews.length} femstjernede anmeldelser er hentet.`};
  } catch(error) {
    const code=error instanceof Error && ['GOOGLE_AUTH','GOOGLE_ACCESS','GOOGLE_QUOTA','GOOGLE_LIMIT'].includes(error.message)?error.message:'GOOGLE_UNAVAILABLE';
    await db.runTransaction(async tx=>{const current=(await tx.get(ref)).data(); if(current?.runId===runId) tx.set(ref,{status:code,leaseUntil:new Date(0)},{merge:true});});
    return {ok:false,message:code==='GOOGLE_ACCESS'?'Google afviser API-adgangen. Kontrollér projektgodkendelse og adgang til lokationen.':code==='GOOGLE_AUTH'?'Google-login skal fornyes. Forbind Google-profilen igen.':code==='GOOGLE_QUOTA'?'Google-kvoten er nået. Prøv senere.':'Importen kunne ikke gennemføres. Tidligere data er ikke erstattet.'};
  }
}
export async function importGoogleReviews(brandId:string,locationId:string) {
  const {db,access}=await scope(brandId,locationId,true);
  return sync(db,brandId,locationId,access.uid);
}
/** Heartbeat: refresh each connected location about once a day (a failed attempt is retried after an hour), so content never reaches its 29-day expiry. */
export async function runGoogleReviewSync(db:Db=getAdminDb()) {
  let imported=0, failed=0;
  for(const connection of (await db.collection('googleFeedbackConnections').limit(100).get()).docs) {
    const {brandId,parent}=connection.data();
    if(typeof brandId!=='string' || typeof parent!=='string') continue;
    const last=(await importRef(db,connection.id).get()).data(), now=Date.now();
    if(last?.status==='success' ? last.importedAt?.toMillis()>now-20*HOUR : last?.attemptedAt?.toMillis()>now-HOUR) continue;
    // One location's failure never stops the others.
    try { await assertOwnedLocation(db,brandId,connection.id); } catch { failed++; await db.runTransaction(async tx=>{const ref=importRef(db,connection.id),data=(await tx.get(ref)).data();if(!data||data.brandId===brandId)tx.set(ref,{brandId,locationId:connection.id,status:'FORBIDDEN',attemptedAt:new Date(now)},{merge:true});}).catch(()=>{}); continue; }
    try { if((await sync(db,brandId,connection.id,'system')).ok) imported++; else failed++; } catch { failed++; }
  }
  return {imported,failed};
}
export async function setGooglePublic(brandId:string,locationId:string,showPublicly:boolean) {
  const {db}=await scope(brandId,locationId,true), ref=importRef(db,locationId);
  await db.runTransaction(async tx=>{
    if((await tx.get(ref)).data()?.brandId!==brandId) throw new Error('NO_IMPORT');
    tx.set(ref,{showPublicly:showPublicly===true},{merge:true});
  });
}
export async function importManualGoogleReviews(brandId:string,locationId:string,raw:string,publish:boolean){
 const {db,access}=await scope(brandId,locationId,true), ref=importRef(db,locationId);
 const reviews=parseManualGoogleReviews(raw);
 await db.runTransaction(async tx=>{
  const previous=(await tx.get(ref)).data();
  if(previous?.leaseUntil?.toMillis()>Date.now())throw Error('IMPORT_RUNNING');
  tx.set(ref,{brandId,locationId,reviews,status:'manual',showPublicly:publish===true,importedAt:new Date(),expiresAt:new Date(Date.now()+29*DAY),importedBy:access.uid});
 });
 return {ok:true,message:`${reviews.length} anmeldelser importeret${publish?' og aktiveret til hjemmesiden':''}.`};
}
