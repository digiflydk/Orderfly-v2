const {test}=require('node:test'),assert=require('node:assert/strict');
const {loadTs}=require('../helpers/load-ts.cjs');
// Synthetic Firestore, access and Google I/O; the production modules run unchanged.
function setup({superuser=true}={}){
 process.env.ORDERFLY_FEEDBACK_TOKEN_SECRET='synthetic-feedback-token-secret-0123456789';
 const state={allowed:true,fail:false,requests:0,tokens:0,candidates:[{parent:'accounts/1/locations/2',title:'Esmeralda Amager'}],refresh:'synthetic-refresh'};
 const docs=new Map([['brands/b',{status:'active'}],['locations/l',{brandId:'b',isActive:true}]]);
 const stamp=v=>v instanceof Date?{toMillis:()=>v.getTime(),toDate:()=>v}:v;
 const write=(key,data,opts)=>docs.set(key,{...(opts?.merge?docs.get(key):{}),...Object.fromEntries(Object.entries(data).map(([k,v])=>[k,stamp(v)]))});
 const ref=key=>({key,get:async()=>({data:()=>docs.get(key)}),set:async(data,opts)=>write(key,data,opts)});
 const db={collection:c=>({doc:id=>ref(c+'/'+id),limit:()=>({get:async()=>({docs:[...docs.keys()].filter(k=>k.startsWith(c+'/')).map(k=>({id:k.slice(c.length+1),data:()=>docs.get(k)}))})})}),runTransaction:async fn=>fn({get:r=>r.get(),set:(r,data,opts)=>write(r.key,data,opts)})};
 class OAuth2Client{constructor(id,secret,redirect){assert.equal(secret,'synthetic-client-secret');assert.equal(redirect,'https://orderfly.dk/superadmin/feedback/google/callback');}
  generateAuthUrl(o){return 'https://accounts.google.com/o/oauth2/v2/auth?state='+encodeURIComponent(o.state)+'&scope='+o.scope.join(' ')+'&access_type='+o.access_type;}
  async getToken(code){assert.equal(code,'code');return {tokens:{refresh_token:state.refresh,access_token:'access'}};}
  setCredentials(c){assert.equal(c.refresh_token,state.refresh);} async getAccessToken(){state.tokens++;return {token:'access'};}}
 const access={requireFeedbackAccess:async p=>{if(p==='settings:edit'&&!superuser)throw Error('FORBIDDEN');return {uid:'u',brandIds:superuser?null:['b']};},assertFeedbackBrand:(_,b)=>{if(!state.allowed||b!=='b')throw Error('FORBIDDEN')},canEditFeedbackBrand:()=>state.allowed};
 const mocks={'server-only':{},'@/lib/firebase-admin':{getAdminDb:()=>db},'./access':access,'google-auth-library':{OAuth2Client},
  './google-client':{googleParent:/^accounts\/\d+\/locations\/\d+$/,listGoogleLocations:async token=>{assert.equal(token,'access');return state.candidates;},fetchGoogleReviews:async(parent,token)=>{assert.equal(parent,'accounts/1/locations/2');assert.equal(token,'access');state.requests++;if(state.fail)throw Error('GOOGLE_ACCESS');return[{reviewId:'r',starRating:'FIVE'}]}}};
 const mod=loadTs('src/lib/feedback/google-import.ts',mocks), connection=loadTs('src/lib/feedback/google-connection.ts',mocks);
 return {mod,connection,docs,state};
}
async function connect(f){
 await f.connection.saveGoogleClient('123-abc.apps.googleusercontent.com','synthetic-client-secret');
 const {url,nonce}=await f.connection.startGoogleConnect('b','l');
 return f.connection.completeGoogleConnect(new URL(url).searchParams.get('state'),'code',nonce);
}
test('client secret and refresh token are stored sealed; only a platform administrator saves the client',async()=>{
 await assert.rejects(setup({superuser:false}).connection.saveGoogleClient('123-abc.apps.googleusercontent.com','synthetic-client-secret'));
 const f=setup();await assert.rejects(f.connection.saveGoogleClient('not-a-client','synthetic-client-secret'));
 assert.deepEqual(await connect(f),{brandId:'b',locationId:'l',count:1});
 const stored=JSON.stringify([...f.docs.values()]);
 assert.equal(stored.includes('synthetic-client-secret'),false);assert.equal(stored.includes('synthetic-refresh'),false);
 const saved=f.docs.get('googleFeedbackConnections/l');assert.equal(saved.parent,'accounts/1/locations/2');assert.equal(saved.pendingState,undefined);
});
test('consent state is bound to the cookie, single use and tenant-checked',async()=>{
 const f=setup();await f.connection.saveGoogleClient('123-abc.apps.googleusercontent.com','synthetic-client-secret');
 const {url,nonce}=await f.connection.startGoogleConnect('b','l'),stateParam=new URL(url).searchParams.get('state');
 assert.match(url,/business\.manage/);assert.match(url,/access_type=offline/);
 await assert.rejects(f.connection.completeGoogleConnect(stateParam,'code','x'.repeat(43)),/STATE/);
 f.state.allowed=false;await assert.rejects(f.connection.completeGoogleConnect(stateParam,'code',nonce));f.state.allowed=true;
 await f.connection.completeGoogleConnect(stateParam,'code',nonce);
 await assert.rejects(f.connection.completeGoogleConnect(stateParam,'code',nonce),/STATE/);
 f.state.allowed=false;await assert.rejects(f.connection.startGoogleConnect('b','l'));
});
test('several Google locations require an explicit choice among the listed ones',async()=>{
 const f=setup();f.state.candidates=[{parent:'accounts/1/locations/2',title:'A'},{parent:'accounts/1/locations/3',title:'B'}];
 assert.equal((await connect(f)).count,2);assert.equal(f.docs.get('googleFeedbackConnections/l').parent,null);
 assert.equal((await f.mod.importGoogleReviews('b','l')).ok,false);assert.equal(f.state.requests,0);
 await assert.rejects(f.connection.chooseGoogleLocation('b','l','accounts/9/locations/9'));
 await f.connection.chooseGoogleLocation('b','l','accounts/1/locations/2');assert.equal((await f.mod.importGoogleReviews('b','l')).ok,true);
});
test('only authorized brand/location can import; a missing connection never calls Google',async()=>{
 const f=setup();assert.equal((await f.mod.importGoogleReviews('b','l')).ok,false);assert.equal(f.state.requests,0);
 await connect(f);f.state.allowed=false;await assert.rejects(f.mod.importGoogleReviews('b','l'));f.state.allowed=true;
 f.docs.set('locations/l',{brandId:'other'});await assert.rejects(f.mod.importGoogleReviews('b','l'));assert.equal(f.state.requests,0);
});
test('import keeps the publication choice; a failure retains data and expiry',async()=>{
 const f=setup();await connect(f);await assert.rejects(f.mod.setGooglePublic('b','l',true),/NO_IMPORT/);
 assert.equal((await f.mod.importGoogleReviews('b','l')).ok,true);await f.mod.setGooglePublic('b','l',true);
 assert.equal((await f.mod.importGoogleReviews('b','l')).ok,true);const before=f.docs.get('googleFeedbackImports/l');
 assert.equal(before.status,'success');assert.equal(before.showPublicly,true);assert.equal((await f.mod.readGoogleImport('b','l')).showPublicly,true);
 f.state.fail=true;assert.equal((await f.mod.importGoogleReviews('b','l')).ok,false);
 const after=f.docs.get('googleFeedbackImports/l');assert.deepEqual(after.reviews,before.reviews);assert.equal(after.expiresAt.toMillis(),before.expiresAt.toMillis());assert.equal(after.status,'GOOGLE_ACCESS');assert.equal(after.showPublicly,true);
});
test('heartbeat refreshes connected locations daily and retries failures after an hour',async()=>{
 const f=setup();await connect(f);
 assert.deepEqual(await f.mod.runGoogleReviewSync(),{imported:1,failed:0});assert.equal(f.docs.get('googleFeedbackImports/l').importedBy,'system');
 assert.deepEqual(await f.mod.runGoogleReviewSync(),{imported:0,failed:0});assert.equal(f.state.requests,1);
 const ago=h=>({toMillis:()=>Date.now()-h*3600000});
 f.docs.get('googleFeedbackImports/l').importedAt=ago(21);f.state.fail=true;
 assert.deepEqual(await f.mod.runGoogleReviewSync(),{imported:0,failed:1});
 assert.deepEqual(await f.mod.runGoogleReviewSync(),{imported:0,failed:0});
 f.docs.get('googleFeedbackImports/l').attemptedAt=ago(2);f.state.fail=false;f.docs.set('googleFeedbackConnections/x',{brandId:'b',parent:'accounts/1/locations/2'});
 assert.deepEqual(await f.mod.runGoogleReviewSync(),{imported:1,failed:1});assert.equal(f.docs.get('googleFeedbackImports/x').status,'FORBIDDEN');f.docs.set('googleFeedbackImports/x',{brandId:'other',status:'manual'});f.docs.get('googleFeedbackImports/x').attemptedAt=undefined;await f.mod.runGoogleReviewSync();assert.equal(f.docs.get('googleFeedbackImports/x').status,'manual');f.docs.set('googleFeedbackImports/x',{brandId:'b',status:'FORBIDDEN',attemptedAt:{toMillis:()=>Date.now()}});assert.deepEqual(await f.mod.runGoogleReviewSync(),{imported:0,failed:0});f.docs.delete('googleFeedbackConnections/x');f.docs.delete('googleFeedbackImports/x');
 f.docs.set('brands/b',{status:'inactive'});f.docs.get('googleFeedbackImports/l').importedAt=ago(21);
 const requests=f.state.requests;assert.deepEqual(await f.mod.runGoogleReviewSync(),{imported:0,failed:1});assert.equal(f.state.requests,requests);
});
test('expired content is hidden and concurrent imports are rejected',async()=>{const f=setup();await connect(f);f.docs.set('googleFeedbackImports/l',{brandId:'b',reviews:[{reviewId:'old'}],expiresAt:{toMillis:()=>0},leaseUntil:{toMillis:()=>Date.now()+60000}});assert.deepEqual((await f.mod.readGoogleImport('b','l')).reviews,[]);assert.equal((await f.mod.importGoogleReviews('b','l')).ok,false);assert.equal(f.state.requests,0)});
test('manual import uses tenant authorization, rejects malformed data and explicitly controls publication',async()=>{const f=setup(),raw=JSON.stringify([{reviewId:'manual',starRating:'FIVE',dateLabel:'6. nov. 2026',reviewUrl:'https://www.google.com/maps/reviews/test',reviewer:{displayName:'Test'}}]);f.state.allowed=false;await assert.rejects(f.mod.importManualGoogleReviews('b','l',raw,true));f.state.allowed=true;f.docs.set('locations/l',{brandId:'other'});await assert.rejects(f.mod.importManualGoogleReviews('b','l',raw,true));f.docs.set('locations/l',{brandId:'b'});await assert.rejects(f.mod.importManualGoogleReviews('b','l','[]',true));assert.equal(f.docs.has('googleFeedbackImports/l'),false);assert.equal((await f.mod.importManualGoogleReviews('b','l',raw,true)).ok,true);assert.equal(f.docs.get('googleFeedbackImports/l').showPublicly,true);await f.mod.importManualGoogleReviews('b','l',raw,false);assert.equal(f.docs.get('googleFeedbackImports/l').showPublicly,false);assert.equal(f.state.requests,0)});
test('website shows only Danish or text-free Google reviews, in the reviewer\'s own words',async()=>{
 const now=Date.now(),review=(id,comment)=>({reviewId:id,starRating:'FIVE',comment,createTime:'2026-12-01T12:00:00Z',reviewer:{displayName:'Kunde'}});
 const docs={'googleFeedbackImports/l':{brandId:'b',showPublicly:true,expiresAt:{toMillis:()=>now+60000},reviews:[review('da','Rigtig god pizza og venlig betjening'),review('en','Great food and very friendly staff'),review('none',undefined),review('mixed','Great pizza, best in town\n\n(Translated by Google)\nGod pizza'),review('orig','(Translated by Google) Great place\n\n(Original)\nDejligt sted, kommer igen'),{...review('four','Super god mad'),starRating:'FOUR'}]}};
 const db={collection:c=>({where:()=>({where:()=>({limit:()=>({get:async()=>({docs:[{id:c==='brands'?'b':'l'}]})})}),limit:()=>({get:async()=>({docs:[{id:'b'}]})})}),doc:id=>({get:async()=>({data:()=>docs[c+'/'+id]})})})};
 const load=()=>loadTs('src/lib/feedback/website-reviews.ts',{'server-only':{},'@/lib/firebase-admin':{getAdminDb:()=>db},'./public-reviews':{readPublicReviews:async()=>({reviews:[{id:'own',rating:5,comment:'Tak'}]})}});
 const shown=await load().esmeraldaWebsiteReviews();
 assert.deepEqual(shown.map(r=>[r.id,r.comment]),[['feedback:own','Tak'],['google:da','Rigtig god pizza og venlig betjening'],['google:none',''],['google:orig','Dejligt sted, kommer igen']]);
 const {isDanish}=load();
 for(const text of ['Kanon pizza','Smagte skønt','Super lækker mad','Hyggeligt sted med god betjening','Super god pizza','Mega god oplevelse','Elsker deres pizza','Pizza i verdensklasse','Idé: kom tilbage'])assert.equal(isDanish(text),true,text);
 for(const text of ['Sehr gute Pizza, der Service war super','Super lekker, de pizza is heerlijk','Oh my god','Amazing pizza','Super pizza, very good','Super!','Mejor pizza en Copenhague','Pizza de qualité, service impeccable','Top pizza, de beste in Kopenhagen','Pizza et service parfaits','Pizza buonissima, personale gentile','Alles perfekt','Perfekt pizza, trevlig personal','Mad pizza!','Great pizza near Ørestad!','Thanks Søren!','Tasty pizza, tak!','Kjempegod pizza, hyggelig betjening','Riktigt god pizza!','Väldigt god pizza','Det var jättegott','God pizza, kommer tillbaka','Otroligt god pizza','Vi consiglio questa pizzeria','Schön und lecker','Comida increíble'])assert.equal(isDanish(text),false,text);
 docs['googleFeedbackImports/l'].showPublicly=false;assert.deepEqual((await load().esmeraldaWebsiteReviews()).map(r=>r.id),['feedback:own']);
});
