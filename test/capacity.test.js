import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import assert from 'node:assert/strict';
import { capacity } from '../src/capacity.js';

test('Insights counts only eligible subscribers and flags 8, 10 and 11', async () => {
  const sql = new DatabaseSync(':memory:');
  const db = {prepare: query => ({first: () => sql.prepare(query).get()})};
  assert.match((await capacity(db)).suffix, /unavailable/);
  sql.exec(`CREATE TABLE subscribers(status, confirmed_at, unsubscribed_at, unsubscribe_token_hash);
    INSERT INTO subscribers VALUES ('Pending',1,NULL,'x'), ('Confirmed',1,1,'x'),
    ('Confirmed',NULL,NULL,'x'), ('Confirmed',1,NULL,NULL)`);
  for (let i = 0; i <= 11; i++) {
    const result = await capacity(db);
    assert.ok(result.text.includes('Insights: ' + i + ' eligible'));
    const level = i < 8 ? '' : i < 10 ? 'near' : i === 10 ? 'at' : 'over';
    assert.equal(result.suffix, level ? ' — Insights ' + level + ' capacity' : '');
    sql.exec("INSERT INTO subscribers VALUES ('Confirmed',1,NULL,'x')");
  }
  sql.close();
});
