import 'server-only';
import {getAdminDb} from '@/lib/firebase-admin';
import {readPublicReviews} from './public-reviews';
import type {GoogleReview} from './google-client';
export async function esmeraldaWebsiteReviews(){
 const db=getAdminDb();
 const brands=await db.collection('brands').where('slug','==','esmeralda').limit(2).get();
 if(brands.docs.length!==1)return [];
 const brand=brands.docs[0];
 const locations=await db.collection('locations').where('brandId','==',brand.id).where('slug','==','amager').limit(2).get();
 if(locations.docs.length!==1)return [];
 const location=locations.docs[0];
 const first=await readPublicReviews(brand.id,location.id);if(!first)return [];
 let page=first;
 const own=[...page.reviews];
 for(let i=0;page.next && i<49;i++){const next=await readPublicReviews(brand.id,location.id,page.next);if(!next)break;page=next;own.push(...page.reviews);}
 const result=own.filter(r=>r.rating===5).map(r=>({...r,id:'feedback:'+r.id,source:'esmeralda',photoUrl:null as string|null,reviewUrl:null as string|null,dateApproximate:false}));
 // Google content is shown only after an editor turns on publication for this location's import.
 const data=(await db.collection('googleFeedbackImports').doc(location.id).get()).data();
 if(data?.showPublicly!==true || data.brandId!==brand.id || !(data.expiresAt?.toMillis()>Date.now()))return result;
 for(const r of (data.reviews||[]) as GoogleReview[]){
  const comment=originalGoogleText(r.comment||'');
  if(r.starRating!=='FIVE' || (comment && !isDanish(comment)))continue;
  result.push({id:'google:'+r.reviewId,displayName:r.reviewer.isAnonymous?'Anonym Google-bruger':r.reviewer.displayName||'Google-bruger',comment,rating:5,receivedAt:r.createTime,source:'google',reviewUrl:r.reviewUrl||null,dateApproximate:r.dateApproximate===true,photoUrl:r.reviewer.isAnonymous?null:r.reviewer.profilePhotoUrl||null});
 }
 return result;
}
// Google appends machine translations to a review: the reviewer's own text follows "(Original)",
// otherwise it precedes "(Translated by Google)". Only the original is ever shown.
export function originalGoogleText(comment:string){
 const parts=comment.split(/\(Original\)/i);
 return (parts.length>1?parts[parts.length-1]:comment.split(/\(Translated by Google\)/i)[0]).trim();
}
const DANISH=new Set('og det er et til med på var jeg vi har ikke meget godt gode mad rigtig rigtigt lækker lækre lækkert altid kan anbefale anbefales anbefaler sted stedet tak venlig venligt venlige personale personalet hyggelig hyggeligt bedste dejlig dejligt også så af som men fantastisk fantastiske fik smagte her hurtig hurtigt pizzaen pizzaerne betjening skøn skønt kæmpe sød søde frisk friske perfekt kanon fremragende flinke mums'.split(' '));
// Shared with other languages: count as Danish only when no other-language word appears.
const SHARED=new Set('god super de en'.split(' '));
const OTHER=new Set('the and was is very great good food we with for this it to of place staff nice amazing best delicious really definitely recommend friendly und die das ist sehr gut le la très bon el muy bueno y molto buono di och mycket bra war gute nicht lekker heerlijk het een zeer echt veldig my oh wow lovely awesome excellent'.split(' '));
/** Website shows only Danish Google text: more Danish than other-language common words (æ/ø count as Danish). */
export function isDanish(text:string){
 const words=text.toLowerCase().match(/[\p{L}]+/gu)||[];
 const other=words.filter(w=>OTHER.has(w)).length;
 const danish=words.filter(w=>DANISH.has(w)||(!other && SHARED.has(w))).length+(/[æø]/i.test(text)?2:0);
 return danish>0 && danish>other;
}
