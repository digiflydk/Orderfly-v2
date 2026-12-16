import 'server-only';
import { randomBytes, randomInt } from 'node:crypto';
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { z } from 'zod';
import { authorizeTransaction } from '@/lib/access/scoped-data';
import { principalKey } from '@/lib/access/authority';
import { NotificationPlatformClient, NotificationPlatformError } from '@/lib/notifications/platform';
import { adminBrands, type AdminActor } from './stamp-card/admin';
import { consumeLookupLimit, LoyaltyError, type CounterActor } from './stamp-card/counter';
import { loyaltyMailConfig } from './stamp-card/mail';
import { copenhagenDay, hashKey } from './stamp-card/model';
import { GIFT_CODE } from './gift-card-qr';

// Gift cards issued by hand to a named recipient (for example a competition
// winner). The e-mail carries a QR code with a secret token; only its hash is
// stored. Staff scan it in the counter view (or type the short code) and redeem
// it once. Test cards are mailed with a [TEST] subject and are never redeemable.
export const GIFT_CARDS = { cards: 'giftCards', codes: 'giftCardCodes', requests: 'giftCardRequests' } as const;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const QR_ORIGIN = 'https://orderfly.dk';

const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const line = (max: number) => z.string().trim().min(1).max(max).refine(v => !/[\r\n]/.test(v));
const block = (max: number) => z.string().trim().min(1).max(max).transform(v => v.replace(/\r\n?/g, '\n'));
export const issueSchema = z.object({
  brandId: id, name: line(200), email: z.string().trim().toLowerCase().email().max(254),
  title: line(120), description: block(1000), terms: block(1000),
  validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  bookingUrl: z.union([z.literal(''), z.string().trim().max(500).url().refine(v => /^https:\/\/[^\s"'<>\\]+$/.test(v))]),
  test: z.boolean(),
  // One key per filled-in form: a retry after an unknown result returns the same card instead of a second one.
  requestKey: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();
export const giftLookupSchema = z.union([
  z.object({ brandId: id, locationId: id, giftToken: z.string().regex(/^[a-f0-9]{64}$/) }).strict(),
  z.object({ brandId: id, locationId: id, giftCode: z.string().trim().toUpperCase().regex(GIFT_CODE) }).strict(),
]);
export const giftRedeemSchema = z.object({ brandId: id, locationId: id, giftCardId: z.string().regex(/^[a-f0-9]{64}$/), idempotencyKey: z.string().regex(/^[a-f0-9]{64}$/) }).strict();

const cardId = (token: string) => hashKey('gift-card', token);
const codeId = (brandId: string, code: string) => hashKey('gift-card-code', brandId, code);
const newCode = () => 'GK-' + [4, 4].map(n => Array.from({ length: n }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')).join('-');
export const giftQrUrl = (token: string) => `${QR_ORIGIN}/api/gift-cards/qr/${token}`;
// "31. januar 2027" for the mail; the card is valid through that whole Copenhagen day.
const danishDate = (day: string) => new Intl.DateTimeFormat('da-DK', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(day + 'T12:00:00Z'));

async function requireIssuer(db: Firestore, actor: AdminActor, brandId: string) {
  const brand = (await adminBrands(db, actor, 'orderfly.stamp_cards:settings')).find(b => b.brandId === brandId);
  if (!brand) throw new LoyaltyError('forbidden', 403);
  return brand;
}

export async function issueGiftCard(db: Firestore, actor: AdminActor, raw: z.input<typeof issueSchema>, now: number, client = new NotificationPlatformClient()) {
  const input = issueSchema.parse(raw);
  await requireIssuer(db, actor, input.brandId);
  if (input.validUntil < copenhagenDay(now)) throw new LoyaltyError('invalid_input', 400);
  if (!loyaltyMailConfig(input.brandId)) throw new LoyaltyError('mail_configuration_required', 503);
  const requestRef = db.collection(GIFT_CARDS.requests).doc(hashKey('gift-card-request', input.brandId, input.test ? 'test' : 'live', input.requestKey));
  const token = randomBytes(32).toString('hex'), giftCardId = cardId(token);
  // A short code that is already taken is replaced by a new one (32^8 codes, so this is rare).
  for (let attempt = 0; ; attempt++) {
    const code = newCode(), codeRef = db.collection(GIFT_CARDS.codes).doc(codeId(input.brandId, code));
    const created = await db.runTransaction(async tx => {
      const [taken, request] = await Promise.all([tx.get(codeRef), tx.get(requestRef)]);
      if (request.exists) return String(request.data()?.giftCardId);
      if (taken.exists) return false;
      tx.create(requestRef, { brandId: input.brandId, giftCardId, createdAt: now });
      tx.create(codeRef, { brandId: input.brandId, giftCardId });
      tx.create(db.collection(GIFT_CARDS.cards).doc(giftCardId), {
        brandId: input.brandId, code, name: input.name, email: input.email, title: input.title, description: input.description, terms: input.terms,
        validUntil: input.validUntil, bookingUrl: input.bookingUrl, mode: input.test ? 'test' : 'live', status: 'issued',
        // Kept only until the mail is accepted, so a failed send can be retried with the same QR code.
        pendingToken: token, mailState: 'pending', mailError: null, mailAttempts: 0,
        createdAt: now, createdBy: principalKey(actor.identity), createdByName: actor.name,
        redeemedAt: null, redeemedBy: null, redeemedByName: null, redeemedLocationId: null,
      });
      return giftCardId;
    });
    if (created) return { giftCardId: created, mailState: await retryMail(created) };
    if (attempt >= 4) throw new LoyaltyError('unavailable', 503);
  }

  // A repeated request sends the existing card's mail only if it was not accepted yet.
  async function retryMail(id: string) {
    const card = (await db.collection(GIFT_CARDS.cards).doc(id).get()).data();
    return card?.pendingToken ? sendGiftCardMail(db, actor, input.brandId, id, now, client) : String(card?.mailState);
  }
}

// Sends (or retries) the card's mail. The platform deduplicates on the idempotency key,
// so a retry after an unknown result never delivers two different codes.
export async function sendGiftCardMail(db: Firestore, actor: AdminActor, brandId: string, giftCardId: string, now: number, client = new NotificationPlatformClient()) {
  const brand = await requireIssuer(db, actor, brandId);
  const ref = db.collection(GIFT_CARDS.cards).doc(giftCardId);
  const card = (await ref.get()).data();
  if (!card || card.brandId !== brandId || !card.pendingToken || card.mailState === 'accepted') throw new LoyaltyError('invalid_input', 400);
  const config = loyaltyMailConfig(brandId);
  if (!config) throw new LoyaltyError('mail_configuration_required', 503);
  const brandDoc = (await db.collection('brands').doc(brandId).get()).data();
  const logo = String(brandDoc?.logoUrl || '');
  let update: Record<string, unknown>;
  try {
    await client.send({
      idempotencyKey: card.mode === 'test' ? `gift-card-test-${giftCardId}-1` : `gift-card-${giftCardId}`,
      templateKey: 'orderfly.gift_card.issued', organizationId: config.organizationId, senderProfile: config.senderProfile, locale: 'da',
      recipientEmail: card.email, recipientName: card.name, relatedEntity: { type: 'gift_card', id: giftCardId },
      variables: {
        brand_id: brandId, brand_name: brand.brandName, logo_url: /^https:\/\/[^\s"'<>\\]+$/.test(logo) ? logo : '', name: card.name,
        title: card.title, description: card.description, terms: card.terms, valid_until: danishDate(card.validUntil),
        code: card.code, qr_url: giftQrUrl(card.pendingToken), booking_url: card.bookingUrl || '', mode: card.mode,
      },
    });
    update = { mailState: 'accepted', mailError: null, pendingToken: null, mailSentAt: now };
  } catch (error) {
    const failure = error instanceof NotificationPlatformError ? error : new NotificationPlatformError('provider_result_unknown', true);
    update = { mailState: failure.uncertain ? 'uncertain' : 'failed', mailError: failure.code };
  }
  await ref.update({ ...update, mailAttempts: Number(card.mailAttempts || 0) + 1, updatedAt: now });
  return String(update.mailState);
}

export async function listGiftCards(db: Firestore, actor: AdminActor, brandId: string) {
  await requireIssuer(db, actor, brandId);
  const rows = await db.collection(GIFT_CARDS.cards).where('brandId', '==', brandId).get();
  return rows.docs.map(doc => {
    const d = doc.data();
    return { id: doc.id, code: String(d.code), name: String(d.name), email: String(d.email), title: String(d.title), validUntil: String(d.validUntil),
      mode: d.mode === 'test' ? 'test' as const : 'live' as const, status: d.status === 'redeemed' ? 'redeemed' as const : 'issued' as const,
      mailState: String(d.mailState), canResend: !!d.pendingToken && d.mailState !== 'accepted', createdAt: Number(d.createdAt), redeemedAt: d.redeemedAt ?? null };
  }).sort((a, b) => b.createdAt - a.createdAt);
}

function counterView(giftCardId: string, card: FirebaseFirestore.DocumentData, now: number, canRedeem: boolean) {
  const expired = copenhagenDay(now) > card.validUntil;
  return {
    id: giftCardId, code: String(card.code), name: String(card.name), title: String(card.title), description: String(card.description), terms: String(card.terms),
    validUntil: String(card.validUntil), test: card.mode === 'test', expired, redeemedAt: card.redeemedAt ?? null,
    redeemable: canRedeem && card.mode === 'live' && card.status === 'issued' && !expired,
  };
}

async function authorizeCounter(db: Firestore, tx: Transaction, actor: CounterActor, brandId: string, locationId: string, permission: string) {
  await authorizeTransaction(tx, actor.identity, { brandId, locationIds: [locationId] }, permission, 'locations');
  return principalKey(actor.identity);
}

const canRedeemAt = (db: Firestore, actor: CounterActor, brandId: string, locationId: string) =>
  db.runTransaction(tx => authorizeCounter(db, tx, actor, brandId, locationId, 'orderfly.stamp_cards:redeem')).then(() => true, () => false);

// Counter lookup by scanned token or typed code. Misses count against the
// employee's lookup limit, so codes cannot be enumerated.
export async function lookupGiftCard(db: Firestore, actor: CounterActor, input: z.infer<typeof giftLookupSchema>, now: number) {
  const outcome = await db.runTransaction(async tx => {
    const principalId = await authorizeCounter(db, tx, actor, input.brandId, input.locationId, 'orderfly.stamp_cards:counter');
    const recordLookup = await consumeLookupLimit(tx, db, principalId, now);
    let giftCardId: string | null = null;
    if ('giftToken' in input) giftCardId = cardId(input.giftToken);
    else {
      const code = (await tx.get(db.collection(GIFT_CARDS.codes).doc(codeId(input.brandId, input.giftCode)))).data();
      if (code?.brandId === input.brandId) giftCardId = String(code.giftCardId);
    }
    const card = giftCardId ? (await tx.get(db.collection(GIFT_CARDS.cards).doc(giftCardId))).data() : undefined;
    recordLookup();
    return card?.brandId === input.brandId ? { giftCardId: giftCardId!, card } : null;
  });
  if (!outcome) throw new LoyaltyError('gift_card_not_found', 404);
  return counterView(outcome.giftCardId, outcome.card, now, await canRedeemAt(db, actor, input.brandId, input.locationId));
}

// One redemption per card. A retry of the same counter action (same key) after an
// unknown result reports the redemption it made; any other attempt is refused.
export async function redeemGiftCard(db: Firestore, actor: CounterActor, input: z.infer<typeof giftRedeemSchema>, now: number) {
  return db.runTransaction(async tx => {
    const principalId = await authorizeCounter(db, tx, actor, input.brandId, input.locationId, 'orderfly.stamp_cards:redeem');
    const ref = db.collection(GIFT_CARDS.cards).doc(input.giftCardId), card = (await tx.get(ref)).data();
    if (!card || card.brandId !== input.brandId) throw new LoyaltyError('gift_card_not_found', 404);
    if (card.status === 'redeemed' && card.redeemKey === input.idempotencyKey) return counterView(input.giftCardId, card, now, false);
    if (card.mode !== 'live') throw new LoyaltyError('gift_card_test', 409);
    if (card.status !== 'issued') throw new LoyaltyError('gift_card_redeemed', 409);
    if (copenhagenDay(now) > card.validUntil) throw new LoyaltyError('gift_card_expired', 409);
    tx.update(ref, { status: 'redeemed', redeemedAt: now, redeemedBy: principalId, redeemedByName: actor.name, redeemedLocationId: input.locationId, redeemKey: input.idempotencyKey, updatedAt: now });
    tx.create(db.collection('auditLogs').doc(), { module: 'gift_cards', entity: 'gift_card', entityId: input.giftCardId, action: 'restaurant-redeem',
      brandId: input.brandId, locationId: input.locationId, actorId: principalId, timestamp: now });
    return counterView(input.giftCardId, { ...card, status: 'redeemed', redeemedAt: now }, now, false);
  });
}
