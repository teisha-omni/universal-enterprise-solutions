CREATE TABLE IF NOT EXISTS insights_issues (
 month TEXT PRIMARY KEY, copy TEXT NOT NULL, preview TEXT, approved TEXT, report TEXT
);
CREATE TABLE IF NOT EXISTS insights_delivery (
 month TEXT NOT NULL, subscriber INTEGER NOT NULL, generation TEXT NOT NULL,
 token TEXT UNIQUE NOT NULL, provider TEXT, state TEXT NOT NULL DEFAULT 'reserved',
 PRIMARY KEY(month,subscriber)
);
