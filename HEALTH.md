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
Verify two consecutive scheduled events with seven ues-health window
results each in Workers Observability. Check for missing windows and
unsuccessfulPosts. Confirm the five-minute retry events continue separately.

The same thresholds as GitHub apply. Analytics failures also trigger review.
Resend targets the existing admin inbox with one idempotency key per UTC
hour and issue combination. Repeated windows can alert in later hours.
The invocation fails on review conditions even when Resend accepts the
alert. Check Resend delivery separately. No scheduler can report its own
complete absence from inside a missed invocation. Keep GitHub enabled.
To roll back, revert this change and redeploy with the original */5 trigger.
