import 'server-only';
import { createHash } from 'node:crypto';
import { customerHasEmail } from '@/lib/customer-identity';
import { normalizeEmail } from '@/lib/integrations/esmeralda-customer-contract';
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { NEWSLETTER_CONSENT_VERSION, PREVIOUS_NEWSLETTER_CONSENT_VERSION, newsletterConsentText, type ConsentEvent } from './consent';
export const contactKey = (brandId: string, email: string) => createHash('sha256').update(`${brandId}\n${email.trim().toLowerCase()}`).digest('hex');
export async function recordNewsletterConsent(db: Firestore, input: {
    brandId: string;
    brandName: string;
    locationId: string;
    customerId: string;
    email: string;
    submissionId?: string;
    version?: string;
}) {
    const email = input.email.trim().toLowerCase();
    const key = contactKey(input.brandId, email);
    // Old clients get one stable, legacy event. They cannot refresh its timestamp
    // on retries or cause a new subscription after an opt-out.
    const legacy = !input.submissionId || ![NEWSLETTER_CONSENT_VERSION, PREVIOUS_NEWSLETTER_CONSENT_VERSION].includes(input.version || '');
    const id = createHash('sha256').update(`${key}\n${input.submissionId || 'legacy-checkout-v1'}`).digest('hex');
    const event: ConsentEvent = { id, brandId: input.brandId, customerId: input.customerId, locationId: input.locationId, email, channel: 'email', source: 'checkout',
        capturedAt: Date.now(), version: legacy ? 'checkout-email-en-v1' : input.version!,
        wording: legacy ? 'Subscribe to newsletter. Receive updates and special offers from us.' : newsletterConsentText(input.brandName, input.version) };
    const eventRef = db.collection('marketingConsents').doc(id), jobRef = db.collection('marketingOutbox').doc(id), stateRef = db.collection('marketingContacts').doc(key), customerRef = db.collection('customers').doc(input.customerId);
    await db.runTransaction(async (tx) => {
        const [existing, state, customer] = await Promise.all([tx.get(eventRef), tx.get(stateRef), tx.get(customerRef)]);
        if (existing.exists)
            return;
        if (!customer.exists || customer.data()?.brandId !== input.brandId || !customerHasEmail(customer.data() || {}, email))
            throw new Error('Consent customer scope mismatch');
        const suppressed = state.data()?.state === 'suppressed' && legacy;
        tx.create(eventRef, event);
        tx.create(jobRef, { eventId: id, contactKey: key, brandId: input.brandId, customerId: input.customerId, state: suppressed ? 'suppressed' : 'pending', attempts: 0,
            nextAttemptAt: suppressed ? Number.MAX_SAFE_INTEGER : event.capturedAt, createdAt: event.capturedAt, updatedAt: event.capturedAt });
        tx.set(stateRef, { brandId: input.brandId, customerId: input.customerId, latestEventId: id, updatedAt: event.capturedAt,
            state: suppressed ? 'suppressed' : 'pending', nextReconcileAt: Number.MAX_SAFE_INTEGER }, { merge: true });
        const customerData = customer.data() || {};
        const primaryEmail = normalizeEmail(
            typeof customerData.normalizedEmail === 'string'
                ? customerData.normalizedEmail
                : typeof customerData.email === 'string' ? customerData.email : '',
        );
        if (!suppressed && primaryEmail === email)
            tx.update(customerRef, { marketingConsent: true });
    });
    return id;
}

// Stages an explicit, versioned consent change inside the caller's transaction,
// so it commits atomically with the change that collected it (a loyalty sign-up
// or a portal preference). Reads happen now; call the returned function after
// all other reads. The caller has verified that the customer belongs to the
// brand and has this e-mail; `primaryEmail` says whether it is the customer's
// primary address, the only one `customers.marketingConsent` describes. A newer
// explicit event always becomes the contact's latest event, so it supersedes
// an earlier provider opt-out.
export async function stageExplicitConsent(tx: Transaction, db: Firestore, input: {
    brandId: string;
    customerId: string;
    email: string;
    source: 'loyalty';
    action: 'subscribe' | 'unsubscribe';
    requestId: string;
    capturedAt: number;
    version: string;
    wording: string;
    primaryEmail: boolean;
}) {
    const email = input.email.trim().toLowerCase();
    const key = contactKey(input.brandId, email);
    const id = createHash('sha256').update(`${key}\n${input.source}\n${input.requestId}`).digest('hex');
    const eventRef = db.collection('marketingConsents').doc(id), jobRef = db.collection('marketingOutbox').doc(id), stateRef = db.collection('marketingContacts').doc(key);
    const existing = await tx.get(eventRef);
    return { id, apply: () => {
        if (existing.exists) return;
        const event: ConsentEvent = { id, brandId: input.brandId, customerId: input.customerId, locationId: '', email, channel: 'email', source: input.source,
            capturedAt: input.capturedAt, version: input.version, wording: input.wording, ...(input.action === 'unsubscribe' ? { action: 'unsubscribe' as const } : {}) };
        tx.create(eventRef, event);
        tx.create(jobRef, { eventId: id, contactKey: key, brandId: input.brandId, customerId: input.customerId, state: 'pending', attempts: 0,
            nextAttemptAt: input.capturedAt, createdAt: input.capturedAt, updatedAt: input.capturedAt });
        // Club membership belongs to the contact, so a later checkout consent keeps it.
        tx.set(stateRef, { brandId: input.brandId, customerId: input.customerId, latestEventId: id, updatedAt: input.capturedAt,
            state: 'pending', nextReconcileAt: Number.MAX_SAFE_INTEGER, clubMember: true }, { merge: true });
        if (input.primaryEmail) tx.update(db.collection('customers').doc(input.customerId), { marketingConsent: input.action === 'subscribe' });
    } };
}
