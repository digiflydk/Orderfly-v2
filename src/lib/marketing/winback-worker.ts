import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { copenhagenDay } from '@/lib/loyalty/stamp-card/day';
import { marketingConfig } from './config';
import { emailChannel } from './consent';
import { normalizedEmail } from './order-event';
import { MarketingError, Omnisend } from './provider';
import { contactKey } from './store';
import { freeCode } from './winback-codes';
import { WINBACK_STAGES, codeExpiry, lastPurchaseAt, winbackBrands, winbackStage } from './winback-rules';

// Daily win-back scan (docs/marketing-winback.md). Orderfly decides who is due;
// Omnisend only turns each `win-back` event into the stage's mail.
const RUNS = 'marketingWinbackRuns', OUTBOX = 'marketingWinbackOutbox';
const RUN_LEASE = 10 * 60_000;
type Row = Record<string, any>;
type Job = { brandId: string; customerId: string; stage: number; weeks: number; member: boolean; lastPurchaseAt: number;
  state: 'pending' | 'dispatching' | 'accepted' | 'uncertain' | 'suppressed'; createdAt: number; updatedAt: number; lastError?: string | null; code?: string };

const hash = (...parts: unknown[]) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
// Omnisend requires a UUID event ID; derive a stable one from the job.
const uuid = (hex: string) => `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;

async function activeMembers(db: Firestore, brandId: string) {
  const byCustomer = new Map<string, Row | null>();
  for (const doc of (await db.collection('loyaltyMembers').where('brandId', '==', brandId).get()).docs) {
    const m = doc.data();
    // An ambiguous membership is never treated as the customer's.
    if (m.status === 'active' && typeof m.customerId === 'string') byCustomer.set(m.customerId, byCustomer.has(m.customerId) ? null : m);
  }
  return byCustomer;
}

// The customer may only be mailed while the contact is subscribed and still
// belongs to this customer's primary address.
function mailable(brandId: string, contactId: string, contact: Row | undefined, customer: Row | undefined) {
  const email = normalizedEmail(customer?.email);
  return !!email && !!contact && !!customer && contact.brandId === brandId && contact.state === 'synced' && contact.providerStatus !== 'unsubscribed'
    && customer.brandId === brandId && !customer.deletedAt && !['deleted', 'inactive'].includes(customer.status)
    && contactKey(brandId, email) === contactId ? email : null;
}

async function claimRun(db: Firestore, brandId: string, now: number) {
  const ref = db.collection(RUNS).doc(`${brandId}_${copenhagenDay(now)}`);
  const claimed = await db.runTransaction(async tx => {
    const run = (await tx.get(ref)).data();
    if (run?.state === 'done' || (run?.state === 'running' && run.startedAt > now - RUN_LEASE)) return false;
    tx.set(ref, { brandId, day: copenhagenDay(now), state: 'running', startedAt: now });
    return true;
  });
  return claimed ? ref : null;
}

// Queues one job per customer, stage and purchase cycle. Rerunning a day is safe.
async function scan(db: Firestore, brandId: string, now: number) {
  const counts = { contacts: 0, queued: 0 };
  const runRef = await claimRun(db, brandId, now);
  if (!runRef) return counts;
  const members = await activeMembers(db, brandId);
  const contacts = (await db.collection('marketingContacts').where('brandId', '==', brandId).get()).docs
    .filter(doc => doc.data().state === 'synced' && typeof doc.data().customerId === 'string');
  for (let i = 0; i < contacts.length; i += 300) {
    const chunk = contacts.slice(i, i + 300);
    const customers = await db.getAll(...chunk.map(doc => db.collection('customers').doc(doc.data().customerId)));
    for (const [index, contact] of chunk.entries()) {
      counts.contacts++;
      const customerId = contact.data().customerId as string, customer = customers[index].data();
      if (!mailable(brandId, contact.id, contact.data(), customer)) continue;
      const member = members.get(customerId) ?? null;
      const last = lastPurchaseAt({ customer, member });
      const due = winbackStage(last, now);
      if (!due || last === null) continue;
      const job: Job = { brandId, customerId, stage: due.stage, weeks: due.weeks, member: !!member, lastPurchaseAt: last,
        state: 'pending', createdAt: now, updatedAt: now };
      const ref = db.collection(OUTBOX).doc(hash('winback', brandId, customerId, due.stage, last));
      if (await db.runTransaction(async tx => (await tx.get(ref)).exists ? false : (tx.create(ref, job), true))) counts.queued++;
    }
  }
  await runRef.set({ state: 'done', finishedAt: Date.now(), ...counts }, { merge: true });
  return counts;
}

async function dispatch(db: Firestore, brandId: string, now: number, makeProvider: typeof defaultProvider, deadline: number) {
  const counts = { accepted: 0, suppressed: 0, failed: 0, uncertain: 0, noCode: 0 };
  const config = marketingConfig(brandId);
  if (!config) return counts;
  // One batch per stage, so jobs waiting for a depleted stage's codes never hold back the other stages.
  const pending = db.collection(OUTBOX).where('brandId', '==', brandId).where('state', '==', 'pending');
  const jobs = (await Promise.all(WINBACK_STAGES.map(s => pending.where('stage', '==', s.stage).limit(50).get()))).flatMap(q => q.docs);
  if (!jobs.length) return counts;
  const provider = makeProvider(config);
  // A provider failure changes no job: they stay pending and expire after the stage window.
  try { await provider.verifyBrand(); } catch { counts.failed = jobs.length; return counts; }
  for (const snap of jobs) {
    if (Date.now() + 10_000 >= deadline) break;
    let claim: { email: string; member: boolean; code: string } | 'suppressed' | 'no_code' | null;
    try {
      // Eligibility is rechecked atomically with the claim: still subscribed, still in
      // the stage window and no purchase since the job was queued. The claim also takes
      // the customer's own single-use discount code; without a free code the job waits.
      claim = await db.runTransaction(async tx => {
        const job = (await tx.get(snap.ref)).data() as Job | undefined;
        if (job?.state !== 'pending') return null;
        const customer = (await tx.get(db.collection('customers').doc(job.customerId))).data();
        const email = normalizedEmail(customer?.email), key = email ? contactKey(brandId, email) : '';
        const contact = email ? (await tx.get(db.collection('marketingContacts').doc(key))).data() : undefined;
        const members = (await tx.get(db.collection('loyaltyMembers').where('customerId', '==', job.customerId))).docs
          .map(doc => doc.data()).filter(m => m.brandId === brandId && m.status === 'active');
        const member = members.length === 1 ? members[0] : null;
        const due = !!email && winbackStage(job.lastPurchaseAt, now)?.stage === job.stage && mailable(brandId, key, contact, customer)
          && contact?.customerId === job.customerId && lastPurchaseAt({ customer, member }) === job.lastPurchaseAt;
        if (!due) { tx.update(snap.ref, { state: 'suppressed', lastError: 'not_due', updatedAt: Date.now() }); return 'suppressed'; }
        const code = await freeCode(tx, db, brandId, job.stage);
        if (!code) return 'no_code';
        tx.update(code.ref, { state: 'assigned', jobId: snap.id, customerId: job.customerId, assignedAt: Date.now() });
        tx.update(snap.ref, { state: 'dispatching', code: code.code, updatedAt: Date.now() });
        return { email, member: !!member, code: code.code };
      });
    } catch {
      counts.failed++; continue;
    }
    if (claim === 'suppressed') counts.suppressed++;
    if (claim === 'no_code') counts.noCode++;
    if (!claim || typeof claim === 'string') continue;
    const job = snap.data() as Job;
    try {
      const sentAt = Date.now();
      await provider.sendEvent({ eventName: 'win-back', origin: 'api', eventID: uuid(snap.id), eventTime: new Date(sentAt).toISOString(),
        contact: { email: claim.email }, properties: { stage: job.stage, weeks: job.weeks, member: claim.member, code: claim.code, expires: codeExpiry(sentAt) } });
      await snap.ref.update({ state: 'accepted', lastError: null, updatedAt: Date.now() }); counts.accepted++;
    } catch (error) {
      // Only this claim owns the dispatching job. Omnisend does not deduplicate
      // automation events, so a job whose send started is never sent again.
      await snap.ref.update({ state: 'uncertain', lastError: error instanceof MarketingError ? error.code : 'winback_failed', updatedAt: Date.now() });
      counts.uncertain++;
    }
  }
  return counts;
}

const defaultProvider = (config: NonNullable<ReturnType<typeof marketingConfig>>) => new Omnisend(config);

// Superadmin test: the six mails (each stage, member and not) to one subscribed
// Omnisend contact, with a dummy code, so no Mealo code is used and no job is touched.
export async function sendWinbackTest(brandId: string, address: string, makeProvider = defaultProvider) {
  const config = winbackBrands().includes(brandId) ? marketingConfig(brandId) : null, email = normalizedEmail(address);
  if (!config) throw new MarketingError('winback_disabled', false);
  const provider = makeProvider(config);
  await provider.verifyBrand();
  if (!email || emailChannel(await provider.contact(email), email)?.status !== 'subscribed') throw new MarketingError('not_subscribed', false);
  const sentAt = Date.now();
  for (const { stage, weeks } of WINBACK_STAGES) for (const member of [true, false])
    await provider.sendEvent({ eventName: 'win-back', origin: 'api', eventID: randomUUID(), eventTime: new Date(sentAt).toISOString(),
      contact: { email }, properties: { stage, weeks, member, code: 'TESTKODE', expires: codeExpiry(sentAt) } });
}

export async function runWinbackWorker(db: Firestore, now = Date.now(), makeProvider = defaultProvider, deadline = Date.now() + 45_000) {
  const result: Record<string, unknown> = {};
  for (const brandId of winbackBrands()) {
    if (!marketingConfig(brandId)) { result[brandId] = { skipped: 'omnisend_not_configured' }; continue; }
    result[brandId] = { ...(await scan(db, brandId, now)), ...(await dispatch(db, brandId, now, makeProvider, deadline)) };
  }
  return result;
}
