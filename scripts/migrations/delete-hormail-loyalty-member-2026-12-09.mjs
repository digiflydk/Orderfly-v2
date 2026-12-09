import { createHash } from 'node:crypto';

export const description = 'Delete the Esmeralda stamp card member signed up with a mistyped hormail.com address (PO-approved), whose correct hotmail.com membership is kept, the same way as "Slet medlemskab" in the portal.';

export const BRAND_ID = 'oeypKaMyYcQjIwaa1PtV';
const TYPO = '@hormail.com', CORRECT = '@hotmail.com';

// Same keys as src/lib/loyalty/stamp-card/model.ts.
const hashKey = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
const memberIdentityKey = email => hashKey('loyalty-member', BRAND_ID, email);
// A member with a discount card is left alone; apply repeats the check inside its transaction.
const discountCards = (db, memberId) => db.collection('discountCardAssignments').where('memberId', '==', memberId).limit(1);
const isTypoMember = member => member?.brandId === BRAND_ID && member.status === 'active' && typeof member.normalizedEmail === 'string' && member.normalizedEmail.endsWith(TYPO);

// Only one mistyped member, and only while the same person's correct membership exists. The plan holds ids only.
export async function plan(db) {
  const members = (await db.collection('loyaltyMembers').where('brandId', '==', BRAND_ID).where('status', '==', 'active').get()).docs;
  const typos = members.filter(doc => isTypoMember(doc.data()));
  if (typos.length === 0) return [];
  if (typos.length > 1) throw new Error(`${typos.length} active hormail.com members; expected one, nothing is planned.`);
  const typo = typos[0], email = typo.data().normalizedEmail, correct = email.slice(0, -TYPO.length) + CORRECT;
  const keep = members.find(doc => doc.data().brandId === BRAND_ID && doc.data().normalizedEmail === correct && doc.data().name === typo.data().name);
  if (!keep) throw new Error(`${typo.id} has no matching hotmail.com membership; nothing is planned.`);
  if (!(await discountCards(db, typo.id).get()).empty) throw new Error(`${typo.id} has a discount card; nothing is planned.`);
  return [{ memberId: typo.id, keepMemberId: keep.id }];
}

// Mirrors deleteMembership in src/lib/loyalty/stamp-card/membership.ts; the purchase-link heartbeat scrubs the order links.
export async function applyItem(db, item) {
  const memberRef = db.collection('loyaltyMembers').doc(item.memberId);
  await db.runTransaction(async tx => {
    const [snap, keep] = await Promise.all([tx.get(memberRef), tx.get(db.collection('loyaltyMembers').doc(item.keepMemberId))]);
    const member = snap.data();
    if (!isTypoMember(member)) throw new Error(`${item.memberId} changed since the preview.`);
    if (keep.data()?.status !== 'active' || keep.data()?.brandId !== BRAND_ID) throw new Error(`${item.keepMemberId} is no longer an active Esmeralda member.`);
    if (!(await tx.get(discountCards(db, item.memberId))).empty) throw new Error(`${item.memberId} has a discount card; nothing is applied.`);
    const rewards = await tx.get(db.collection('loyaltyRewards').where('memberId', '==', item.memberId).where('status', '==', 'available'));
    const mails = await tx.get(db.collection('loyaltyMailOutbox').where('memberId', '==', item.memberId));
    const cardRef = member.currentCardId ? db.collection('loyaltyCards').doc(member.currentCardId) : null;
    const card = cardRef ? (await tx.get(cardRef)).data() : undefined;
    const now = Date.now();
    for (const reward of rewards.docs) if (reward.data().brandId === BRAND_ID) tx.update(reward.ref, { status: 'cancelled' });
    if (cardRef && card?.status === 'active') tx.update(cardRef, { status: 'expired' });
    for (const mail of mails.docs) if (mail.data().brandId === BRAND_ID)
      tx.update(mail.ref, { email: null, name: null, loginUrl: null, nextAttemptAt: Number.MAX_SAFE_INTEGER, updatedAt: now,
        ...(['pending', 'failed'].includes(mail.data().state) ? { state: 'cancelled' } : {}) });
    tx.delete(db.collection('loyaltyMemberIdentities').doc(memberIdentityKey(member.normalizedEmail)));
    tx.set(memberRef, { companyId: member.companyId, brandId: BRAND_ID, status: 'deleted', joinedAt: member.joinedAt, deletedAt: now,
      sessionEpoch: member.sessionEpoch + 1, currentCardId: null, purchaseEventCleanupPending: true });
    tx.create(db.collection('loyaltyEvents').doc(hashKey('deleted', item.memberId)), { companyId: member.companyId, brandId: BRAND_ID, memberId: item.memberId,
      type: 'member_deleted', quantity: 0, amountOre: null, channel: null, source: 'admin', locationId: null, actorId: null, actorName: null,
      reason: 'Dublet med forkert e-mail (hormail.com)', idempotencyKey: null, requestHash: null, cardId: null, rewardId: null, createdAt: now });
  });
}
