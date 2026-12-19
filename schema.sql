
-- UNIVERSAL ENTERPRISE SOLUTIONS LLC
-- Business Development Database
-- Schema Version 1.2
-- CRM Application Version 1.1
-- December 18, 2026
--
-- Baseline schema for new database installations.
-- Existing production database migrated separately.

-- ==================================================
-- 01. LEAD MANAGEMENT
-- ==================================================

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
    notes TEXT,
    contact_role TEXT,
    source TEXT,
    priority TEXT DEFAULT 'Normal'
        CHECK (priority IN (
            'Low','Normal','High','Urgent'
        )),
    estimated_value REAL
        CHECK (
            estimated_value IS NULL
            OR estimated_value >= 0
        ),
    probability INTEGER DEFAULT 0
        CHECK (probability BETWEEN 0 AND 100),
    updated_at TEXT,
    archived_at TEXT,
    is_test INTEGER NOT NULL DEFAULT 0
        CHECK (is_test IN (0,1)),
    currency TEXT NOT NULL DEFAULT 'USD',
    record_version INTEGER NOT NULL DEFAULT 1
);

-- ==================================================
-- 02. NEWSLETTER SUBSCRIBERS
-- ==================================================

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

-- ==================================================
-- 03. LEAD ACTIVITY HISTORY
-- ==================================================

CREATE TABLE IF NOT EXISTS lead_activities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lead_id INTEGER NOT NULL,
    activity_type TEXT NOT NULL,
    subject TEXT NOT NULL,
    description TEXT,
    previous_value TEXT,
    new_value TEXT,
    performed_by TEXT NOT NULL,
    activity_date TEXT NOT NULL
        DEFAULT CURRENT_TIMESTAMP,
    created_at TEXT NOT NULL
        DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (lead_id)
        REFERENCES leads(id)
        ON DELETE RESTRICT
);

-- ==================================================
-- 04. LEAD TASK MANAGEMENT
-- ==================================================

CREATE TABLE IF NOT EXISTS lead_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lead_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    assigned_to TEXT,
    due_date TEXT,
    priority TEXT NOT NULL DEFAULT 'Normal'
        CHECK (priority IN (
            'Low','Normal','High','Urgent'
        )),
    status TEXT NOT NULL DEFAULT 'Pending'
        CHECK (status IN (
            'Pending',
            'In Progress',
            'Completed',
            'Cancelled'
        )),
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL
        DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT,
    completed_at TEXT,
    completed_by TEXT,
    FOREIGN KEY (lead_id)
        REFERENCES leads(id)
        ON DELETE RESTRICT
);

-- ==================================================
-- 05. LEAD INDEXES
-- ==================================================

CREATE INDEX IF NOT EXISTS idx_leads_status
ON leads(status);

CREATE INDEX IF NOT EXISTS idx_leads_email
ON leads(email);

CREATE INDEX IF NOT EXISTS idx_leads_created
ON leads(created_at);

CREATE INDEX IF NOT EXISTS idx_leads_followup
ON leads(next_followup);

CREATE INDEX IF NOT EXISTS idx_leads_owner
ON leads(owner);

CREATE INDEX IF NOT EXISTS idx_leads_priority
ON leads(priority);

CREATE INDEX IF NOT EXISTS idx_leads_archived
ON leads(archived_at);

CREATE INDEX IF NOT EXISTS idx_leads_test
ON leads(is_test);

-- ==================================================
-- 06. SUBSCRIBER INDEXES
-- ==================================================

CREATE INDEX IF NOT EXISTS idx_subscribers_status
ON subscribers(status);

CREATE UNIQUE INDEX IF NOT EXISTS idx_subscribers_confirmation
ON subscribers(confirmation_token_hash);

CREATE UNIQUE INDEX IF NOT EXISTS idx_subscribers_unsubscribe
ON subscribers(unsubscribe_token_hash);

-- ==================================================
-- 07. ACTIVITY INDEXES
-- ==================================================

CREATE INDEX IF NOT EXISTS idx_lead_activities_lead
ON lead_activities(lead_id);

CREATE INDEX IF NOT EXISTS idx_lead_activities_date
ON lead_activities(activity_date);

-- ==================================================
-- 08. TASK INDEXES
-- ==================================================

CREATE INDEX IF NOT EXISTS idx_lead_tasks_lead
ON lead_tasks(lead_id);

CREATE INDEX IF NOT EXISTS idx_lead_tasks_due
ON lead_tasks(due_date);

CREATE INDEX IF NOT EXISTS idx_lead_tasks_status
ON lead_tasks(status);

CREATE INDEX IF NOT EXISTS idx_lead_tasks_assigned
ON lead_tasks(assigned_to);

-- END OF SCHEMA VERSION 1.2
