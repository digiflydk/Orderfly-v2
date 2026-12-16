export const description = 'Mark every Esmeralda Club member as one on their marketing contact and sync a still-subscribed contact once more, so Omnisend also marks members who were already newsletter subscribers when they joined the Club.';

export const BRAND_ID = 'oeypKaMyYcQjIwaa1PtV';
export const MARK = 'club-omnisend-2026-12-16';
// Only a worker from this release writes the membership; an older one would mark a re-queued job synced
// without it, and the contact would then already count as done. So the migration waits for the release.
export const RELEASE = '1.17.1';
export const live = { version: async () => (await (await fetch('https://orderfly.dk/api/health')).json()).version };
const atLeast = (v, min) => { const a = String(v).split('.').map(Number), b = min.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((a[i] || 0) !== b[i]) return (a[i] || 0) > b[i]; return true; };

// A contact that is not yet marked as a Club member.
const unmarked = contact => contact?.brandId === BRAND_ID && contact.clubMember !== true;
// The contact's latest consent is a subscription that has been synced and is not in progress: sync it again.
const resync = (contact, event, job) => contact.state === 'synced' && event?.brandId === BRAND_ID && event.action !== 'unsubscribe'
  && job?.brandId === BRAND_ID && job.state === 'synced';

// Reads only. Items hold the hashed contact key, no e-mail addresses.
export async function plan(db) {
  const version = await live.version();
  if (!atLeast(version, RELEASE)) throw new Error(`Live Orderfly is ${version}; re-run once release ${RELEASE} serves.`);
  const events = (await db.collection('marketingConsents').where('brandId', '==', BRAND_ID).where('source', '==', 'loyalty').get()).docs;
  const keys = new Set();
  for (const doc of events) {
    const job = (await db.collection('marketingOutbox').doc(doc.id).get()).data();
    if (job?.brandId === BRAND_ID && job.contactKey) keys.add(job.contactKey);
  }
  const items = [];
  for (const contactKey of [...keys].sort()) {
    if (unmarked((await db.collection('marketingContacts').doc(contactKey).get()).data())) items.push({ contactKey });
  }
  return items;
}

// Marks the member and puts the latest synced subscription back in the marketing queue; the worker then
// sends the membership. A pending job is left to the worker, which reads the mark when it takes the job;
// an opt-out or a suppressed contact only gets the mark.
export async function applyItem(db, item) {
  const contactRef = db.collection('marketingContacts').doc(item.contactKey);
  await db.runTransaction(async tx => {
    const contact = (await tx.get(contactRef)).data();
    if (!unmarked(contact)) throw new Error(`${item.contactKey} changed since the preview.`);
    const jobRef = db.collection('marketingOutbox').doc(contact.latestEventId);
    const [event, job] = await Promise.all([tx.get(db.collection('marketingConsents').doc(contact.latestEventId)), tx.get(jobRef)]);
    // A job the worker holds may sync with a contact read before the mark and lose the membership.
    // Stop instead; the failed run is re-run once the job is done, and plans this contact again.
    if (job.data()?.lease) throw new Error(`${item.contactKey} is being synced; re-run the migration.`);
    const now = Date.now();
    tx.update(contactRef, { clubMember: true });
    if (resync(contact, event.data(), job.data()))
      tx.update(jobRef, { state: 'pending', attempts: 0, lastError: null, nextAttemptAt: now, updatedAt: now, backfill: MARK });
  });
}
