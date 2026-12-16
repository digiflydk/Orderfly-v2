import 'server-only';
import { AuthorityError, principalKey } from '@/lib/access/authority';
import { authorizeTransaction } from '@/lib/access/scoped-data';
import { resolveKdsScope } from './kds-scope';
import { getOrderTerminalActor, authorizeOrderTerminalTransaction } from '@/lib/terminal-auth/access';

export type LocationEditSource = 'terminal' | 'kds' | 'merchant';
/**
 * Who changes a location's kitchen state, chosen by a fixed server route: the terminal's own location,
 * or `orderfly.orders:edit` on it (KDS on the brand's host, or merchant). `authorize` re-checks inside the transaction.
 */
export async function locationEditor(source: LocationEditSource, scope: { brandId: string; locationId: string }) {
  const kds = source === 'kds' ? await resolveKdsScope() : null;
  if (kds && !kds.locations.some(row => row.brandId === scope.brandId && row.locationId === scope.locationId)) throw new AuthorityError('forbidden');
  const actor = kds ? null : await getOrderTerminalActor(source === 'terminal' ? 'terminal' : 'admin');
  return {
    actorId: actor?.actorId ?? principalKey(kds!.identity),
    authorize: (tx: FirebaseFirestore.Transaction) => actor ? authorizeOrderTerminalTransaction(tx, actor, scope)
      : authorizeTransaction(tx, kds!.identity, scope, 'orderfly.orders:edit', 'location'),
  };
}
