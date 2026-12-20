# D1 bootstrap and verification

The repository bootstrap is for a fresh local database only. It contains
no business records. It is neither a backup nor an upgrade migration.

The supplied D1 catalog and 183 numbered fragments provided the definitions
for 18 application tables and 124 explicit indexes. The old v1.3 file lacked
business_activities, business_tasks and contracts and truncated nine other
tables. All 15 surviving definitions or prefixes matched after whitespace
normalization. SQLite creates four additional indexes for UNIQUE constraints.
The database engine owns sqlite_sequence and Cloudflare owns _cf_KV.

The console paste collapsed whitespace. Fragment joins were reviewed, including
the split 'Strategic Partner' label in opportunity_requirements. Formatting,
statement terminators and IF NOT EXISTS guards were added. For exact comparison
before a migration, compare against a fresh schema-only D1 export, particularly
quoted values, constraints and partial indexes. Keep exports outside Git.

From the repository root with Node 24.22 or later and dependencies installed,
run the following against a new temporary directory.

```sh
npm run check:schema
npm test
state=$(mktemp -d)
./node_modules/.bin/wrangler d1 execute DB --local --persist-to "$state" --file schema.sql
./node_modules/.bin/wrangler d1 execute DB --local --persist-to "$state" --command "PRAGMA foreign_key_check; PRAGMA quick_check;"
```

Expect no foreign key violations and a quick check result of ok. The offline
validator checks the table names and explicit index ownership recorded in
inventory.json, runs SQLite integrity checks and compiles the Worker queries.
Use node database/validate.mjs /path/to/reviewed-schema.sql for reviewed
DDL only. Reapplying the bootstrap skips existing objects and cannot correct
schema drift. Plan and test upgrades separately with a recovery rehearsal.
