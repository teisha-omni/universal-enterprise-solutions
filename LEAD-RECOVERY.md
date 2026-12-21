# Lead notification recovery

Hold for explicit production approval. Merging to main can automatically deploy.

## Before merging

1. Confirm the current production Worker version, D1 binding, Resend and Turnstile secrets, and a D1 recovery bookmark. Check administrative integrations for positional INSERTs or SELECT * assumptions before adding a column.
2. Confirm archived_at exists and lead_cancel_on_archive is unused. Check PRAGMA table_info(leads) for is_test and absence of submission_key. Check that lead_notifications and the new indexes do not exist. After separate approval apply database/lead-recovery.sql once to the bound D1 database before deploying. For empty local databases apply schema.sql first. Never run the bootstrap on production. Verify the column, indexes, lead_cancel_on_archive trigger and queue table before proceeding. A missing migration will break new inquiries.
3. Optionally configure LEAD_TEST_EMAIL as a Worker secret containing a dedicated QA mailbox. Only an exact normalized address match marks a new lead as a test. Both notifications still run. Never use a real customer address. Historical records remain unchanged and outside this queue. The daily summary excludes test leads. Other reports must explicitly filter is_test=0.
4. Configure independent alerting on scheduled Worker errors and a missing daily summary. Confirm the production cron fires every five minutes. Verify with an approved QA submission and match both provider IDs in Resend to delivery events.

## Operation

The submission key suppresses retries of unchanged data within one form session on browsers supporting randomUUID. A reload or a deliberate new submission generates another key. The initial send and retries share provider idempotency keys. Each message has up to six attempts, with delays of 5, 10, 20, 40 and 80 minutes plus scheduling lag. Recovery stops after 23 hours. Avoid editing recipients while jobs are pending.

At 16:00 UTC the Worker attempts a summary of newly tracked inquiries over the preceding 24 hours. Failed rows trigger scheduled errors until resolved. Check D1 even if the email service is unavailable.

```sql
SELECT lead_id, kind, state, attempts, datetime(last_attempt,'unixepoch') AS last_utc, provider_id
FROM lead_notifications WHERE state IN ('pending','failed') ORDER BY created;
```

Accepted means the provider returned a message ID. Verify delivery and bounces separately in Resend. Before manually contacting anyone, check the reference UES-L-<id> for prior sends. Resolve failed entries only after verified follow-up and authorized review. Do not blindly replay expired jobs.

For rollback restore the recorded Worker version, verify scheduled triggers and leave the additive database objects intact. Review outstanding notifications manually because the prior Worker cannot process them.

Archiving cancels pending alerts and acknowledgments permanently. Restoring a lead does not restart them. In-flight mail can still be accepted. Check Resend before manual follow-up. Cancelled messages are excluded from incomplete counts.
