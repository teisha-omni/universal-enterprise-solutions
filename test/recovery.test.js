import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker from '../src/index.js';

function setup(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(readFileSync('schema.sql','utf8'));
  db.exec("INSERT INTO leads(name,email) VALUES ('Existing','old@example.invalid')");
  db.exec(readFileSync('database/lead-recovery.sql','utf8'));
  const DB = {
    prepare(sql) {
      const stmt = db.prepare(sql);
      let args = [];
      return {
        bind(...values) { args = values; return this; },
        first: () => stmt.get(...args),
        all: () => ({results: stmt.all(...args)}),
        run: () => stmt.run(...args)
      };
    },
    batch(queries) {
      db.exec('BEGIN');
      try {
        const result = queries.map(q => q.all());
        db.exec('COMMIT');
        return result;
      } catch (e) { db.exec('ROLLBACK'); throw e; }
    }
  };
  const hostname = 'universalenterprisesolutions.com';
  const origin = 'https://' + hostname;
  const env = {DB, CAPTURE_ENABLED:'true', ENVIRONMENT:'production',
    TURNSTILE_SECRET_KEY:'mock', RESEND_API_KEY:'mock', LEAD_TEST_EMAIL:'qa@example.invalid'};
  const requests = [];
  const reject = new Set();
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    if (url.includes('/siteverify')) return Response.json({success:true,hostname});
    const key = opts.headers['Idempotency-Key'];
    requests.push({key,...JSON.parse(opts.body)});
    return reject.has(key) ? new Response(null,{status:503}) : Response.json({id:'provider-'+key});
  });
  const submissionId = crypto.randomUUID();
  const submit = (email='lead@example.invalid') => worker.fetch(new Request(origin+'/api/capture',{
    method:'POST',headers:{origin,'Content-Type':'application/json'},
    body:JSON.stringify({kind:'lead',name:'Sample',overview:'Example',email,
      turnstileToken:'mock',consent:'yes',submissionId,is_test:1})
  }),env);
  const tick = (hour=12) => worker.scheduled({cron:'*/5 * * * *',scheduledTime:Date.UTC(2026,11,20,hour)},env);
  return {db,submit,requests,reject,tick};
}

test('retry only rejected mail, preserve old leads and suppress duplicate posts', async t => {
  const {db,submit,requests,reject,tick} = setup(t);
  reject.add('UES-L-2-alert');
  assert.equal((await submit()).status,200);
  assert.equal((await submit()).status,200);
  assert.equal(db.prepare('SELECT count(*) n FROM leads').get().n,2);
  assert.equal(db.prepare('SELECT is_test FROM leads WHERE id=2').get().is_test,0);
  await tick();
  assert.equal(requests.length,2);
  reject.clear();
  db.exec('UPDATE lead_notifications SET due=0');
  await Promise.all([tick(),tick()]);
  assert.deepEqual(requests.map(r=>r.key),['UES-L-2-alert','UES-L-2-ack','UES-L-2-alert']);
  assert.equal(db.prepare("SELECT count(*) n FROM lead_notifications WHERE state='accepted' AND provider_id IS NOT NULL").get().n,2);
  assert.equal(db.prepare("SELECT count(*) n FROM lead_notifications WHERE lead_id=1").get().n,0);
});

test('queue error rolls back the entire submission', async t => {
  const {db,submit,requests} = setup(t);
  db.exec("CREATE TRIGGER fail BEFORE INSERT ON lead_notifications BEGIN SELECT RAISE(ABORT,'test'); END");
  assert.equal((await submit()).status,503);
  assert.equal(db.prepare('SELECT count(*) n FROM leads').get().n,1);
  assert.equal(requests.length,0);
});

test('dedicated test address excluded from report, expired jobs need attention', async t => {
  const {db,submit,requests,reject,tick} = setup(t);
  reject.add('UES-L-2-ack');
  assert.equal((await submit('qa@example.invalid')).status,200);
  assert.equal(db.prepare('SELECT is_test FROM leads WHERE id=2').get().is_test,1);
  db.exec('UPDATE lead_notifications SET created=0');
  await assert.rejects(tick(16),/Unresolved/);
  assert.equal(requests.length,3);
  assert.match(requests.at(-1).text,/0 tracked/);
  assert.equal(db.prepare("SELECT state FROM lead_notifications WHERE kind='ack'").get().state,'failed');
});

test('repeated provider failures stop after six attempts and keep the lead', async t => {
  const {db,submit,requests,reject,tick} = setup(t);
  reject.add('UES-L-2-alert');
  await submit();
  for (let i=0; i<4; i++) {
    db.exec('UPDATE lead_notifications SET due=0');
    await tick();
  }
  db.exec('UPDATE lead_notifications SET due=0');
  await assert.rejects(tick(),/Unresolved/);
  await assert.rejects(tick(),/Unresolved/);
  assert.equal(requests.filter(r=>r.key==='UES-L-2-alert').length,6);
  assert.equal(db.prepare('SELECT count(*) n FROM leads').get().n,2);
});

test('a changed recipient cannot receive an earlier acknowledgment', async t => {
  const {db,submit,requests,reject,tick} = setup(t);
  reject.add('UES-L-2-ack');
  await submit();
  db.exec("UPDATE leads SET email='changed@example.invalid' WHERE id=2");
  db.exec('UPDATE lead_notifications SET due=0');
  await assert.rejects(tick(),/Unresolved/);
  assert.equal(requests.length,2);
});

test('archive permanently cancels retries and preserves accepted mail', async t => {
  const {db,submit,requests,reject,tick} = setup(t);
  reject.add('UES-L-2-ack');
  await submit();
  db.exec("UPDATE leads SET archived_at=CURRENT_TIMESTAMP WHERE id=2");
  assert.equal(db.prepare("SELECT state FROM lead_notifications WHERE kind='ack'").get().state,'cancelled');
  assert.ok(db.prepare("SELECT provider_id FROM lead_notifications WHERE kind='alert'").get().provider_id);
  db.exec("UPDATE leads SET archived_at=NULL WHERE id=2; UPDATE lead_notifications SET due=0");
  await tick(16);
  assert.equal(requests.length,3);
  assert.match(requests.at(-1).text,/0 with pending or failed/);
});
