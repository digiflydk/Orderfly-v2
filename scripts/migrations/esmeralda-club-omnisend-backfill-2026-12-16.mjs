import { createHash } from 'node:crypto';

export const description = 'Sync the newsletter contact of every active Esmeralda Club member once more, so Omnisend also marks members who were already newsletter subscribers when they joined the Club.';

export const BRAND_ID = 'oeypKaMyYcQjIwaa1PtV';
// The first run (release 1.19.1, mark club-omnisend-2026-12-16) re-queued the members, but Omnisend
// rejected the update without the email channel (HTTP 400); release 1.19.2 sends it, so the run repeats.
export const MARK = 'club-omnisend-2026-12-17';
// Only a worker from this release sends the membership; an older one would mark a re-queued job synced
// without it, and the contact would then already count as done. So the migration waits for the release.
export const RELEASE = '1.19.2';
export const live = {
  version: async () => { const res = await fetch('https://orderfly.dk/api/health', { signal: AbortSignal.timeout(10_000) });
    return res.ok ? (await res.json()).version : null; },
  wait: ms => new Promise(resolve => setTimeout(resolve, ms)),
};
const atLeast = (v, min) => { const a = String(v).split('.').map(Number), b = min.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((a[i] || 0) !== b[i]) return (a[i] || 0) > b[i]; return true; };
// The run starts right after the merge, before App Hosting serves the release: wait up to 20 minutes
// (the workflow allows 30), then fail so the run is repeated rather than consumed by an older worker.
async function awaitRelease() {
  let version = null;
  for (let attempt = 0; attempt < 40; attempt++) {
    version = await live.version().catch(() => null);
    if (version && atLeast(version, RELEASE)) return;
    await live.wait(30_000);
  }
  throw new Error(`Live Orderfly is ${version}; re-run once release ${RELEASE} serves.`);
}

// The marketing contact of an active Club member (same key as src/lib/marketing/store.ts contactKey; same
// membership rule as isClubMember in src/lib/marketing/worker.ts).
const memberContactKey = member => member?.brandId === BRAND_ID && member.status === 'active' && typeof member.normalizedEmail === 'string'
  && (member.membershipOrigin !== 'discount_invitation' || !!member.currentCardId)
  ? createHash('sha256').update(`${BRAND_ID}\n${member.normalizedEmail.trim().toLowerCase()}`).digest('hex') : null;
// Not yet backfilled, and its latest consent is a subscription that is idle and synced, or failed on the
// rejected membership update: the worker reads the membership when it runs the job again. A pending job
// needs nothing; an opt-out or a suppressed contact is left.
const settled = (contact, job) => (contact.state === 'synced' && job.state === 'synced')
  || (contact.state === 'failed' && job.state === 'failed' && job.lastError === 'provider_http_400');
const eligible = (contact, event, job) => contact?.brandId === BRAND_ID && contact.backfill !== MARK
  && event?.brandId === BRAND_ID && event.action !== 'unsubscribe' && job?.brandId === BRAND_ID && !job.lease && settled(contact, job);

// Reads only. Items hold the member id and the hashed contact key, no e-mail addresses.
export async function plan(db) {
  await awaitRelease();
  const members = (await db.collection('loyaltyMembers').where('brandId', '==', BRAND_ID).where('status', '==', 'active').get()).docs;
  const items = [];
  for (const doc of members) {
    const contactKey = memberContactKey(doc.data());
    const contact = contactKey && (await db.collection('marketingContacts').doc(contactKey).get()).data();
    if (!contact?.latestEventId) continue;
    const [event, job] = await Promise.all(['marketingConsents', 'marketingOutbox'].map(async c => (await db.collection(c).doc(contact.latestEventId).get()).data()));
    if (eligible(contact, event, job)) items.push({ memberId: doc.id, contactKey });
  }
  return items.sort((a, b) => a.contactKey.localeCompare(b.contactKey));
}

// Puts the contact's latest subscription back in the marketing queue once.
export async function applyItem(db, item) {
  const contactRef = db.collection('marketingContacts').doc(item.contactKey);
  await db.runTransaction(async tx => {
    const [member, contactSnap] = await Promise.all([tx.get(db.collection('loyaltyMembers').doc(item.memberId)), tx.get(contactRef)]);
    const contact = contactSnap.data();
    const jobRef = db.collection('marketingOutbox').doc(contact?.latestEventId || '-');
    const [event, job] = await Promise.all([tx.get(db.collection('marketingConsents').doc(contact?.latestEventId || '-')), tx.get(jobRef)]);
    if (memberContactKey(member.data()) !== item.contactKey || !eligible(contact, event.data(), job.data()))
      throw new Error(`${item.contactKey} changed since the preview.`);
    const now = Date.now();
    tx.update(contactRef, { backfill: MARK });
    tx.update(jobRef, { state: 'pending', attempts: 0, lastError: null, nextAttemptAt: now, updatedAt: now, backfill: MARK });
  });
}
