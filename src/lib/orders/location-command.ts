import 'server-only';
import { AuthorityError } from '@/lib/access/authority';
import { getOrigin } from '@/lib/url';

/** Shared HTTP shell of the terminal, KDS and merchant routes that change a location's kitchen state. */
export const noStore = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', Vary: 'Cookie' } });
const failure = (error: string, message: string, status: number) => noStore({ success: false, error, message }, status);
class CommandInputError extends Error { constructor(public status: 400 | 403) { super('command_input'); } }

export type CommandErrors = {
  /** Prefix of the route's error codes: `<code>_invalid`, `<code>_unavailable`. */
  code: string;
  unavailable: string;
  /** Maps the domain's own rejection to a reply, or null when the error is not one. */
  rejected: (error: unknown) => { status: number; error: string; message: string } | null;
};

/** Same-origin JSON body of at most 4 KiB, without query or compression. */
async function readCommand(request: Request): Promise<unknown> {
  if (request.headers.get('origin') !== await getOrigin() || request.headers.get('sec-fetch-site') === 'cross-site') throw new CommandInputError(403);
  if (new URL(request.url).search || !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(request.headers.get('content-type') || '')
    || ![null, 'identity'].includes(request.headers.get('content-encoding'))) throw new CommandInputError(400);
  const reader = request.body?.getReader();
  if (!reader) throw new CommandInputError(400);
  const chunks: Uint8Array[] = []; let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      bytes += value.byteLength;
      if (bytes > 4096) { void reader.cancel().catch(() => {}); throw new CommandInputError(400); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))); }
  catch { throw new CommandInputError(400); }
}

/** One error mapping for every request of these routes; unknown failures never leak details. */
export function commandFailure(error: unknown, errors: CommandErrors) {
  if (error instanceof CommandInputError) return error.status === 403 ? failure('forbidden', 'Du har ikke adgang til denne handling.', 403)
    : failure(`${errors.code}_invalid`, 'Ugyldig ordrehandling.', 400);
  if (error instanceof AuthorityError) {
    if (error.status === 401) return failure('unauthorized', 'Log ind igen for at fortsætte.', 401);
    if (error.status === 503) return failure(`${errors.code}_unavailable`, errors.unavailable, 503);
    return failure('forbidden', 'Du har ikke adgang til denne ordre.', 403);
  }
  const rejected = errors.rejected(error);
  return rejected ? failure(rejected.error, rejected.message, rejected.status) : failure(`${errors.code}_unavailable`, errors.unavailable, 503);
}

/** POST handler for a same-origin JSON command; the route's source is fixed by `run`. */
export function commandRoute(run: (input: unknown) => Promise<unknown>, errors: CommandErrors) {
  return async function POST(request: Request) {
    try { return noStore(await run(await readCommand(request))); }
    catch (error) { return commandFailure(error, errors); }
  };
}
