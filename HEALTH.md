# Cloudflare health monitoring

After review and approval, store CF_ZONE_ID for universalenterprisesolutions.com
and CF_ANALYTICS_TOKEN with Zone Analytics Read restricted to this zone in
GitHub Actions secrets. Run UES Cloudflare health manually on main first.
Compare UTC totals to dashboard filters and check Actions failure notifications
for the responsible account. Set repository variable UES_HEALTH_ENABLED=true
only after validation. Remove the variable to stop scheduled checks.

GitHub requests a run every 15 minutes. Each run checks seven overlapping
30-minute windows spaced 15 minutes apart over two hours ending five minutes
ago. The Actions summary lists each interval. Never add overlapping counts.
A missing interval fails the check even if other intervals pass.
Delays beyond two hours can leave gaps. No alerts can fire while GitHub
is not running the workflow. Verify event type schedule and a successful
monitor job on main. Manual runs do not verify the scheduler.
The separate Cloudflare notification retry trigger is independent. Any capture POST
outside 2xx or at least five zone 5xx fails the run. Inspect counts before
acting as validation failures can be expected. Query failures also fail the run.
No separate notification service. Windows overlap and can repeat alerts.
Sampling, ingestion delays, missed schedules and zero traffic can hide outages.
This excludes workers.dev and cannot prove persistence or email delivery.
No request bodies, identifiers or raw paths are included in the results.

Run offline tests with python3 -B -m unittest discover -s scripts.

## Cloudflare production trigger

Before merging, in Workers & Pages → universal-enterprise-solutions →
Settings → Variables and Secrets, set these production runtime secrets.

- CF_ZONE_ID is the 32-character zone ID for universalenterprisesolutions.com.
- CF_ANALYTICS_TOKEN is a dedicated Zone Analytics Read token restricted to
  that zone. Keep the GitHub token in place for independent backup checks.

Use the existing RESEND_API_KEY. Never put tokens in chat, source or logs.
Missing configuration fails the scheduled invocation before it can send mail.
No changes to D1, DNS or inbound mail routing are needed.

After deployment allow up to 15 minutes for propagation. Confirm both
production triggers in Settings. The existing */5 trigger retries lead
notifications. The 3,18,33,48 trigger checks analytics at those minutes
of every UTC hour. The handlers run in separate invocations.
Verify two consecutive scheduled events with eight ues-health window
results each in Workers Observability. Check for missing windows and
unsuccessfulPosts. Confirm the five-minute retry events continue separately.

The Worker checks eight consecutive 15-minute intervals ending five minutes
before the scheduled minute. Adjacent pairs preserve the 30-minute server
threshold. Five zone 5xx in a pair or any capture 5xx triggers critical mail.
Unsupported media (415) stays in the diagnostic log. Other unsuccessful
capture responses trigger warnings. A 403 alone cannot identify a bot.
Check ues-capture origin_rejected and verification_failed logs at the reported
time. Requests blocked before the Worker may have no matching log.

Resend deduplicates by status or category and newest affected UTC interval
during its idempotency period. Separate statuses may produce separate emails.
Same-status events in one interval share an alert. Older intervals remain in
ues-health logs. A spike uses the newest contributing interval. Missing
analytics generates a separate hourly warning. GitHub remains an independent
fallback with its original thresholds, including 415.

The invocation fails on review conditions even when Resend accepts the
alert. Check Resend delivery separately. No scheduler can report its own
complete absence from inside a missed invocation. Keep GitHub enabled.
To roll back, revert this change and redeploy with the original */5 trigger.

## Worker capture warnings

The production health cron and rejection handler create the table if absent
using the same additive statement as database/capture-signals.sql. Verify capture_signals exists. This additive table stores one row
per UTC minute and rejection category, with no visitor data. The health cron
prunes rows older than 24 hours. A missing table leaves generic alerts active.
The 403 summary reports observations in the same 15 minutes. Edge blocks
can occur before Worker execution. Check Security Events and Worker logs
(origin_rejected or verification_failed) for individual incidents. Neither
category establishes bot traffic. If verification failures recur, test a
consented submission and confirm lead persistence before changing defenses.
