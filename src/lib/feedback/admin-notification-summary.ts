import { formatInTimeZone } from 'date-fns-tz';

// Plain-text summary of a feedback response for the internal admin notification mail (#1016).
// The notification platform HTML-escapes every variable it renders, so this stays plain text
// with newlines only; it must never contain HTML or invitation/login tokens.

const timezone = 'Europe/Copenhagen';
const MAX_LENGTH = 6000;

type SummaryResponse = { type?: unknown; answer?: unknown; questionLabel?: unknown };

export type FeedbackAdminSummaryInput = {
  locale?: string;
  respondentName?: string | null;
  respondentEmail?: string | null;
  sourceType: 'commerce_order' | 'booking' | 'dully_order';
  sourceId?: string | null;
  receivedAt?: unknown;
  rating?: unknown;
  npsScore?: unknown;
  comment?: unknown;
  responses?: unknown;
};

const LABELS = {
  da: { from: 'Fra', source: 'Kilde', received: 'Modtaget', overall: 'Samlet vurdering', nps: 'Anbefaling (NPS)', comment: 'Kommentar', stars: 'stjerner', truncated: '… (svaret er forkortet – se det fulde svar i administrationen)',
    sources: { commerce_order: 'Online-køb', booking: 'Restaurant booking', dully_order: 'Dully' } },
  en: { from: 'From', source: 'Source', received: 'Received', overall: 'Overall rating', nps: 'Recommendation (NPS)', comment: 'Comment', stars: 'stars', truncated: '… (response truncated – see the full answer in the administration)',
    sources: { commerce_order: 'Online order', booking: 'Restaurant booking', dully_order: 'Dully' } },
} as const;

function normalizeDate(value: unknown): Date | null {
  if (value && typeof (value as { toMillis?: () => number }).toMillis === 'function') {
    const ms = (value as { toMillis: () => number }).toMillis();
    return Number.isFinite(ms) ? new Date(ms) : null;
  }
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value : null;
  if (typeof value === 'number' && Number.isFinite(value)) return new Date(value);
  if (typeof value === 'string') { const d = new Date(value); return Number.isFinite(d.getTime()) ? d : null; }
  return null;
}

function formatAnswer(response: SummaryResponse, labels: { stars: string }): string {
  const answer = response.answer;
  if (response.type === 'stars') { const n = Number(answer); return Number.isFinite(n) ? `${n} / 5 ${labels.stars}` : ''; }
  if (response.type === 'nps') { const n = Number(answer); return Number.isFinite(n) ? `${n} / 10` : ''; }
  if (Array.isArray(answer)) return answer.filter(v => typeof v === 'string' && v.trim()).join(', ');
  if (typeof answer === 'string') return answer.trim();
  if (typeof answer === 'number') return String(answer);
  return answer === null || answer === undefined ? '' : String(answer);
}

/** Build the plain-text feedback summary shown inline in the admin notification mail. */
export function buildFeedbackAdminSummary(input: FeedbackAdminSummaryInput): string {
  const labels = input.locale === 'en' ? LABELS.en : LABELS.da;
  const lines: string[] = [];

  const name = typeof input.respondentName === 'string' ? input.respondentName.trim() : '';
  const email = typeof input.respondentEmail === 'string' ? input.respondentEmail.trim() : '';
  if (name || email) lines.push(`${labels.from}: ${[name, email].filter(Boolean).join(' · ')}`);

  const sourceLabel = labels.sources[input.sourceType] || input.sourceType;
  const sourceId = typeof input.sourceId === 'string' ? input.sourceId.trim() : '';
  lines.push(`${labels.source}: ${sourceLabel}${sourceId ? ` · ${sourceId}` : ''}`);

  const received = normalizeDate(input.receivedAt);
  if (received) lines.push(`${labels.received}: ${formatInTimeZone(received, timezone, 'dd.MM.yyyy HH:mm')}`);

  // Per-question answers (already carry their label and type on the stored feedback).
  const responses = input.responses && typeof input.responses === 'object' && !Array.isArray(input.responses)
    ? input.responses as Record<string, SummaryResponse> : {};
  const entries = Object.values(responses).filter(r => r && typeof r === 'object');
  const commentText = typeof input.comment === 'string' ? input.comment.trim() : '';
  let commentShown = false;

  if (entries.length) {
    lines.push('');
    for (const response of entries) {
      const label = typeof response.questionLabel === 'string' && response.questionLabel.trim() ? response.questionLabel.trim() : labels.comment;
      const value = formatAnswer(response, labels);
      if (response.type === 'text' && value && value === commentText) commentShown = true;
      lines.push(`${label}: ${value}`);
    }
  } else {
    // Imported/legacy feedback without structured responses: fall back to the core metrics.
    const rating = Number(input.rating);
    if (Number.isFinite(rating) && rating > 0) lines.push(`${labels.overall}: ${rating} / 5 ${labels.stars}`);
    const nps = Number(input.npsScore);
    if (input.npsScore !== undefined && input.npsScore !== null && Number.isFinite(nps)) lines.push(`${labels.nps}: ${nps} / 10`);
  }

  if (commentText && !commentShown) { lines.push('', `${labels.comment}:`, commentText); }

  const summary = lines.join('\n').trim();
  return summary.length > MAX_LENGTH ? `${summary.slice(0, MAX_LENGTH).trimEnd()}\n${labels.truncated}` : summary;
}
