CREATE TABLE IF NOT EXISTS insights_issues (
 issue_date TEXT PRIMARY KEY, copy TEXT NOT NULL, preview TEXT, batch INTEGER NOT NULL, release_after INTEGER NOT NULL, approved TEXT, report TEXT
);
CREATE TABLE IF NOT EXISTS insights_delivery (
 issue_date TEXT NOT NULL, subscriber INTEGER NOT NULL, generation TEXT NOT NULL,
 token TEXT UNIQUE NOT NULL, provider TEXT, state TEXT NOT NULL DEFAULT 'reserved',
 PRIMARY KEY(issue_date,subscriber)
);
