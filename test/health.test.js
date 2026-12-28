import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from '../src/index.js';
import { HEALTH_CRON } from '../src/health.js';

const config = JSON.parse(readFileSync('wrangler.jsonc'));
const event = { cron: HEALTH_CRON, scheduledTime: Date.UTC(2026, 11, 21, 0, 3) };
const env = { ENVIRONMENT: 'production', CF_ZONE_ID: 'a'.repeat(32),
  CF_ANALYTICS_TOKEN: 'analytics-secret', RESEND_API_KEY: 'mail-secret' };

function mock(t, reply, accepted = true) {
  const calls = [], mail = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === 'https://api.resend.com/emails') {
      mail.push(options);
      return Response.json(accepted ? { id: 'test' } : {}, { status: accepted ? 200 : 500 });
    }
    assert.equal(url, 'https://api.cloudflare.com/client/v4/graphql');
    calls.push(JSON.parse(options.body));
    const result = reply(calls.length, options);
    return result instanceof Response ? result : Response.json(result);
  });
  return { calls, mail };
}

const row = (edgeResponseStatus, count) => ({ count, dimensions: { edgeResponseStatus } });
const report = (errors = 2, status = 200) => ({ data: { viewer: { zones: [
  { errors: [row(503, errors)], capture: [row(status, 1)], total: [{ count: 20 }] }
] } } });

test('production-only cron is independent of retries and fails visibly without secrets', async t => {
  assert.deepEqual(config.env.production.triggers.crons, ['*/5 * * * *', HEALTH_CRON]);
  const { calls } = mock(t, () => report());
  for (const ENVIRONMENT of ['local','preview','staging']) {
    await worker.scheduled(event, { ...env, ENVIRONMENT });
  }
  await assert.rejects(worker.scheduled(event, config.env.production.vars), /CF_ZONE_ID/);
  await assert.rejects(worker.scheduled({ ...event, cron: "unknown" }, env), /Unexpected production cron/);
  assert.equal(calls.length, 0);
});

test('eight fixed windows use the backup query and preserve thresholds', async t => {
  const { calls, mail } = mock(t, () => report());
  await worker.scheduled(event, env);
  assert.equal(calls.length, 8);
  assert.equal(calls[0].query, readFileSync('scripts/health.py','utf8').split('"""')[3]);
  assert.equal(calls[0].variables.end, '2026-12-20T23:58:00.000Z');
  assert.equal(calls[7].variables.start, '2026-12-20T21:58:00.000Z');
  assert.equal(mail.length, 0);
});

test('same 403 across the UTC hour uses one provider key despite cron jitter', async t => {
  const { mail } = mock(t, i => [1,13].includes(i) ? report(0, 403) : report());
  for (const minutes of [0, 60]) {
    await assert.rejects(worker.scheduled({ ...event, scheduledTime: event.scheduledTime + minutes * 60010 }, env), /capture-403/);
  }
  assert.match(mail[0].body, /Warning/);
  assert.match(mail[0].body, /23:43:00/);
  assert.equal(mail.length, 2);
  assert.equal(mail[0].headers['Idempotency-Key'], mail[1].headers['Idempotency-Key']);
  assert.equal(mail[0].body, mail[1].body);
  assert.doesNotMatch(mail[0].body, /analytics-secret|mail-secret/);
  assert.deepEqual(JSON.parse(mail[0].body).to, ['teisha@agdynamix.com']);
});

test('partial analytics and failed email surface as errors without stopping later windows', async t => {
  const { calls, mail } = mock(t, i => i === 1 ? { errors: [{}] } : report(), false);
  await assert.rejects(worker.scheduled(event, env), /delivery unconfirmed/);
  assert.equal(calls.length, 8);
  assert.match(mail[0].body, /unavailable/);
});

test('unavailable windows log safe categories without provider details', async t => {
  const log = t.mock.method(console, 'log', () => {});
  mock(t, i => i === 1 ? { errors: [{ message: 'permission denied analytics-secret' }] }
    : i === 2 ? { data: { viewer: { zones: [] } } } : report());
  await assert.rejects(worker.scheduled(event, env), /unavailable/);
  const [line] = log.mock.calls[0].arguments;
  assert.doesNotMatch(line, /analytics-secret|permission denied/);
  const { windows } = JSON.parse(line);
  assert.equal(windows[0].reason, 'access');
  assert.equal(windows[1].reason, 'zone_result');
  assert.equal(windows[2].serverErrors, 2);
});

test('production deployments keep Worker logs available in the dashboard', () => {
  const settings = config.env.production.observability;
  assert.equal(settings.enabled, true);
  assert.equal(settings.logs.enabled, true);
  assert.equal(settings.logs.persist, true);
  assert.equal(settings.logs.invocation_logs, true);
  assert.equal(settings.logs.head_sampling_rate, 1);
  assert.equal(settings.traces.enabled, false);
});

test('analytics requests never follow redirects and surface 302 as unavailable', async t => {
  const log = t.mock.method(console, 'log', () => {});
  const modes = [];
  mock(t, (i, options) => {
    modes.push(options.redirect);
    return i === 1 ? Response.redirect('https://example.invalid/', 302) : report();
  });
  await assert.rejects(worker.scheduled(event, env), /unavailable/);
  assert.deepEqual(modes, Array(8).fill('manual'));
  const { windows } = JSON.parse(log.mock.calls[0].arguments[0]);
  assert.equal(windows[0].reason, 'http_302');
  assert.equal(windows[1].serverErrors, 2);
});

test('one failed save is critical even below the site spike threshold', async t => {
  const { mail } = mock(t, i => i === 1 ? report(1, 503) : report());
  await assert.rejects(worker.scheduled(event, env), /capture-503/);
  assert.match(mail[0].body, /Critical.*503/);
});

test('two adjacent intervals still trigger at five server errors', async t => {
  const { mail } = mock(t, i => report(i === 8 ? 3 : 2));
  await assert.rejects(worker.scheduled(event, env), /server/);
  assert.match(mail[0].body, /Critical/);
});

test('unsupported content is logged without mailing', async t => {
  const log = t.mock.method(console, 'log', () => {});
  const { mail } = mock(t, () => report(0, 415));
  await worker.scheduled(event, env);
  assert.equal(mail.length, 0);
  assert.match(log.mock.calls[0].arguments[0], /unsupported_media_type/);
});

test('critical delivery precedes an overlapping warning and uses a separate key', async t => {
  const { mail } = mock(t, i => report(0, i === 1 ? 403 : 503));
  await assert.rejects(worker.scheduled(event, env), /capture-503/);
  assert.equal(mail.length, 2);
  assert.match(mail[0].body, /Critical.*503/);
  assert.match(mail[1].body, /Warning.*403/);
  assert.notEqual(mail[0].headers['Idempotency-Key'], mail[1].headers['Idempotency-Key']);
});

test('403 signals stay anonymous, bounded and isolated by interval', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { recordSignal, rejectionDetail } = await import('../src/signals.js');
  const db = new DatabaseSync(':memory:');
  const ddl = readFileSync('database/capture-signals.sql', 'utf8').trim();
  const DB = { prepare(sql) {
    if (sql.startsWith("CREATE")) assert.equal(sql, ddl);
    const stmt = db.prepare(sql);
    return { run: () => stmt.run(), bind: (...args) => ({
      run: () => stmt.run(...args), all: () => ({ results: stmt.all(...args) })
    }) };
  } };
  const start = new Date(0).toISOString();
  await recordSignal(DB, 'origin', 0);
  await recordSignal(DB, 'origin', 1);
  await recordSignal(DB, 'verification', 900000);
  assert.equal(db.prepare('SELECT count(*) AS n FROM capture_signals').get().n, 2);
  assert.match(await rejectionDetail(DB, start), /Origin check/);
  assert.doesNotMatch(await rejectionDetail(DB, start), /Turnstile/);
  await recordSignal(DB, 'verification', 899999);
  assert.match(await rejectionDetail(DB, start), /Origin check.*Turnstile/);
  db.close();
  assert.match(await rejectionDetail(DB, start), /Cause unknown/);
});

test('verification reasons separate configuration from stale submissions', async () => {
  const { verificationReason } = await import('../src/signals.js');
  const reason = code => verificationReason({success:false, 'error-codes':[code]});
  assert.equal(reason('invalid-input-secret'), 'configuration');
  assert.equal(reason('missing-input-secret'), 'configuration');
  assert.equal(reason('timeout-or-duplicate'), 'expired');
  assert.equal(reason('invalid-input-response'), 'verification');
  assert.equal(verificationReason({success:true}), 'hostname');
});
