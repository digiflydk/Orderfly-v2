import 'server-only';
import type { Firestore, Transaction } from 'firebase-admin/firestore';

// Unique single-use Mealo discount codes for the win-back mails (docs/marketing-winback.md).
// Codes are created in Mealo and imported here by a superadmin; the public repository never holds them.
export const CODES = 'marketingWinbackCodes';
const TIERS: Record<string, number> = { tiramisu: 1, '15pct': 2, '25pct': 3 };
const CODE = /^[A-Z0-9]{4,32}$/;

/** Parses Mealo's export (`code,tier,...`). Throws on any invalid line so a bad file imports nothing. */
export function parseCodes(csv: string) {
  const lines = csv.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (lines[0]?.toLowerCase().startsWith('code,')) lines.shift();
  const rows = lines.map(line => {
    const [code, tier] = line.split(',').map(cell => cell.trim());
    const stage = TIERS[tier];
    if (!CODE.test(code) || !stage) throw new Error('invalid_code_file');
    return { code, stage };
  });
  if (!rows.length || new Set(rows.map(r => r.code)).size !== rows.length) throw new Error('invalid_code_file');
  return rows;
}

const ref = (db: Firestore, brandId: string, code: string) => db.collection(CODES).doc(`${brandId}_${code}`);

/** Adds codes that are not stored yet; a code already stored keeps its state. */
export async function importCodes(db: Firestore, brandId: string, rows: { code: string; stage: number }[], now = Date.now()) {
  let added = 0;
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200);
    added += await db.runTransaction(async tx => {
      const existing = await tx.getAll(...chunk.map(r => ref(db, brandId, r.code)));
      const fresh = chunk.filter((_, index) => !existing[index].exists);
      for (const r of fresh) tx.create(ref(db, brandId, r.code), { brandId, code: r.code, stage: r.stage, state: 'free', createdAt: now });
      return fresh.length;
    });
  }
  return added;
}

/** Free codes per stage, so the superadmin sees when Mealo needs more. */
export async function codeStock(db: Firestore, brandId: string) {
  const free = db.collection(CODES).where('brandId', '==', brandId).where('state', '==', 'free');
  const counts = await Promise.all([1, 2, 3].map(stage => free.where('stage', '==', stage).count().get()));
  return Object.fromEntries(counts.map((c, i) => [i + 1, c.data().count]));
}

/** Takes one free code for the job inside the caller's transaction (reads only; call `assign` after all reads). */
export async function freeCode(tx: Transaction, db: Firestore, brandId: string, stage: number) {
  const snap = await tx.get(db.collection(CODES).where('brandId', '==', brandId).where('stage', '==', stage).where('state', '==', 'free').limit(1));
  const doc = snap.docs[0];
  return doc ? { ref: doc.ref, code: doc.data().code as string } : null;
}
