
-- UNIVERSAL ENTERPRISE SOLUTIONS LLC
-- Business Development Database
-- Schema Version: 1.1
-- December 2026
--
-- Baseline schema for new database installations.
-- Existing databases require versioned migrations.

-- BUSINESS DEVELOPMENT LEADS

CREATE TABLE IF NOT EXISTS leads (
    id INTEGER PRIMARY KEY,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    email TEXT NOT NULL,
    name TEXT NOT NULL,
    organization TEXT,
    phone TEXT,
    inquiry_type TEXT,
    location TEXT,
    budget TEXT,
    overview TEXT,
    attribution TEXT,
    consent_version TEXT,
    status TEXT DEFAULT 'New',
    owner TEXT,
    next_followup TEXT,
    notes TEXT
);

-- NEWSLETTER SUBSCRIBERS

CREATE TABLE IF NOT EXISTS subscribers (
    id INTEGER PRIMARY KEY,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    email TEXT NOT NULL UNIQUE,
    interest TEXT,
    attribution TEXT,
    consent_version TEXT,
    status TEXT DEFAULT 'Pending Confirmation',
    unsubscribed_at TEXT,
    confirmed_at TEXT,
    confirmation_token_hash TEXT,
    confirmation_expires_at TEXT,
    unsubscribe_token_hash TEXT,
    last_confirmation_sent_at TEXT,
    consent_source TEXT
);

-- SUBSCRIBER INDEXES

CREATE INDEX IF NOT EXISTS idx_subscribers_status
ON subscribers(status);

CREATE UNIQUE INDEX IF NOT EXISTS idx_subscribers_confirmation
ON subscribers(confirmation_token_hash);

CREATE UNIQUE INDEX IF NOT EXISTS idx_subscribers_unsubscribe
ON subscribers(unsubscribe_token_hash);

-- END OF SCHEMA
