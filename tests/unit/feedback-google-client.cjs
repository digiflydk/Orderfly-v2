const {test}=require('node:test'),assert=require('node:assert/strict');
const {loadTs}=require('../helpers/load-ts.cjs');
const {fetchGoogleReviews}=loadTs('src/lib/feedback/google-client.ts');
const review=(id,rating='FIVE')=>({reviewId:id,starRating:rating,comment:'Original text',createTime:'2026-11-01T12:00:00Z',updateTime:'2026-11-02T12:00:00Z',reviewer:{displayName:'Customer'}});
test('pagination filters five stars, preserves source and deduplicates',async()=>{
 let calls=0;
 const rows=await fetchGoogleReviews('accounts/123/locations/456','secret',async(url,opts)=>{
 assert.equal(url.origin,'https://mybusiness.googleapis.com');assert.equal(opts.cache,'no-store');assert.equal(opts.headers.Authorization,'Bearer secret');
 calls++;if(calls===2)assert.equal(url.searchParams.get('pageToken'),'next');
 return Response.json(calls===1?{reviews:[review('a'),review('b','FOUR')],nextPageToken:'next'}:{reviews:[review('a'),review('c')]});});
 assert.equal(calls,2);assert.deepEqual(rows.map(x=>x.reviewId),['a','c']);assert.equal(rows[0].comment,'Original text');
});
test('rejects path injection before sending credentials',async()=>{await assert.rejects(fetchGoogleReviews('accounts/1/locations/2?x=1','token',()=>{throw Error('unexpected request')}),/INVALID_LOCATION/);});
test('Google errors are sanitized and malformed pages fail closed',async()=>{
 for(const [status,code] of [[401,'GOOGLE_AUTH'],[403,'GOOGLE_ACCESS'],[429,'GOOGLE_QUOTA'],[500,'GOOGLE_UNAVAILABLE']]) await assert.rejects(fetchGoogleReviews('accounts/1/locations/2','token',async()=>new Response('secret provider message',{status})),new RegExp(code));
 await assert.rejects(fetchGoogleReviews('accounts/1/locations/2','token',async()=>Response.json({reviews:[{starRating:'FIVE'}]})));
});
test('repeated pagination token fails instead of committing incomplete data',async()=>{await assert.rejects(fetchGoogleReviews('accounts/1/locations/2','token',async()=>Response.json({reviews:[],nextPageToken:'same'})),/GOOGLE_PAGINATION/);});
test('lists managed locations as review parents; provider errors stay sanitized',async()=>{
 const {listGoogleLocations}=loadTs('src/lib/feedback/google-client.ts'),seen=[];
 const rows=await listGoogleLocations('token',async(url,opts)=>{seen.push(url.origin+url.pathname);assert.equal(opts.headers.Authorization,'Bearer token');
  return Response.json(url.hostname.startsWith('mybusinessaccountmanagement')?{accounts:[{name:'accounts/1'}]}:{locations:[{name:'locations/2',title:'Esmeralda'}]});});
 assert.deepEqual(rows,[{parent:'accounts/1/locations/2',title:'Esmeralda'}]);
 assert.deepEqual(seen,['https://mybusinessaccountmanagement.googleapis.com/v1/accounts','https://mybusinessbusinessinformation.googleapis.com/v1/accounts/1/locations']);
 const partial=await listGoogleLocations('token',async url=>url.hostname.startsWith('mybusinessaccountmanagement')?Response.json({accounts:[{name:'accounts/1'},{name:'accounts/2'}]}):url.pathname.includes('accounts/1/')?new Response('denied',{status:403}):Response.json({locations:[{name:'locations/3',title:'B'}]}));
 assert.deepEqual(partial,[{parent:'accounts/2/locations/3',title:'B'}]);
 await assert.rejects(listGoogleLocations('token',async url=>url.hostname.startsWith('mybusinessaccountmanagement')?Response.json({accounts:[{name:'accounts/1'},{name:'accounts/2'}]}):new Response('denied',{status:403})),/GOOGLE_ACCESS/);
 await assert.rejects(listGoogleLocations('token',async()=>new Response('provider detail',{status:403})),/GOOGLE_ACCESS/);
 await assert.rejects(listGoogleLocations('token',async()=>Response.json({accounts:[{name:'accounts/1/../x'}]})));
});
