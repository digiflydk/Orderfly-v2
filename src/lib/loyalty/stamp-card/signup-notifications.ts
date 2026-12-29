import 'server-only';
import { randomUUID } from 'node:crypto';
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { z } from 'zod';
import { AuthorityError, principalKey, type VerifiedIdentity } from '@/lib/access/authority';
import { isSuperuser, policySchema } from '@/lib/access/policy';
import { NotificationPlatformClient, NotificationPlatformError } from '@/lib/notifications/platform';
import { loyaltyMailConfig } from './mail';
import { formatKr } from './csv';
import { COLLECTIONS, hashKey } from './model';
import { saveSignupNotificationsSchema, signupNotificationSettings } from './signup-notification-rules';

export const SIGNUP_NOTIFICATIONS = { settings: 'loyaltySignupNotificationSettings', outbox: 'loyaltySignupNotificationOutbox', audit: 'loyaltySignupNotificationAudit' } as const;
const NEVER = Number.MAX_SAFE_INTEGER;
type Actor = { identity: VerifiedIdentity; name: string };

async function requireSuperuserBrand(db: Firestore, tx: Transaction, identity: VerifiedIdentity, brandId: string) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(brandId)) throw new AuthorityError('invalid_identifier', 400);
  const policy = policySchema.safeParse((await tx.get(db.collection('platformAdminControl').doc('access-v1'))).data());
  if (!policy.success || !isSuperuser(policy.data, principalKey(identity)) ||
    !policy.data.companies.some(company => company.active && company.orderflyBrandIds.includes(brandId)) ||
    !(await tx.get(db.collection('brands').doc(brandId))).exists) throw new AuthorityError('forbidden');
}

export async function readSignupNotifications(db: Firestore, actor: Actor, brandId: string) {
  return db.runTransaction(async tx => {
    await requireSuperuserBrand(db, tx, actor.identity, brandId);
    const saved = (await tx.get(db.collection(SIGNUP_NOTIFICATIONS.settings).doc(brandId))).data();
    return { ...signupNotificationSettings(saved, brandId), mailConfigured: Boolean(loyaltyMailConfig(brandId)) };
  });
}

export async function saveSignupNotifications(db: Firestore, actor: Actor, input: z.infer<typeof saveSignupNotificationsSchema>, now: number) {
  const parsed = saveSignupNotificationsSchema.parse(input);
  return db.runTransaction(async tx => {
    await requireSuperuserBrand(db, tx, actor.identity, parsed.brandId);
    const ref = db.collection(SIGNUP_NOTIFICATIONS.settings).doc(parsed.brandId);
    const current = signupNotificationSettings((await tx.get(ref)).data(), parsed.brandId);
    if (current.version !== parsed.version) throw new AuthorityError('record_changed', 409);
    if (parsed.settings.enabled && !loyaltyMailConfig(parsed.brandId)) throw new AuthorityError('mail_configuration_required', 409);
    if (JSON.stringify(current.settings) === JSON.stringify(parsed.settings)) return { ...current, changed: false };
    const version = current.version + 1, actorId = principalKey(actor.identity);
    tx.set(ref, { brandId: parsed.brandId, version, settings: parsed.settings, updatedAt: now, updatedBy: actorId, updatedByName: actor.name });
    tx.create(db.collection(SIGNUP_NOTIFICATIONS.audit).doc(hashKey('signup-notification-settings', parsed.brandId, String(version))), {
      brandId: parsed.brandId, version, before: current.settings, after: parsed.settings, actorId, actorName: actor.name, createdAt: now,
    });
    return { version, settings: parsed.settings, changed: true };
  });
}

export type SignupSource = 'qr' | 'website' | 'checkout';
const SOURCE_LABEL: Record<SignupSource, string> = { qr: 'QR-kode i restauranten', website: 'Hjemmesiden', checkout: 'Ved bestilling på hjemmesiden' };
const CHANNEL_LABEL = { dine_in: 'Spis her', takeaway: 'Takeaway', pickup: 'Afhentning', delivery: 'Levering' } as const;

// Reads the brand's admin-mail setting in the caller's read phase; the returned
// writer joins its write phase, so the outbox commits with the business change.
async function stageAdminMail(db: Firestore, tx: Transaction, brandId: string) {
  const settings = signupNotificationSettings((await tx.get(db.collection(SIGNUP_NOTIFICATIONS.settings).doc(brandId))).data(), brandId);
  if (!settings.settings.enabled || !settings.settings.recipientEmail) return null;
  return (id: string, job: Record<string, unknown> & { joinedAt: number }) => tx.create(db.collection(SIGNUP_NOTIFICATIONS.outbox).doc(id), {
    ...job, settingsVersion: settings.version, recipientEmail: settings.settings.recipientEmail,
    state: 'pending', attempts: 0, nextAttemptAt: job.joinedAt, createdAt: job.joinedAt });
}

// Called only by the new-membership branch, before any transaction writes.
// Existing-member login is excluded.
export async function stageSignupNotification(db: Firestore, tx: Transaction, source: {
  brandId: string; memberId: string; programName: string; joinedAt: number; signupSource: SignupSource;
}) {
  const create = await stageAdminMail(db, tx, source.brandId);
  return { apply() { create?.(hashKey('member-joined-notification', source.brandId, source.memberId), { ...source, kind: 'member_joined' }); } };
}

// Purchase stamps only (counter and paid orders), never corrections. `joinedAt`
// is the stamp time here; the count is the member's current card after it, plus
// any reward the purchase completed.
export async function stageStampNotification(db: Firestore, tx: Transaction, source: {
  brandId: string; memberId: string; programName: string; eventId: string; amountOre: number; channel: keyof typeof CHANNEL_LABEL; at: number;
}) {
  const create = await stageAdminMail(db, tx, source.brandId);
  const { at, ...job } = source;
  return { writes: create ? 1 : 0, apply(outcome: { stamps: number; stampsRequired: number; rewardsEarned: number }) {
    create?.(hashKey('stamp-granted-notification', source.brandId, source.eventId), { ...job, kind: 'stamp_granted', joinedAt: at,
      stamps: outcome.stamps, stampsRequired: outcome.stampsRequired, rewardsEarned: outcome.rewardsEarned });
  } };
}

const common = {
  brandId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/), memberId: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),
  programName: z.string().min(1).max(80), joinedAt: z.number().int().nonnegative().max(8.64e15),
  settingsVersion: z.number().int().positive(), recipientEmail: z.string().email(), attempts: z.number().int().nonnegative(),
  state: z.enum(['pending', 'failed', 'dispatching', 'accepted', 'cancelled', 'uncertain']), nextAttemptAt: z.number(),
};
// Signup jobs queued before release 1.27.0 have no kind or source; their mail omits the source line.
const jobSchema = z.preprocess(value => value && typeof value === 'object' && !('kind' in value) ? { ...value, kind: 'member_joined' } : value,
  z.discriminatedUnion('kind', [
    z.object({ ...common, kind: z.literal('member_joined'), signupSource: z.enum(['qr', 'website', 'checkout']).optional() }),
    z.object({ ...common, kind: z.literal('stamp_granted'), eventId: z.string().regex(/^[a-f0-9]{64}$/), amountOre: z.number().int().nonnegative(),
      channel: z.enum(['dine_in', 'takeaway', 'pickup', 'delivery']), stamps: z.number().int().min(0).max(100), stampsRequired: z.number().int().min(1).max(100),
      rewardsEarned: z.number().int().min(0).max(100) }),
  ]));
type Job = z.infer<typeof jobSchema>;
const jobId = (job: Job) => job.kind === 'stamp_granted'
  ? hashKey('stamp-granted-notification', job.brandId, job.eventId) : hashKey('member-joined-notification', job.brandId, job.memberId);

function message(job: Job, brandName: string, memberName: string) {
  const shared = { brand_id: job.brandId, brand_name: brandName, program_name: job.programName, member_id: job.memberId,
    member_name: memberName.replace(/\s+/g, ' ').trim().slice(0, 200), admin_url: `https://orderfly.dk/superadmin/loyalty/stamp-card/members/${job.memberId}` };
  const at = new Date(job.joinedAt).toISOString();
  if (job.kind === 'stamp_granted') return { templateKey: 'orderfly.stamp_card.stamp_granted' as const, variables: { ...shared,
    amount: formatKr(job.amountOre).replace(/\s/g, ' '), stamps: `${job.stamps} af ${job.stampsRequired}${job.rewardsEarned ? ` · ${job.rewardsEarned} belønning optjent` : ''}`, channel: CHANNEL_LABEL[job.channel], granted_at: at } };
  return { templateKey: 'orderfly.stamp_card.member_joined' as const, variables: { ...shared, joined_at: at,
    ...(job.signupSource ? { signup_source: SOURCE_LABEL[job.signupSource] } : {}) } };
}

export async function deliverSignupNotification(db: Firestore, id: string, now = Date.now(), client = new NotificationPlatformClient()) {
  const ref = db.collection(SIGNUP_NOTIFICATIONS.outbox).doc(id), lease = randomUUID();
  const claimed = await db.runTransaction(async tx => {
    const snap = await tx.get(ref), parsed = jobSchema.safeParse(snap.data());
    // An unreadable job can never be sent: retire it so it does not hold a slot in the due-job query.
    if (!parsed.success) { if (snap.exists) tx.update(ref, { state: 'cancelled', lastError: 'invalid_job', nextAttemptAt: NEVER, updatedAt: now }); return null; }
    if (!['pending', 'failed'].includes(parsed.data.state) || parsed.data.nextAttemptAt > now) return null;
    const job = parsed.data;
    const [settingsDoc, memberDoc, brandDoc, policyDoc] = await Promise.all([
      tx.get(db.collection(SIGNUP_NOTIFICATIONS.settings).doc(job.brandId)),
      tx.get(db.collection(COLLECTIONS.members).doc(job.memberId)), tx.get(db.collection('brands').doc(job.brandId)),
      tx.get(db.collection('platformAdminControl').doc('access-v1')),
    ]);
    const settings = signupNotificationSettings(settingsDoc.data(), job.brandId), member = memberDoc.data(), brand = brandDoc.data();
    const policy = policySchema.safeParse(policyDoc.data());
    const company = policy.success ? policy.data.companies.find(c => c.active && c.orderflyBrandIds.includes(job.brandId)) : null;
    if (!settings.settings.enabled || settings.version !== job.settingsVersion || settings.settings.recipientEmail !== job.recipientEmail ||
      !member || member.brandId !== job.brandId || member.status !== 'active' || (job.kind === 'member_joined' && member.joinedAt !== job.joinedAt) ||
      !brand || brand.status === 'suspended' || !company || company.id !== member.companyId || id !== jobId(job)) {
      tx.update(ref, { state: 'cancelled', nextAttemptAt: NEVER, updatedAt: now }); return null;
    }
    const config = loyaltyMailConfig(job.brandId);
    if (!config) { tx.update(ref, { lastError: 'mail_configuration_required', nextAttemptAt: now + 60_000, updatedAt: now }); return null; }
    tx.update(ref, { state: 'dispatching', lease, nextAttemptAt: NEVER, updatedAt: now });
    return { job, config, mail: message(job, String(brand.name || job.brandId), String(member.name || '')) };
  });
  if (!claimed) return null;
  const { job, config, mail } = claimed;
  let update: Record<string, unknown>;
  try {
    await client.send({ idempotencyKey: `loyalty-${job.kind.replace('_', '-')}-${id}`, templateKey: mail.templateKey,
      organizationId: config.organizationId, senderProfile: config.senderProfile, locale: 'da', recipientEmail: job.recipientEmail,
      relatedEntity: { type: 'loyalty_member', id: job.memberId }, variables: mail.variables });
    update = { state: 'accepted', acceptedAt: now, lastError: null };
  } catch (error) {
    const failure = error instanceof NotificationPlatformError ? error : new NotificationPlatformError('provider_result_unknown', true);
    const attempts = job.attempts + 1;
    update = failure.uncertain ? { state: 'uncertain', attempts, lastError: failure.code }
      : { state: 'failed', attempts, lastError: failure.code, nextAttemptAt: failure.retryable && attempts < 5 ? now + 30_000 * attempts : NEVER };
  }
  await db.runTransaction(async tx => {
    if ((await tx.get(ref)).data()?.lease !== lease) return;
    tx.update(ref, { ...update, lease: null, updatedAt: Date.now() });
  });
  return String(update.state);
}

export async function runSignupNotificationOutbox(db: Firestore, now = Date.now(), deadline = Date.now() + 20_000) {
  const counts: Record<string, number> = {};
  const jobs = await db.collection(SIGNUP_NOTIFICATIONS.outbox).where('nextAttemptAt', '<=', now).orderBy('nextAttemptAt').limit(20).get();
  for (const doc of jobs.docs) {
    if (Date.now() > deadline) break;
    const state = await deliverSignupNotification(db, doc.id, now);
    if (state) counts[state] = (counts[state] || 0) + 1;
  }
  return counts;
}
