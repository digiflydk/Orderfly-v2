export const description = 'Queue the latest Esmeralda Club newsletter consent of each still-subscribed member once more, so Omnisend also marks members who were already newsletter subscribers when they joined the Club.';

export const BRAND_ID = 'oeypKaMyYcQjIwaa1PtV';
export const MARK = 'club-omnisend-2026-12-16';
// Only a worker from this release writes the membership; an older one would mark a re-queued job synced
// without it, and the mark would then skip that member for good. So the migration waits for the release.
export const RELEASE = '1.17.1';
export const live = { version: async () => (await (await fetch('https://orderfly.dk/api/health')).json()).version };
const atLeast = (v, min) => { const a = String(v).split('.').map(Number), b = min.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((a[i] || 0) !== b[i]) return (a[i] || 0) > b[i]; return true; };

// A Club subscribe event that is still the contact's latest consent, whose job is synced and not yet re-queued.
const eligible = (event, job, contact) => event?.brandId === BRAND_ID && event.source === 'loyalty' && event.action !== 'unsubscribe'
  && job?.brandId === BRAND_ID && job.state === 'synced' && job.backfill !== MARK && !job.lease
  && contact?.latestEventId === event.id && contact.state === 'synced';

// Reads only. Items hold the consent id (a hash), no e-mail addresses.
export async function plan(db) {
  const version = await live.version();
  if (!atLeast(version, RELEASE)) throw new Error(`Live Orderfly is ${version}; re-run once release ${RELEASE} serves.`);
  const events = (await db.collection('marketingConsents').where('brandId', '==', BRAND_ID).where('source', '==', 'loyalty').get()).docs;
  const items = [];
  for (const doc of events) {
    const event = doc.data();
    if (event.action === 'unsubscribe') continue;
    const job = (await db.collection('marketingOutbox').doc(doc.id).get()).data();
    const contact = job ? (await db.collection('marketingContacts').doc(job.contactKey).get()).data() : undefined;
    if (eligible(event, job, contact)) items.push({ consentId: doc.id });
  }
  return items;
}

// Puts the job back in the marketing queue; the worker then marks the existing subscriber as a Club member.
export async function applyItem(db, item) {
  const jobRef = db.collection('marketingOutbox').doc(item.consentId);
  await db.runTransaction(async tx => {
    const [event, job] = await Promise.all([tx.get(db.collection('marketingConsents').doc(item.consentId)), tx.get(jobRef)]);
    const contact = job.exists ? await tx.get(db.collection('marketingContacts').doc(job.data().contactKey)) : null;
    if (!eligible(event.data(), job.data(), contact?.data())) throw new Error(`${item.consentId} changed since the preview.`);
    const now = Date.now();
    tx.update(jobRef, { state: 'pending', attempts: 0, lastError: null, nextAttemptAt: now, updatedAt: now, backfill: MARK });
  });
}
