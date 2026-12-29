const {test}=require('node:test'),assert=require('node:assert/strict');
const {loadTs}=require('../helpers/load-ts.cjs');
const {memoryDb}=require('../helpers/marketing-db.cjs');
const migration=import('../../scripts/migrations/esmeralda-stamp-minimum-60-2026-12-29.mjs');
const {defaultProgramSettings}=loadTs('src/lib/loyalty/stamp-card/rules.ts');

const rows=(db,c)=>[...db.rows].filter(([p])=>p.startsWith(c+'/')).map(([p,v])=>({id:p.split('/')[1],...v}));
async function fixture(){
 const {BRAND_ID:B}=await migration,db=memoryDb();
 db.rows.set('platformAdminControl/access-v1',{principals:[],roles:[],memberships:[],
  companies:[{id:'esmeralda',name:'Esmeralda',active:true,locationIds:['l1'],orderflyBrandIds:[B],opsflyOrganizationId:null},
   {id:'other',name:'Andet',active:true,locationIds:['x1'],orderflyBrandIds:['other'],opsflyOrganizationId:null}]});
 db.rows.set('brands/'+B,{name:'Esmeralda',slug:'esmeralda'});db.rows.set('locations/l1',{brandId:B,isActive:true});
 db.rows.set('products/pizza',{brandId:B,productName:'Pizza'});
 const settings={...defaultProgramSettings('Esmeralda'),active:true,minimumAmountOre:10000,reward:{type:'free_product',productIds:['pizza'],categoryIds:[]},
  rewardDescription:'Gratis pizza',terms:'Du får et stempel, når du køber for mindst {minimumsbeløb} kr.',consentText:'Ja tak til nyhedsbrev på e-mail. Du kan altid afmelde dig.'};
 db.rows.set('loyaltyPrograms/'+B,{brandId:B,version:3,settings});
 db.rows.set('loyaltyPrograms/other',{brandId:'other',version:1,settings});
 return {db,B,m:await migration};
}

test('sets only Esmeralda\'s minimum to 60 kr as a new version with published texts and a change log, then plans nothing',async()=>{
 const {db,B,m}=await fixture();
 const [item]=await m.plan(db);
 assert.deepEqual(item,{path:'loyaltyPrograms/'+B,version:3,from:10000,to:6000});
 await m.applyItem(db,item);
 const program=db.rows.get('loyaltyPrograms/'+B);
 assert.equal(program.version,4);assert.equal(program.settings.minimumAmountOre,6000);
 assert.equal(program.updatedByName,'Orderfly (ejerens ønske 2026-12-29)');
 assert.equal(db.rows.get('loyaltyProgramVersions/'+B+'_4').settings.minimumAmountOre,6000);
 // The customer texts state the minimum, so the save publishes a text version that says 60 kr.
 const [published]=rows(db,'loyaltyTextVersions');
 assert.equal(published.programVersion,4);assert.match(published.rendered.terms,/mindst 60 kr\./);assert.doesNotMatch(published.rendered.terms,/mindst 100 kr\./);
 const [event]=rows(db,'loyaltyEvents');
 assert.equal(event.type,'settings_changed');assert.equal(event.actorId,'migration:esmeralda-stamp-minimum-60-2026-12-29');
 assert.deepEqual(event.result.changes,[{field:'minimumAmountOre',from:10000,to:6000}]);
 assert.equal(db.rows.get('loyaltyPrograms/other').settings.minimumAmountOre,10000);
 assert.deepEqual(await m.plan(db),[]);
});

test('a program changed after the preview is not overwritten, and a missing program plans nothing',async()=>{
 const {db,B,m}=await fixture();
 const [item]=await m.plan(db);
 db.rows.set('loyaltyPrograms/'+B,{...db.rows.get('loyaltyPrograms/'+B),version:4});
 await assert.rejects(m.applyItem(db,item),/changed after the preview/);
 assert.equal(db.rows.get('loyaltyPrograms/'+B).settings.minimumAmountOre,10000);
 assert.equal(rows(db,'loyaltyEvents').length,0);
 db.rows.delete('loyaltyPrograms/'+B);
 await assert.rejects(m.plan(db),/no saved stamp card program/);
});
