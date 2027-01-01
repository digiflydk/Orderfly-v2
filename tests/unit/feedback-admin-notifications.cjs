const {test}=require('node:test'),assert=require('node:assert/strict');
const {fixture,responseForm}=require('../helpers/feedback-fixture.cjs');
const redirected=promise=>assert.rejects(()=>promise,error=>error.digest==='NEXT_REDIRECT');
function setup(t){
 const values={ORDERFLY_NOTIFICATION_ENDPOINT:'https://notifications.example.test/enqueue',ORDERFLY_NOTIFICATION_ORGANIZATION_ID:'11111111-1111-4111-8111-111111111111',ORDERFLY_NOTIFICATION_SECRET:'synthetic-private-key-for-admin-feedback-tests',ORDERFLY_FEEDBACK_ADMIN_NOTIFICATIONS:JSON.stringify({b:{organizationId:'11111111-1111-4111-8111-111111111111',email:'admin@example.test'}})};
 const previous=Object.fromEntries(Object.keys(values).map(k=>[k,process.env[k]]));Object.assign(process.env,values);
 t.after(()=>{for(const[k,v]of Object.entries(previous))v===undefined?delete process.env[k]:process.env[k]=v;});
 const f=fixture();f.events=[];f.provider=()=>({eligible:async()=>true,send:async(...args)=>f.events.push(args)});
 f.key=f.invitations.feedbackSourceKey('b','commerce_order','order');f.job=()=>f.records.get('feedbackMailJobs/'+f.key+'-adminNotification');return f;
}
test('every new order or booking reply queues exactly one admin mail independently of customer mail',async t=>{
 const f=setup(t);await Promise.all([redirected(f.public.submitFeedbackAction(null,responseForm())),redirected(f.public.submitFeedbackAction(null,responseForm()))]);
 assert.equal([...f.records.keys()].filter(k=>k.startsWith('feedbackMailJobs/')).length,1);assert.equal(f.job().recipientEmail,'admin@example.test');
 await f.mailWorker.runFeedbackMailWorker(f.provider);assert.equal(f.events.length,1);assert.equal(f.events[0][1],'adminNotification');
 assert.equal(f.events[0][2],'admin@example.test');assert.equal(f.events[0][3].adminUrl,'https://orderfly.dk/superadmin/feedback/'+f.key);
 // #1016: the internal mail now carries the answer inline — respondent name + email, source and every question/answer.
 const summary=f.events[0][3].feedbackSummary;
 assert.match(summary,/Fra: QA Guest · private@example\.test/);assert.match(summary,/Kilde: Online-køb · order/);assert.match(summary,/Hvordan var besøget\?: 5 \/ 5/);
 // Invitation/login tokens must never appear in the mail payload.
 assert.doesNotMatch(JSON.stringify(f.events),/invitationToken/);
 await f.mailWorker.runFeedbackMailWorker(f.provider);assert.equal(f.events.length,1);
 await redirected(f.public.submitFeedbackAction(null,responseForm({sourceType:'booking',sourceId:'booking',invitationToken:'valid'})));
 assert.equal([...f.records.values()].filter(v=>v.kind==='adminNotification').length,2);
});
test('feedback and notification persist together or neither persists',async t=>{
 const f=setup(t);f.failure.write=true;
 assert.equal((await f.public.submitFeedbackAction(null,responseForm())).error,true);
 assert.equal(f.job(),undefined);assert.equal(f.records.has('feedback/'+f.key),false);
});
test('disabled, removed, changed-recipient and cross-brand feedback suppress pending notifications',async t=>{
 for(const update of [f=>f.records.set('feedbackSettings/b',{adminNotificationsEnabled:false}),f=>f.records.delete('feedback/'+f.key),f=>f.records.set('feedbackSettings/b',{adminNotificationEmail:'changed@example.test'}),f=>f.records.get('feedback/'+f.key).brandId='other']){
  const f=setup(t);await redirected(f.public.submitFeedbackAction(null,responseForm()));update(f);
  assert.equal((await f.mailWorker.runFeedbackMailWorker(f.provider)).suppressed,1);assert.equal(f.events.length,0);
 }
});
test('legacy replies and brands without a configured recipient do not create new notifications',async t=>{
 const f=setup(t);f.records.set('feedback/legacy',{brandId:'b',customerId:'c',orderId:'order'});await redirected(f.public.submitFeedbackAction(null,responseForm()));assert.equal(f.job(),undefined);
 delete process.env.ORDERFLY_FEEDBACK_ADMIN_NOTIFICATIONS;const other=fixture();await redirected(other.public.submitFeedbackAction(null,responseForm()));assert.equal([...other.records.values()].filter(v=>v.kind==='adminNotification').length,0);
});
test('uncertain dispatch is never blindly retried and admin history omits the recipient',async t=>{
 const f=setup(t);await redirected(f.public.submitFeedbackAction(null,responseForm()));
 const provider=()=>({eligible:async()=>true,send:async()=>{throw new f.mailProvider.FeedbackMailError('unknown',true)}});
 await f.mailWorker.runFeedbackMailWorker(provider);assert.equal(f.job().state,'uncertain');
 await f.mailWorker.runFeedbackMailWorker(f.provider);assert.equal(f.events.length,0);
 assert.doesNotMatch(JSON.stringify(await f.mailAdmin.feedbackMailJobs('b')),/admin@example|private@example|recipientEmail/);
 f.auth.uid='qa-viewer';await assert.rejects(f.mailAdmin.retryFeedbackMailJob(f.key+'-adminNotification',true));
 f.auth.uid='qa-editor';await f.mailAdmin.retryFeedbackMailJob(f.key+'-adminNotification',true);assert.equal(f.job().state,'pending');
});
test('admin recipient settings are brand-scoped and require a valid configured address',async t=>{
 const f=setup(t);f.auth.uid='qa-editor';await f.settings.writeFeedbackSettings({brandId:'b',adminNotificationsEnabled:true,adminNotificationEmail:' Admin@example.test '});
 assert.equal((await f.settings.readFeedbackSettings('b')).adminNotificationEmail,'admin@example.test');
 await assert.rejects(f.settings.writeFeedbackSettings({brandId:'other',adminNotificationsEnabled:true,adminNotificationEmail:'new@example.test'}));
 await assert.rejects(f.settings.writeFeedbackSettings({brandId:'b',adminNotificationEmail:'invalid'}));
 await assert.rejects(f.settings.writeFeedbackSettings({brandId:'b',adminNotificationsEnabled:true,adminNotificationEmail:'wrong@example.test'}));
 await assert.rejects(f.settings.writeFeedbackSettings({brandId:'b',adminNotificationEmail:null,adminNotificationsEnabled:true}));
});
test('provider sends the received template through the brand organization with a stable event ID',async t=>{
 const f=setup(t);let payload;
 const config={platform:{endpoint:process.env.ORDERFLY_NOTIFICATION_ENDPOINT,organizationId:process.env.ORDERFLY_NOTIFICATION_ORGANIZATION_ID,secret:process.env.ORDERFLY_NOTIFICATION_SECRET}};
 const provider=new f.mailProvider.FeedbackMailProvider(config,async(url,options)=>{payload=JSON.parse(options.body);return new Response(null,{status:202})});
 await provider.send('fixed-event','adminNotification','admin@example.test',{language:'da',brandId:'b',feedbackId:f.key,adminUrl:'https://orderfly.dk/superadmin/feedback/'+f.key});
 assert.equal(payload.template_key,'orderfly.feedback.received');assert.equal(payload.idempotency_key,'fixed-event');assert.equal(payload.organization_id,config.platform.organizationId);assert.deepEqual(payload.related_entity,{type:'feedback',id:f.key});
});

test('deletion and resubmission save feedback without colliding with retained notification history',async t=>{
 const f=setup(t);await redirected(f.public.submitFeedbackAction(null,responseForm()));
 await f.mailWorker.runFeedbackMailWorker(f.provider);const event=f.job().eventId;
 assert.equal((await f.admin.deleteFeedback(f.key)).error,false);assert.equal(f.records.has('feedback/'+f.key),false);assert.ok(f.job());
 await redirected(f.public.submitFeedbackAction(null,responseForm()));assert.equal(f.records.has('feedback/'+f.key),true);
 assert.equal(f.job().eventId,event);await f.mailWorker.runFeedbackMailWorker(f.provider);assert.equal(f.events.length,1);
});

// #1016 – feedback summary builder (plain-text body for the internal admin mail)
const {loadTs}=require('../helpers/load-ts.cjs');
const {buildFeedbackAdminSummary}=loadTs('src/lib/feedback/admin-notification-summary.ts',{});

test('summary lists every question and the respondent, da',()=>{
 const s=buildFeedbackAdminSummary({locale:'da',respondentName:'Mette Hansen',respondentEmail:'mette@example.test',sourceType:'booking',sourceId:'bk-1',receivedAt:new Date('2026-12-31T14:25:00Z'),rating:5,npsScore:10,comment:'Lidt røg',
  responses:{q1:{type:'stars',answer:5,questionLabel:'Samlet oplevelse'},q2:{type:'nps',answer:10,questionLabel:'Anbefaling'},q3:{type:'text',answer:'Lidt røg',questionLabel:'Kommentar'}}});
 assert.match(s,/Fra: Mette Hansen · mette@example\.test/);
 assert.match(s,/Kilde: Restaurant booking · bk-1/);
 assert.match(s,/Samlet oplevelse: 5 \/ 5 stjerner/);
 assert.match(s,/Anbefaling: 10 \/ 10/);
 assert.match(s,/Kommentar: Lidt røg/);
 // Comment already shown as the text answer → no duplicate "Kommentar:" block.
 assert.equal((s.match(/Lidt røg/g)||[]).length,1);
});

test('Dully feedback shows the generic respondent and no email',()=>{
 const s=buildFeedbackAdminSummary({locale:'da',respondentName:'Dully-kunde',respondentEmail:null,sourceType:'dully_order',sourceId:'2734999',rating:3,
  responses:{q1:{type:'stars',answer:3,questionLabel:'Maden'},q2:{type:'tags',answer:['Kold','Sen'],questionLabel:'Hvad gik galt'}}});
 assert.match(s,/Kilde: Dully · 2734999/);
 assert.match(s,/Dully-kunde/);
 assert.doesNotMatch(s,/@/);
 assert.match(s,/Hvad gik galt: Kold, Sen/);
});

test('imported feedback without structured responses falls back to core metrics and a comment block',()=>{
 const s=buildFeedbackAdminSummary({locale:'da',respondentName:'Ukendt kunde',sourceType:'commerce_order',sourceId:'o1',rating:4,npsScore:9,comment:'Fint nok',responses:{}});
 assert.match(s,/Samlet vurdering: 4 \/ 5 stjerner/);
 assert.match(s,/Anbefaling \(NPS\): 9 \/ 10/);
 assert.match(s,/\nKommentar:\nFint nok$/);
});

test('english locale uses english labels',()=>{
 const s=buildFeedbackAdminSummary({locale:'en',respondentName:'John Doe',respondentEmail:'john@example.test',sourceType:'commerce_order',sourceId:'o2',responses:{}, rating:5});
 assert.match(s,/From: John Doe · john@example\.test/);
 assert.match(s,/Source: Online order · o2/);
 assert.match(s,/Overall rating: 5 \/ 5 stars/);
});

test('very long content is truncated with a notice and stays plain text',()=>{
 const long='x'.repeat(7000);
 const s=buildFeedbackAdminSummary({locale:'da',respondentName:'A',sourceType:'commerce_order',sourceId:'o3',comment:long,responses:{}});
 assert.ok(s.length<=6200,'summary length capped');
 assert.match(s,/svaret er forkortet/);
 assert.doesNotMatch(s,/[<>]/);
});
