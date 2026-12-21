# Cloudflare health monitoring

After review and approval, store CF_ZONE_ID for universalenterprisesolutions.com
and CF_ANALYTICS_TOKEN with Zone Analytics Read restricted to this zone in
GitHub Actions secrets. Run UES Cloudflare health manually on main first.
Compare UTC totals to dashboard filters and check Actions failure notifications
for the responsible account. Set repository variable UES_HEALTH_ENABLED=true
only after validation. Remove the variable to stop scheduled checks.

Runs every 15 minutes over 30 minutes ending 5 minutes ago. Any capture POST
outside 2xx or at least five zone 5xx fails the run. Inspect counts before
acting as validation failures can be expected. Query failures also fail the run.
No separate notification service. Windows overlap and can repeat alerts.
Sampling, ingestion delays, missed schedules and zero traffic can hide outages.
This excludes workers.dev and cannot prove persistence or email delivery.
No request bodies, identifiers or raw paths are included in the results.

Run offline tests with python3 -B -m unittest discover -s scripts.
