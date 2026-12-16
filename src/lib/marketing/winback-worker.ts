import 'server-only';
import { createHash } from 'node:crypto';
import type { DocumentReference, Firestore } from 'firebase-admin/firestore';
import { copenhagenDay } from '@/lib/loyalty/stamp-card/day';
import { marketingConfig } from './config';
import { normalizedEmail } from './order-event';
import { MarketingError, Omnisend } from './provider';
import { contactKey } from './store';
import { lastPurchaseAt, winbackBrands, winbackStage } from './winback-rules';

// Daily win-back scan (docs/marketing-winback.md). Orderfly decides who is due;
// Omnisend only turns each `win-back` event into the stage's mail.
const RUNS = 'marketingWinbackRuns', OUTBOX = 'marketingWinbackOutbox';
const RUN_LEASE = 10 * 60_000, MAX_ATTEMPTS = 5;
type Row = Record<string, any>;
type Job = { brandId: string; customerId: string; stage: number; weeks: number; member: boolean; lastPurchaseAt: number;
  state: 'pending' | 'dispatching' | 'accepted' | 'uncertain' | 'suppressed' | 'failed'; attempts: number; createdAt: number; updatedAt: number; lastError?: string | null };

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
        state: 'pending', attempts: 0, createdAt: now, updatedAt: now };
      const ref = db.collection(OUTBOX).doc(hash('winback', brandId, customerId, due.stage, last));
      if (await db.runTransaction(async tx => (await tx.get(ref)).exists ? false : (tx.create(ref, job), true))) counts.queued++;
    }
  }
  await runRef.set({ state: 'done', finishedAt: Date.now(), ...counts }, { merge: true });
  return counts;
}

async function finish(ref: DocumentReference, state: Job['state'], error: string | null, attempts?: number) {
  await ref.update({ state, lastError: error, updatedAt: Date.now(), ...(attempts === undefined ? {} : { attempts }) });
}

async function dispatch(db: Firestore, brandId: string, makeProvider: typeof defaultProvider, deadline: number) {
  const counts = { accepted: 0, suppressed: 0, failed: 0, uncertain: 0 };
  const config = marketingConfig(brandId);
  if (!config) return counts;
  const jobs = await db.collection(OUTBOX).where('state', '==', 'pending').limit(50).get();
  let provider: ReturnType<typeof defaultProvider> | null = null;
  for (const snap of jobs.docs) {
    if (Date.now() + 10_000 >= deadline) break;
    const job = snap.data() as Job;
    if (job.brandId !== brandId) continue;
    let sent = false;
    try {
      // Recheck subscription and that no purchase has happened since the job was queued.
      const customer = (await db.collection('customers').doc(job.customerId).get()).data();
      const email = normalizedEmail(customer?.email);
      const contact = email ? (await db.collection('marketingContacts').doc(contactKey(brandId, email)).get()).data() : undefined;
      const member = (await db.collection('loyaltyMembers').where('customerId', '==', job.customerId).get()).docs
        .map(doc => doc.data()).filter(m => m.brandId === brandId && m.status === 'active');
      if (!email || !mailable(brandId, contactKey(brandId, email), contact, customer) || contact?.customerId !== job.customerId
        || lastPurchaseAt({ customer, member: member.length === 1 ? member[0] : null }) !== job.lastPurchaseAt) {
        await finish(snap.ref, 'suppressed', 'not_due'); counts.suppressed++; continue;
      }
      provider ??= makeProvider(config);
      await provider.verifyBrand();
      const claimed = await db.runTransaction(async tx => {
        if ((await tx.get(snap.ref)).data()?.state !== 'pending') return false;
        tx.update(snap.ref, { state: 'dispatching', updatedAt: Date.now() });
        return true;
      });
      if (!claimed) continue;
      sent = true;
      await provider.sendEvent({ eventName: 'win-back', origin: 'api', eventID: uuid(snap.id), eventTime: new Date().toISOString(),
        contact: { email }, properties: { stage: job.stage, weeks: job.weeks, member: member.length === 1 } });
      await finish(snap.ref, 'accepted', null); counts.accepted++;
    } catch (error) {
      const code = error instanceof MarketingError ? error.code : 'winback_failed';
      // Omnisend does not deduplicate automation events: never resend after a send started.
      if (sent) { await finish(snap.ref, 'uncertain', code); counts.uncertain++; }
      else {
        const attempts = (job.attempts || 0) + 1;
        await finish(snap.ref, attempts >= MAX_ATTEMPTS ? 'failed' : 'pending', code, attempts); counts.failed++;
      }
    }
  }
  return counts;
}

const defaultProvider = (config: NonNullable<ReturnType<typeof marketingConfig>>) => new Omnisend(config);

export async function runWinbackWorker(db: Firestore, now = Date.now(), makeProvider = defaultProvider, deadline = Date.now() + 45_000) {
  const result: Record<string, unknown> = {};
  for (const brandId of winbackBrands()) {
    if (!marketingConfig(brandId)) { result[brandId] = { skipped: 'omnisend_not_configured' }; continue; }
    result[brandId] = { ...(await scan(db, brandId, now)), ...(await dispatch(db, brandId, makeProvider, deadline)) };
  }
  return result;
}
