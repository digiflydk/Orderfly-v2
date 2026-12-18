// The worker heartbeat (src/app/api/internal/feedback/send/route.ts) also runs payment
// recovery and the daily Google review sync. Tests of its other workers mock these idle;
// payment-heartbeat.cjs and feedback-google-import.cjs cover them.
module.exports = {
  '@/lib/feedback/google-import': { runGoogleReviewSync: async () => ({ imported: 0, failed: 0 }) },
  '@/lib/payments/native-free-recovery': { processDueNativeFreeCheckouts: async () => ({ state: 'idle' }) },
  '@/lib/payments/worldline-stale-holds': { processWorldlineStaleCheckouts: async () => ({ state: 'idle' }) },
  '@/lib/payments/worldline-reconcile': { processWorldlineJobs: async () => ({ state: 'idle' }) },
};
