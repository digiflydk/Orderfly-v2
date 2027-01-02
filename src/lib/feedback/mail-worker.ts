import 'server-only';
import { drainDeliveryFeedbackRequests } from './delivery-requests';
import { randomUUID } from 'node:crypto';
import { getAdminDb } from '@/lib/firebase-admin';
import { feedbackAutomation, feedbackMailConfig } from './mail-config';
import { FeedbackMailError, FeedbackMailProvider } from './mail-provider';
import { completedFeedbackOrder, feedbackSourceKey, signOrderFeedbackInvitation } from './order-invitations';
import { resolveBookingFeedbackInvitationToken } from '@/lib/integrations/esmeralda-feedback-integration';
import { pendingFeedbackMessage, type FeedbackMailKind, type FeedbackMailSource } from './mail-queue';
import { readActiveQuestionsForBrand } from './question-store';
import { transientReadError } from '@/lib/firestore-transient';
import { feedbackAdminNotificationConfig, feedbackAdminNotifications, type FeedbackAdminNotificationSource } from './admin-notifications';
import { buildFeedbackAdminSummary } from './admin-notification-summary';
const never = Number.MAX_SAFE_INTEGER, leaseMs = 120000;
type Lease = { eventId: string; lease: string; attempts: number };
type Job = (FeedbackMailSource & { kind: FeedbackMailKind } | FeedbackAdminNotificationSource & { kind: 'adminNotification' }) & Lease;
function feedbackOrigin() {
  const url = new URL(process.env.ORDERFLY_FEEDBACK_ORIGIN || 'https://orderfly.dk');
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new FeedbackMailError('invalid_feedback_origin');
  return url.origin;
}
async function context(job: Job) {
  const db = getAdminDb();
  if (job.kind === 'adminNotification') {
    const [settingsDoc, feedback, brand, location] = await Promise.all([
      db.collection('feedbackSettings').doc(job.brandId).get(), db.collection('feedback').doc(job.feedbackId).get(),
      db.collection('brands').doc(job.brandId).get(), db.collection('locations').doc(job.locationId).get(),
    ]);
    const settings = feedbackAutomation(settingsDoc.data()), notifications = feedbackAdminNotifications(job.brandId, settingsDoc.data());
    const data = feedback.data();
    if (!notifications.adminNotificationsEnabled || !notifications.adminNotificationEmail || notifications.adminNotificationEmail !== job.recipientEmail || notifications.adminNotificationEmail !== feedbackAdminNotificationConfig(job.brandId)?.recipientEmail ||
      !data || data.brandId !== job.brandId || data.locationId !== job.locationId || data.sourceId !== job.sourceId || data.sourceType !== job.sourceType ||
      brand.data()?.status !== 'active' || location.data()?.brandId !== job.brandId || location.data()?.isActive === false || !/^[a-f0-9]{64}$/.test(job.feedbackId)) return null;
    // Resolve the respondent so the internal mail shows who answered (#1016). Dully has no stored identity.
    const dully = job.sourceType === 'dully_order';
    let respondentName = dully ? (settings.language === 'en' ? 'Dully customer' : 'Dully-kunde') : (settings.language === 'en' ? 'Unknown customer' : 'Ukendt kunde');
    let respondentEmail: string | null = null;
    if (!dully && typeof data.customerId === 'string' && data.customerId) {
      const customer = (await db.collection('customers').doc(data.customerId).get()).data();
      if (customer && customer.brandId === job.brandId) {
        if (typeof customer.fullName === 'string' && customer.fullName.trim()) respondentName = customer.fullName.trim();
        if (typeof customer.email === 'string' && customer.email.trim()) respondentEmail = customer.email.trim();
      }
    }
    const feedbackSummary = buildFeedbackAdminSummary({
      locale: settings.language, respondentName, respondentEmail, sourceType: job.sourceType, sourceId: job.sourceId,
      receivedAt: data.receivedAt, rating: data.rating, npsScore: data.npsScore, comment: data.comment, responses: data.responses,
    });
    return { email: notifications.adminNotificationEmail, settings, properties: {
      adminUrl: 'https://orderfly.dk/superadmin/feedback/' + job.feedbackId, feedbackId: job.feedbackId, brandId: job.brandId,
      brandName: String(brand.data()?.name || ''), locationName: String(location.data()?.name || ''),
      sourceType: job.sourceType, sourceId: job.sourceId, language: settings.language, feedbackSummary,
    } };
  }
  const [settingsDoc, customer, brand, location, feedback] = await Promise.all([
    db.collection('feedbackSettings').doc(job.brandId).get(), db.collection('customers').doc(job.customerId).get(),
    db.collection('brands').doc(job.brandId).get(), db.collection('locations').doc(job.locationId).get(),
    db.collection('feedback').doc(feedbackSourceKey(job.brandId, job.sourceType, job.sourceId)).get(),
  ]);
  const settings = feedbackAutomation(settingsDoc.data());
  const email = typeof customer.data()?.email === 'string' ? customer.data()!.email.trim().toLowerCase() : '';
  if (!settings.emailEnabled || customer.data()?.brandId !== job.brandId || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || brand.data()?.status !== 'active' || location.data()?.brandId !== job.brandId || location.data()?.isActive === false) return null;
  let answered = feedback.exists;
  let url: string;
  let language = settings.language;
  let experienceType: 'pickup' | 'delivery' | 'booking' = 'booking';
  if (job.sourceType === 'commerce_order') {
    const [order, invite, legacy] = await Promise.all([
      db.collection('orders').doc(job.sourceId).get(), db.collection('feedbackInvitations').doc(job.invitationId).get(),
      db.collection('feedback').where('brandId', '==', job.brandId).where('orderId', '==', job.sourceId).get(),
    ]);
    const data = order.data(), invitation = invite.data();
    if (!data || !completedFeedbackOrder(data,job.sourceId) || data.brandId !== job.brandId || data.locationId !== job.locationId || data.customerDetails?.id !== job.customerId || !invitation || invitation.brandId !== job.brandId || invitation.customerId !== job.customerId || invitation.sourceId !== job.sourceId || invitation.expiresAt <= Date.now() || !['active', 'submitted'].includes(invitation.status)) return null;
    answered ||= legacy.docs.some(d => d.data().customerId === job.customerId) || invitation.status === 'submitted';
    language = invitation.language || 'da';
    experienceType = data.deliveryType === 'Delivery' ? 'delivery' : 'pickup';
    url = feedbackOrigin() + '/feedback?orderToken=' + encodeURIComponent(signOrderFeedbackInvitation(job.invitationId, invitation.expiresAt)) + '&lang=' + encodeURIComponent(invitation.language || 'da');
  } else {
    const invitation = job.invitationToken ? await resolveBookingFeedbackInvitationToken(job.invitationToken) : null;
    if ((job.kind !== 'thankYou' && !settings.bookingAutomaticRequests) || !invitation || invitation.organization_id !== job.brandId || invitation.location_id !== job.locationId || invitation.customer_id !== job.customerId || invitation.booking_id !== job.sourceId || invitation.status === 'revoked' || !invitation.ends_at || !Number.isFinite(Date.parse(invitation.ends_at))) return null;
    answered ||= invitation.status === 'submitted';
    url = feedbackOrigin() + '/feedback?token=' + encodeURIComponent(job.invitationToken!) + '&lang=' + encodeURIComponent(settings.language);
  }
  if (job.kind === 'thankYou' ? !answered || !settings.autoReplyEnabled : answered) return null;
  if (job.kind !== 'thankYou' && !await readActiveQuestionsForBrand(job.brandId, experienceType, language)) return null;
  if (job.kind === 'reminder' && (job.sourceType === 'booking' ? settings.bookingMaxReminders : settings.maxReminders) === 0) return null;
  return { email, settings, properties: { feedbackUrl: job.kind === 'thankYou' ? undefined : url, locationName: String(location.data()?.name || ''), brandName: String(brand.data()?.name || ''), sourceType: job.sourceType, sourceId: job.sourceId, language } };
}

export async function runFeedbackMailWorker(makeProvider = (config: NonNullable<ReturnType<typeof feedbackMailConfig>>) => new FeedbackMailProvider(config), now = Date.now()) {
  await drainDeliveryFeedbackRequests(now).catch(()=>undefined);
  const db = getAdminDb();
  const due = await db.collection('feedbackMailJobs').where('nextAttemptAt', '<=', now).orderBy('nextAttemptAt').limit(10).get();
  const counts = { processed: 0, accepted: 0, suppressed: 0, uncertain: 0, failed: 0 };
  const deadline = Date.now() + 45000;
  for (const doc of due.docs) {
    if (Date.now() > deadline) break;
    const ref = db.collection('feedbackMailJobs').doc(doc.id), lease = randomUUID();
    const job = await db.runTransaction(async tx => {
      const data = (await tx.get(ref)).data();
      if (!data || data.nextAttemptAt > now) return null;
      if (data.state === 'dispatching') {
        tx.update(ref, { state: 'uncertain', lease: null, nextAttemptAt: never, lastError: 'provider_result_unknown', updatedAt: now }); return 'recovered_uncertain' as const;
      }
      if (!['pending', 'preparing'].includes(data.state)) return null;
      tx.update(ref, { state: 'preparing', lease, nextAttemptAt: now + leaseMs, updatedAt: now });
      return { ...data, lease } as Job;
    });
    if (!job) continue;
    counts.processed++;
    if (job === 'recovered_uncertain') { counts.uncertain++; continue; }
    let dispatched = false;
    const finish = async (state: string, lastError: string | null = null, retry = false, reminderMinutes?: number) => db.runTransaction(async tx => {
      const current = (await tx.get(ref)).data(); if (current?.lease !== lease) return;
      const reminderRef = reminderMinutes && job.kind === 'invitation' ? db.collection('feedbackMailJobs').doc(feedbackSourceKey(job.brandId, job.sourceType, job.sourceId) + '-reminder') : null;
      const reminder = reminderRef ? await tx.get(reminderRef) : null;
      const attempts = (current.attempts || 0) + 1;
      tx.update(ref, { state: retry && attempts < 3 ? 'pending' : state, attempts, lease: null, lastError, updatedAt: Date.now(), nextAttemptAt: retry && attempts < 3 ? Date.now() + 60000 : never, ...(state === 'accepted' ? { acceptedAt: Date.now() } : {}) });
      if (reminderRef && !reminder?.exists && job.kind === 'invitation') tx.create(reminderRef, pendingFeedbackMessage({ ...job, reminderDelayMinutes: reminderMinutes }, 'reminder', Date.now() + reminderMinutes! * 60000));
    });
    try {
      const config = job.kind === 'adminNotification' ? feedbackAdminNotificationConfig(job.brandId) : feedbackMailConfig(job.brandId); if (!config) throw new FeedbackMailError('mail_configuration_required');
      const prepared = await context(job);
      if (!prepared) { await finish('suppressed', 'source_replied_or_not_eligible'); counts.suppressed++; continue; }
      const provider = makeProvider(config);
      if (!await provider.eligible(prepared.email)) { await finish('suppressed', 'email_not_subscribed'); counts.suppressed++; continue; }
      // Recheck replies, cancellation and consent after provider preflight, before dispatch.
      const current = await context(job);
      if (!current || current.email !== prepared.email) { await finish('suppressed', 'source_changed'); counts.suppressed++; continue; }
      const ownsLease = await db.runTransaction(async tx => {
        const current = (await tx.get(ref)).data();
        if (current?.lease !== lease || current.state !== 'preparing') return false;
        tx.update(ref, { state: 'dispatching', nextAttemptAt: Date.now() + leaseMs, updatedAt: Date.now() }); return true;
      });
      if (!ownsLease) continue;
      dispatched = true;
      await provider.send(job.eventId, job.kind, current.email, current.properties);
      await finish('accepted', null, false, job.kind === 'invitation' && (job.sourceType === 'booking' ? current.settings.bookingMaxReminders : current.settings.maxReminders) > 0 ? (job.sourceType === 'booking' ? current.settings.bookingReminderAfterMinutes : current.settings.reminderAfterHours * 60) : undefined); counts.accepted++;
    } catch (error) {
      const known = error instanceof FeedbackMailError ? error : new FeedbackMailError(dispatched ? 'provider_result_unknown' : 'provider_preflight_failed', dispatched, !dispatched && transientReadError(error));
      const state = known.uncertain ? 'uncertain' : 'failed';
      await finish(state, known.code, known.retryable); counts[state]++;
    }
  }
  return counts;
}
