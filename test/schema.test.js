import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validate } from '../database/validate.mjs';

const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
const runtime = ['leads', 'subscribers'];
const sql = runtime.map(name =>
  schema.match(new RegExp('CREATE TABLE IF NOT EXISTS ' + name + '\\s*\\([^;]+;','i'))?.[0]
).join('\n');

test('all Worker queries compile against the two runtime definitions', () => {
  validate(sql, runtime);
});

test('runtime subset cannot pass the full recovery gate', () => {
  assert.throws(() => validate(sql), /Missing table business_activities/);
});

test('reject schema candidates containing data writes or attached databases', () => {
  for (const statement of ["ATTACH ':memory:' AS external", 'DELETE FROM leads']) {
    assert.throws(() => validate(sql + statement, runtime), /not authorized/);
  }
});

test('full validation requires explicit indexes on the inventoried tables', () => {
  const inventory = JSON.parse(readFileSync(new URL('../database/inventory.json', import.meta.url)));
  const extra = Object.keys(inventory).filter(name => !runtime.includes(name));
  const fixture = sql + extra.map(name => 'CREATE TABLE ' + name + '(id INTEGER);').join('\n');
  assert.throws(() => validate(fixture), /Missing or misplaced index/);
});

test('bootstrap preserves records on repeat and recreates all automatic indexes', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(schema);
    db.exec("INSERT INTO subscribers(email) VALUES ('local@example.invalid')");
    db.exec(schema);
    assert.equal(db.prepare('SELECT count(*) AS n FROM subscribers').get().n, 1);
    assert.throws(() => db.exec("INSERT INTO subscribers(email) VALUES ('local@example.invalid')"),
      /UNIQUE constraint failed/);
    const indexes = db.prepare("SELECT name FROM sqlite_schema WHERE type='index' AND sql IS NULL ORDER BY name").all();
    assert.deepEqual(indexes.map(row => row.name), [
      'sqlite_autoindex_contracts_1', 'sqlite_autoindex_organization_roles_1',
      'sqlite_autoindex_proposals_1', 'sqlite_autoindex_subscribers_1'
    ]);
  } finally {
    db.close();
  }
});
