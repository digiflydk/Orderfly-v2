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
// Words that in reviews are typically Danish. Some are shared with Swedish or Norwegian; the
// letter check and OTHER below reject those languages' common texts, Norwegian may still pass.
const DANISH=new Set('og det ikke meget god godt gode rigtig rigtigt lækker lækre lækkert altid anbefale anbefales anbefaler stedet venlig venligt venlige personalet hyggelig hyggeligt bedste dejlig dejligt også fantastisk fantastiske smagte hurtig hurtigt pizzaen pizzaerne betjening skøn skønt kæmpe sød søde frisk friske fremragende flinke mums kanon tak jeg blev maden altså virkelig elsker deres verdensklasse tilbage anbefalet pizzaer begge'.split(' '));
// Common words of other languages; one of them is enough to skip the review (fail closed).
const OTHER=new Set(('the and was is very great good food we with for this it to of in place staff nice amazing best delicious really definitely recommend friendly my oh wow lovely awesome excellent thanks thank you near at tasty perfect love loved our had '
 +'und die das ist sehr gut gute war nicht alles einfach perfekt lecker essen freundlich toll lekker heerlijk het een zeer echt goede '
 +'le la très bon et parfait parfaits délicieux délicieuses avec el muy bueno y mejor con riquísima buenísima molto buono di ottima ottimo personale gentile gentilissimo buonissima '
 +'och mycket bra trevlig personal riktigt otroligt tillbaka mat gott jag rekommenderas rekommenderar supergod veldig kjempe kjempegod ikkje consiglio questa').split(' '));
/** Website shows only Danish Google text: only Danish letters (a–z, æ, ø, å, é), at least one Danish word (or a lower-case
 * word with æ/ø, so names do not count) and no common word of another language. Fails closed. */
export function isDanish(text:string){
 const words=text.toLowerCase().match(/[\p{L}]+/gu)||[];
 const lower=text.match(/(?<![\p{L}])[\p{Ll}]*[æø][\p{L}]*/gu)||[];
 return !words.some(w=>/[^a-zæøåé]/.test(w) || OTHER.has(w)) && (words.some(w=>DANISH.has(w)) || lower.length>0);
}
