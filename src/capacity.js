// Match the separately deployed Insights Worker's eligibility and per-issue limit.
export async function capacity(db) {
  try {
    const { n } = await db.prepare(`SELECT COUNT(*) AS n FROM subscribers
      WHERE status='Confirmed' AND confirmed_at IS NOT NULL
      AND unsubscribed_at IS NULL AND unsubscribe_token_hash IS NOT NULL`).first();
    if (!Number.isSafeInteger(n) || n < 0) throw new Error('Invalid count');
    const label = n > 10 ? 'over capacity' : n === 10 ? 'at capacity' : n >= 8 ? 'near capacity' : '';
    const advice = n > 10
      ? 'Allow multiple runs or test higher throughput before promising same-day delivery.'
      : n >= 8 ? 'Plan and test a higher send rate before subscriber 11.' : '';
    return {
      suffix: label ? ' — Insights ' + label : '',
      text: `UES Insights: ${n} eligible subscribers (including eligible tests). Limit 10 per issue per daily run. ${advice}`.trim()
    };
  } catch {
    // A database error here must not suppress lead reconciliation.
    return { suffix: ' — Insights count unavailable', text: 'Check the D1 subscriber count before release.' };
  }
}
