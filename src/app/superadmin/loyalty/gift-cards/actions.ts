'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase-admin';
import { requirePlatformSuperuser } from '@/lib/access/orderfly-session';
import { AuthorityError } from '@/lib/access/authority';
import { issueGiftCard, listGiftCards, sendGiftCardMail } from '@/lib/loyalty/gift-cards';

const messages = new Set(['invalid_input', 'forbidden', 'unauthorized', 'mail_configuration_required']);
function failure(error: unknown) {
  const code = error instanceof z.ZodError ? 'invalid_input' : error instanceof AuthorityError ? error.code : error && typeof error === 'object' && 'code' in error ? String(error.code) : 'unavailable';
  return { ok: false as const, error: messages.has(code) ? code : 'unavailable' };
}

export async function issueGiftCardAction(input: Parameters<typeof issueGiftCard>[2]) {
  try {
    const session = await requirePlatformSuperuser(), db = getAdminDb(), actor = { identity: session.identity, name: session.name };
    const { mailState } = await issueGiftCard(db, actor, input, Date.now());
    revalidatePath('/superadmin/loyalty/gift-cards');
    return { ok: true as const, mailState, rows: await listGiftCards(db, actor, input.brandId) };
  } catch (error) { return failure(error); }
}

export async function resendGiftCardAction(brandId: string, giftCardId: string) {
  try {
    const session = await requirePlatformSuperuser(), db = getAdminDb(), actor = { identity: session.identity, name: session.name };
    if (typeof brandId !== 'string' || typeof giftCardId !== 'string' || !/^[a-f0-9]{64}$/.test(giftCardId)) return { ok: false as const, error: 'invalid_input' };
    const mailState = await sendGiftCardMail(db, actor, brandId, giftCardId, Date.now());
    revalidatePath('/superadmin/loyalty/gift-cards');
    return { ok: true as const, mailState, rows: await listGiftCards(db, actor, brandId) };
  } catch (error) { return failure(error); }
}
