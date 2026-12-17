import 'server-only';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { getAdminDb, getAdminFieldValue } from '@/lib/firebase-admin';
import { AuthorityError } from '@/lib/access/authority';
import { productAvailableAt } from '@/lib/catalog/read-model';
import { locationEditor, type LocationEditSource } from '@/lib/orders/location-editor';
import { activeSoldOutIds, soldOutUntil, type SoldOutItems } from '@/lib/sold-out';

// One small document per location, `locationSoldOut/{locationId}`, read fresh (never cached) by menu and checkout.
const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const schema = z.object({ brandId: id, locationId: id, productId: id, soldOut: z.boolean(), expectedRevision: z.number().int().nonnegative(), requestId: z.string().uuid() }).strict();
const soldOutDoc = (locationId: string) => getAdminDb().collection('locationSoldOut').doc(locationId);
const active = (items: SoldOutItems | undefined, now: number): SoldOutItems =>
  Object.fromEntries(activeSoldOutIds(items, now).map(productId => [productId, items![productId]]));
export class SoldOutError extends Error { constructor(public status: number) { super('sold_out_conflict'); } }

/** Unexpired sold-out product ids of a location. A read error yields [] (menu), or throws when `strict` (checkout). */
export async function readSoldOutProductIds(brandId: string, locationId: string, options: { strict?: boolean } = {}): Promise<string[]> {
  try {
    const data = (await soldOutDoc(locationId).get()).data();
    return data?.brandId === brandId ? activeSoldOutIds(data.items, Date.now()) : [];
  } catch (error) {
    if (options.strict) throw error;
    return [];
  }
}

/** Active markings and revision for the staff page. The caller has authorized the location. */
export async function readSoldOutState(brandId: string, locationId: string): Promise<{ items: SoldOutItems; revision: number }> {
  const data = (await soldOutDoc(locationId).get()).data();
  return data?.brandId === brandId ? { items: active(data.items, Date.now()), revision: data.revision ?? 0 } : { items: {}, revision: 0 };
}

/** Marks or unmarks one product until the location's next opening, atomically with revision, audit and idempotent retry. */
export async function saveSoldOut(input: unknown, source: LocationEditSource) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new SoldOutError(400);
  const command = parsed.data, db = getAdminDb();
  const { actorId, authorize } = await locationEditor(source, { brandId: command.brandId, locationId: command.locationId });
  const fingerprint = createHash('sha256').update(JSON.stringify(command)).digest('hex');
  const audit = db.collection('auditLogs').doc(createHash('sha256').update(`sold-out/${actorId}/${command.requestId}`).digest('hex'));
  const ref = soldOutDoc(command.locationId);
  return db.runTransaction(async tx => {
    const location = (await tx.get(db.collection('locations').doc(command.locationId))).data();
    if (!location || location.brandId !== command.brandId) throw new AuthorityError('forbidden');
    await authorize(tx);
    // All reads precede the writes; the product is read only when marking.
    const [previous, current, product] = await Promise.all([tx.get(audit), tx.get(ref), ...(command.soldOut ? [tx.get(db.collection('products').doc(command.productId))] : [])])
      .then(rows => rows.map(row => row.data()));
    if (current && current.brandId !== command.brandId) throw new AuthorityError('forbidden');
    const now = Date.now(), revision: number = current?.revision ?? 0;
    if (previous) {
      if (previous.fingerprint !== fingerprint) throw new SoldOutError(409);
      return { success: true as const, items: active(current?.items, now), revision };
    }
    if (revision !== command.expectedRevision || !Number.isSafeInteger(revision + 1)) throw new SoldOutError(409);
    // Only a product the location sells online can be marked; unmarking needs no product, it only clears this location's entry.
    if (command.soldOut && (!product || !productAvailableAt(product, command) || product.dineInOnly === true)) throw new SoldOutError(404);
    const items = active(current?.items, now), until = soldOutUntil(location.openingHours, new Date(now));
    if (command.soldOut) items[command.productId] = { until, markedAt: now, markedBy: actorId };
    else delete items[command.productId];
    const changedAt = getAdminFieldValue().serverTimestamp();
    tx.set(ref, { brandId: command.brandId, locationId: command.locationId, items, revision: revision + 1, changedAt });
    tx.create(audit, { action: command.soldOut ? 'product_sold_out' : 'product_back_in_stock', actorId, fingerprint, brandId: command.brandId,
      locationId: command.locationId, productId: command.productId, ...(command.soldOut ? { until } : {}), revision: revision + 1, createdAt: changedAt });
    return { success: true as const, items, revision: revision + 1 };
  });
}
