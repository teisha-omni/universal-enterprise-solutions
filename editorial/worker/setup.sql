CREATE TABLE IF NOT EXISTS insights_issues (
 issue_date TEXT PRIMARY KEY, copy TEXT NOT NULL, preview TEXT, batch INTEGER NOT NULL, release_after INTEGER NOT NULL, approved TEXT, report TEXT
);
CREATE TABLE IF NOT EXISTS insights_delivery (
 issue_date TEXT NOT NULL, subscriber INTEGER NOT NULL, generation TEXT NOT NULL,
 token TEXT UNIQUE NOT NULL, provider TEXT, state TEXT NOT NULL DEFAULT 'reserved',
 PRIMARY KEY(issue_date,subscriber)
);
CREATE TABLE IF NOT EXISTS insights_reserves (
 issue_date TEXT PRIMARY KEY, batch INTEGER NOT NULL, copy TEXT NOT NULL, preview TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS insights_single_use ON insights_issues(approved);
