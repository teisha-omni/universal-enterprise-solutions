// Only the additive signals table, never the application bootstrap.
export async function ensureSignals(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS capture_signals (
  minute INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK(reason IN ('origin','verification')),
  PRIMARY KEY(minute, reason)
) WITHOUT ROWID;`).run();
}

// Presence only. Repeated rejections within a minute do not grow the table.
export async function recordSignal(db, reason, now = Date.now()) {
  try {
    await ensureSignals(db);
    await db.prepare('INSERT OR IGNORE INTO capture_signals(minute, reason) VALUES (?, ?)')
      .bind(Math.floor(now / 60000), reason).run();
  } catch {
    console.warn('ues-capture signal_unavailable');
  }
}

export async function rejectionDetail(db, start) {
  const minute = Date.parse(start) / 60000;
  const notes = [];
  try {
    const { results } = await db.prepare(
      'SELECT DISTINCT reason FROM capture_signals WHERE minute >= ? AND minute < ?')
      .bind(minute, minute + 15).all();
    if (results.some(r => r.reason === 'origin'))
      notes.push('Origin check rejected a missing or mismatched origin.');
    if (results.some(r => r.reason === 'verification'))
      notes.push('Turnstile or hostname verification failed. Test the form if this recurs.');
  } catch {
    // Analytics must still alert if D1 is unavailable.
  }
  return (notes.join(' ') || 'Cause unknown. Check Worker logs and Cloudflare Security Events.') +
    ' These signals cover the same interval and cannot identify individual visitors or confirm a lost lead.';
}
