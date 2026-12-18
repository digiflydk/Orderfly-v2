import 'server-only';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { OAuth2Client } from 'google-auth-library';
import { getAdminDb } from '@/lib/firebase-admin';
import { sealSecret, unsealSecret } from '@/lib/sealed-secret';
import { requireFeedbackAccess, assertFeedbackBrand, canEditFeedbackBrand } from './access';
import { googleParent, listGoogleLocations, type GoogleLocation } from './google-client';

// Registered once in the Google Cloud OAuth client; the connect flow always runs on this host.
export const GOOGLE_REDIRECT_URI = 'https://orderfly.dk/superadmin/feedback/google/callback';
export const GOOGLE_STATE_COOKIE = '__Host-google-feedback-state';
type Db = ReturnType<typeof getAdminDb>;
const id = z.string().regex(/^[\w-]{1,160}$/);
const digest = (value:string) => createHash('sha256').update(value).digest('hex');
const clientRef = (db:Db) => db.collection('googleFeedbackClient').doc('oauth');
const connectionRef = (db:Db, locationId:string) => db.collection('googleFeedbackConnections').doc(locationId);
// Client secret and refresh tokens are stored sealed; the key never leaves the server environment.
function key() {
  const secret = process.env.ORDERFLY_FEEDBACK_TOKEN_SECRET || '';
  if (secret.length < 32) throw new Error('GOOGLE_KEY');
  return createHmac('sha256', secret).update('orderfly-google-feedback:v1').digest();
}

export async function assertOwnedLocation(db:Db, brandId:string, locationId:string) {
  id.parse(brandId); id.parse(locationId);
  const [brand,location]=await Promise.all([db.collection('brands').doc(brandId).get(),db.collection('locations').doc(locationId).get()]);
  if(brand.data()?.status!=='active' || location.data()?.brandId!==brandId || location.data()?.isActive===false) throw new Error('FORBIDDEN');
}
export async function scope(brandId:string, locationId:string, edit=false) {
  id.parse(brandId); id.parse(locationId);
  const access = await requireFeedbackAccess(edit?'feedback:edit':'feedback:view');
  assertFeedbackBrand(access,brandId);
  if(edit && !canEditFeedbackBrand(access,brandId)) throw new Error('FORBIDDEN');
  const db=getAdminDb();
  await assertOwnedLocation(db,brandId,locationId);
  return {access,db};
}

async function oauthClient(db:Db) {
  const data=(await clientRef(db).get()).data();
  if(typeof data?.clientId!=='string' || typeof data.clientSecret!=='string') return null;
  try { return new OAuth2Client(data.clientId, unsealSecret(key(),data.clientSecret,'client:'+data.clientId), GOOGLE_REDIRECT_URI); }
  catch { return null; }
}
/** Platform-wide OAuth client; only a superuser may replace it. The secret is never read back to a browser. */
export async function saveGoogleClient(clientId:string, clientSecret:string) {
  const access=await requireFeedbackAccess('settings:edit');
  if(access.brandIds!==null) throw new Error('FORBIDDEN');
  z.string().regex(/^[\w.-]{1,200}\.apps\.googleusercontent\.com$/).parse(clientId);
  z.string().regex(/^[\x21-\x7e]{10,200}$/).parse(clientSecret);
  await clientRef(getAdminDb()).set({clientId,clientSecret:sealSecret(key(),clientSecret,'client:'+clientId),updatedAt:new Date(),updatedBy:access.uid});
}

export async function readGoogleConnection(db:Db, brandId:string, locationId:string) {
  const [client,connection]=await Promise.all([clientRef(db).get(),connectionRef(db,locationId).get()]);
  const data=connection.data(), connected=data?.brandId===brandId && typeof data.refreshToken==='string';
  return {clientReady:typeof client.data()?.clientId==='string', connected, parent:connected && typeof data.parent==='string' ? data.parent : null,
    candidates:connected && Array.isArray(data.candidates) ? data.candidates as GoogleLocation[] : []};
}

/** Starts consent for one owned location. The state is bound to a host-only cookie and a single-use hash in Firestore. */
export async function startGoogleConnect(brandId:string, locationId:string) {
  const {db}=await scope(brandId,locationId,true);
  const oauth=await oauthClient(db); if(!oauth) throw new Error('GOOGLE_CLIENT');
  const nonce=randomBytes(32).toString('base64url');
  await connectionRef(db,locationId).set({brandId,locationId,pendingState:digest(nonce),pendingUntil:new Date(Date.now()+600000)},{merge:true});
  const url=oauth.generateAuthUrl({access_type:'offline',prompt:'consent',scope:['https://www.googleapis.com/auth/business.manage'],state:`${locationId}.${nonce}`});
  return {url,nonce};
}

export async function completeGoogleConnect(state:string, code:string, cookieNonce:string) {
  const [locationId,nonce='']=state.split('.');
  if(!id.safeParse(locationId).success || nonce.length!==43 || cookieNonce.length!==43 || !timingSafeEqual(Buffer.from(nonce),Buffer.from(cookieNonce)) || !code || code.length>2000) throw new Error('STATE');
  const db=getAdminDb(), ref=connectionRef(db,locationId), pending=(await ref.get()).data();
  if(typeof pending?.brandId!=='string' || pending.pendingState!==digest(nonce) || !(pending.pendingUntil?.toMillis()>Date.now())) throw new Error('STATE');
  const {access}=await scope(pending.brandId,locationId,true);
  const oauth=await oauthClient(db); if(!oauth) throw new Error('GOOGLE_CLIENT');
  let tokens;
  try { ({tokens}=await oauth.getToken(code)); } catch { throw new Error('GOOGLE_AUTH'); }
  if(!tokens.refresh_token || !tokens.access_token) throw new Error('GOOGLE_AUTH');
  const candidates=await listGoogleLocations(tokens.access_token);
  await db.runTransaction(async tx=>{
    if((await tx.get(ref)).data()?.pendingState!==digest(nonce)) throw new Error('STATE');
    tx.set(ref,{brandId:pending.brandId,locationId,refreshToken:sealSecret(key(),tokens.refresh_token!,'refresh:'+locationId),candidates,
      parent:candidates.length===1?candidates[0].parent:null,connectedAt:new Date(),connectedBy:access.uid});
  });
  return {brandId:pending.brandId as string,locationId,count:candidates.length};
}

export async function chooseGoogleLocation(brandId:string, locationId:string, parent:string) {
  const {db}=await scope(brandId,locationId,true), ref=connectionRef(db,locationId);
  await db.runTransaction(async tx=>{
    const data=(await tx.get(ref)).data();
    if(data?.brandId!==brandId || !googleParent.test(parent) || !(data.candidates as GoogleLocation[]|undefined)?.some(l=>l.parent===parent)) throw new Error('FORBIDDEN');
    tx.set(ref,{parent},{merge:true});
  });
}

/** Server-only credentials for the import; null when the location is not fully connected. */
export async function googleCredentials(db:Db, brandId:string, locationId:string) {
  const data=(await connectionRef(db,locationId).get()).data();
  if(data?.brandId!==brandId || typeof data.parent!=='string' || !googleParent.test(data.parent) || typeof data.refreshToken!=='string') return null;
  const oauth=await oauthClient(db); if(!oauth) return null;
  let refreshToken:string;
  try { refreshToken=unsealSecret(key(),data.refreshToken,'refresh:'+locationId); } catch { return null; }
  oauth.setCredentials({refresh_token:refreshToken});
  return {parent:data.parent as string, token:async()=>{
    const result=await oauth.getAccessToken().catch(()=>null);
    if(!result?.token) throw new Error('GOOGLE_AUTH');
    return result.token;
  }};
}
