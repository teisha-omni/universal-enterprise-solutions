CREATE TABLE IF NOT EXISTS capture_signals (
  minute INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK(reason IN ('origin','verification','configuration','hostname','expired')),
  PRIMARY KEY(minute, reason)
) WITHOUT ROWID;
