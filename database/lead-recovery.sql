-- One-time upgrade after the baseline schema. Existing records stay untracked.
ALTER TABLE leads ADD COLUMN submission_key TEXT;
CREATE UNIQUE INDEX leads_submission_key ON leads(submission_key);
CREATE TABLE lead_notifications (
  lead_id INTEGER NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  recipient_hash TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('alert','ack')),
  state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','accepted','failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL DEFAULT (unixepoch()),
  due INTEGER NOT NULL DEFAULT (unixepoch()),
  last_attempt INTEGER,
  accepted_at INTEGER,
  provider_id TEXT,
  PRIMARY KEY(lead_id,kind)
);
CREATE INDEX lead_due ON lead_notifications(state,due);
