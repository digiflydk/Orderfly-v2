import 'server-only';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { getAdminDb, getAdminFieldValue } from '@/lib/firebase-admin';
import { AuthorityError } from '@/lib/access/authority';
import { locationEditor } from './location-editor';
import { kdsSettingsSchema, parseKdsSettings } from './kds-settings';
import type { CommandErrors } from './location-command';
const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const schema = z.object({ brandId: id, locationId: id, settings: kdsSettingsSchema, expectedRevision: z.number().int().nonnegative(), requestId: z.string().uuid() }).strict();
export class KdsSettingsError extends Error { constructor(public status: number) { super('kds_settings_conflict'); } }
export const kdsSettingsErrors: CommandErrors = { code: 'kds_settings', unavailable: 'Indstillingerne kunne ikke gemmes. Prøv igen med samme handling.',
  rejected: error => error instanceof KdsSettingsError ? { status: error.status, error: 'kds_settings_invalid', message: 'Indstillingerne er ændret eller ugyldige. Opdater og prøv igen.' } : null };
export async function saveKdsSettings(input: unknown, source: 'kds' | 'terminal') {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new KdsSettingsError(400);
  const command = parsed.data, db = getAdminDb();
  const { actorId, authorize } = await locationEditor(source, { brandId: command.brandId, locationId: command.locationId });
  const fingerprint = createHash('sha256').update(JSON.stringify(command)).digest('hex');
  const audit = db.collection('auditLogs').doc(createHash('sha256').update(`kds-settings/${actorId}/${command.requestId}`).digest('hex'));
  return db.runTransaction(async tx => {
    const ref = db.collection('locations').doc(command.locationId), location = (await tx.get(ref)).data();
    if (!location || location.brandId !== command.brandId) throw new AuthorityError('forbidden');
    await authorize(tx);
    const previous = (await tx.get(audit)).data();
    if (previous) {
      if (previous.fingerprint !== fingerprint) throw new KdsSettingsError(409);
      return { success: true, revision: previous.revision };
    }
    const revision = location.kdsSettingsRevision ?? 0;
    if (revision !== command.expectedRevision || !Number.isSafeInteger(revision + 1)) throw new KdsSettingsError(409);
    // Only a print lead-time change may reopen the collection window for held jobs.
    const printTimingChanged = parseKdsSettings(location.kdsSettings).preorderMinutes !== command.settings.preorderMinutes;
    tx.update(ref, { kdsSettings: command.settings, kdsSettingsRevision: revision + 1, ...(printTimingChanged ? { kdsSettingsChangedAt: Date.now() } : {}) });
    tx.create(audit, { action: 'kds_settings_changed', actorId, fingerprint, brandId: command.brandId, locationId: command.locationId, settings: command.settings, revision: revision + 1, createdAt: getAdminFieldValue().serverTimestamp() });
    return { success: true, revision: revision + 1 };
  });
}
