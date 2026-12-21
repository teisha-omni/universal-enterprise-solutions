import { readFileSync } from 'node:fs';
import { DatabaseSync, constants } from 'node:sqlite';
import assert from 'node:assert/strict';

import inventory from './inventory.json' with { type: 'json' };

// Only accept reviewed schema exports. Never open a persistent database.
export function validate(sql, required) {
  const db = new DatabaseSync(':memory:');
  try {
    db.setAuthorizer((action, object) => {
      if ([constants.SQLITE_ATTACH, constants.SQLITE_DETACH].includes(action))
        return constants.SQLITE_DENY;
      if (action === constants.SQLITE_PRAGMA && object !== 'defer_foreign_keys')
        return constants.SQLITE_DENY;
      if ([constants.SQLITE_INSERT, constants.SQLITE_UPDATE, constants.SQLITE_DELETE].includes(action)
          && object !== 'sqlite_master')
        return constants.SQLITE_DENY;
      return constants.SQLITE_OK;
    });
    db.exec(sql);
    db.setAuthorizer(null);
    const present = new Set(db.prepare("SELECT name FROM sqlite_schema WHERE type='table'")
      .all().map(row => row.name));
    for (const table of required ?? Object.keys(inventory)) {
      assert.ok(present.has(table), 'Missing table ' + table);
      for (const fk of db.prepare('SELECT * FROM pragma_foreign_key_list(?)').all(table))
        assert.ok(present.has(fk.table), 'Missing referenced table ' + fk.table);
    }
    if (!required) {
      const indexes = new Map(db.prepare(
        "SELECT name, tbl_name FROM sqlite_schema WHERE type='index' AND sql IS NOT NULL"
      ).all().map(row => [row.name, row.tbl_name]));
      for (const [table, names] of Object.entries(inventory)) {
        for (const name of names)
          assert.equal(indexes.get(name), table, 'Missing or misplaced index ' + name);
      }
    }
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');

    db.exec(readFileSync(new URL("./lead-recovery.sql", import.meta.url), "utf8"));
    // Compile every static D1 query in the Worker against the candidate schema.
    for (const file of ['capture', 'newsletter']) {
      const source = readFileSync(new URL('../src/' + file + '.js', import.meta.url), 'utf8');
      const queries = [...source.matchAll(/env\.DB\.prepare\(\x60([^\x60]+)\x60\)/g)];
      assert.ok(queries.length > 0, 'No queries found in ' + file);
      assert.equal(queries.length, source.match(/env\.DB\.prepare\(/g).length);
      for (const [, query] of queries) db.prepare(query);
    }
  } finally {
    db.close();
  }
}

if (import.meta.main) {
  try {
    validate(readFileSync(process.argv[2] ?? new URL('../schema.sql', import.meta.url), 'utf8'));
    console.log('In-memory schema and Worker SQL checks passed.');
  } catch (error) {
    console.error('Schema validation failed:', error.message);
    process.exitCode = 1;
  }
}
