'use server';
import { cookies, headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { importGoogleReviews, importManualGoogleReviews, setGooglePublic } from '@/lib/feedback/google-import';
import { chooseGoogleLocation, saveGoogleClient, startGoogleConnect, GOOGLE_STATE_COOKIE } from '@/lib/feedback/google-connection';
const PAGE='/superadmin/feedback/google';
export async function runGoogleImport(brandId:string,locationId:string) {
  try { const result=await importGoogleReviews(brandId,locationId); revalidatePath(PAGE); return result; }
  catch { return {ok:false,message:'Importen kunne ikke startes. Kontrollér din adgang og lokationen.'}; }
}

export async function runManualImport(brandId:string,locationId:string,raw:string,publish:boolean){
 try {const result=await importManualGoogleReviews(brandId,locationId,raw,publish);revalidatePath(PAGE);return result;}
 catch {return {ok:false,message:'Importen blev afvist. Kontrollér adgang, datoer, Google-links og højst 100 unikke femstjernede anmeldelser.'};}
}

export async function saveClient(clientId:string,clientSecret:string){
 try {await saveGoogleClient(clientId.trim(),clientSecret.trim());revalidatePath(PAGE);return {ok:true,message:'Google OAuth-klienten er gemt.'};}
 catch {return {ok:false,message:'Klienten blev afvist. Kun platformadministratorer kan gemme den, og klient-id skal ende på .apps.googleusercontent.com.'};}
}

export async function connectGoogle(brandId:string,locationId:string){
 const h=await headers();
 if((h.get('x-forwarded-host') ?? h.get('host'))!=='orderfly.dk') return {ok:false,message:'Åbn Superadmin på orderfly.dk for at forbinde Google.'};
 try {
  const {url,nonce}=await startGoogleConnect(brandId,locationId);
  (await cookies()).set(GOOGLE_STATE_COOKIE,nonce,{httpOnly:true,secure:true,sameSite:'lax',path:'/',maxAge:600});
  return {ok:true,url,message:''};
 } catch(error) {
  return {ok:false,message:error instanceof Error && error.message==='GOOGLE_CLIENT'?'Gem Google OAuth-klienten først.':'Forbindelsen kunne ikke startes. Kontrollér din adgang og lokationen.'};
 }
}

export async function chooseLocation(brandId:string,locationId:string,parent:string){
 try {await chooseGoogleLocation(brandId,locationId,parent);return await runGoogleImport(brandId,locationId);}
 catch {return {ok:false,message:'Google-lokationen kunne ikke vælges.'};}
}

export async function setPublic(brandId:string,locationId:string,showPublicly:boolean){
 try {await setGooglePublic(brandId,locationId,showPublicly);revalidatePath(PAGE);return {ok:true,message:showPublicly?'Google-anmeldelserne vises nu på hjemmesiden.':'Google-anmeldelserne er fjernet fra hjemmesiden.'};}
 catch {return {ok:false,message:'Indstillingen kunne ikke gemmes. Hent anmeldelserne først.'};}
}
