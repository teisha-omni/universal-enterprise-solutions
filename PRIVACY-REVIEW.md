# UES privacy release checklist

Local release candidate. The owner confirmed inbound forwarding to the business inbox. Outbound alias sending remains unverified.
The website notice version ues-web-v1 applies to new form records only. Archive the
approved text and publication date with the release. Keep historical consent versions intact.

## Set up the privacy inbox

1. In Cloudflare select universalenterprisesolutions.com → Email → Email Routing.
   Confirm routing is active. Under Destination addresses verify the existing restricted
   business inbox teisha@agdynamix.com. Complete any verification in that inbox.
2. Under Routing rules → Create address, enter privacy, choose Send to an email,
   select the verified destination and save. If the address already exists, review
   its destination first. Leave catch-all, MX, SPF, DKIM, DMARC and Worker routes alone.
3. From a different mailbox send a harmless test to privacy@universalenterprisesolutions.com.
   Confirm delivery in the destination inbox and routing activity. Forwarding alone
   does not provide outbound sending as the alias. Verify the reply identity separately.
4. After delivery succeeds replace both the displayed address and mailto in public/privacy.html.
   If delivery fails keep the existing contact and disable only the newly created rule.
5. Assign a monitored owner and backup. Log request date, jurisdiction, applicable deadline
   and outcome. Verify identity proportionately, search D1, mail and vendors, review holds,
   respond securely and record the decision. Escalate exceptions and appeals to counsel.

## Retention implementation plan

Start with an aggregate-only monthly report on synthetic data. No deletion job is installed.
Use UTC and exclude ambiguous records from automatic processing.

| Record | Review threshold | Action after approval |
| --- | --- | --- |
| Unconverted leads | 24 calendar months after last documented business contact | Check owner, activity history, opportunity and contract links. Do not assume updated_at means contact. Hold if evidence is missing. |
| Pending Confirmation | 30 days after created_at | Check confirmed_at is empty and no active confirmation link remains. Recheck status immediately before removal. |
| Confirmed | Until unsubscribe | Stop marketing immediately upon withdrawal. |
| Unsubscribed | At withdrawal | Preserve minimal suppression address, status and time plus required evidence. Remove unnecessary attribution, interest and tokens after review. Test repeat signup remains suppressed. |
| Clients and contracts | Per agreement and law | Owner and legal review, including government records and holds. |

Inventory dependencies, inboxes, Resend retention and backup expiration. Document exceptions.
Test cutoff boundaries, concurrent confirmation, linked records and restoration in isolation.
Require a reviewed candidate count, tested recovery and separate authorization before
production deletion. Reapply suppressions after restoration. Log counts without personal data.
Review actual retention against the notice before publishing.

## Analytics release conditions

Cloudflare automatic analytics and Turnstile are independent of the optional control.
Review applicable jurisdictions, vendor terms, transfers, rights, retention and whether
Cloudflare collection needs prior consent. If required, disable automatic injection
and gate collection before launch. Check newsletter token pages for unwanted telemetry.

No Google adapter is installed. Keep the inactive panel until a separate GA release.
Before enablement update the notice for provider, purposes, identifiers, recipients,
storage duration and withdrawal. Set a new consent key when purposes change.
Only pass a reviewed adapter to preferences on production. Its start method may load GA
only after acceptance. Its stop method must halt collection, clear GA cookies across
applicable paths/domains and prevent further requests. Exclude forms, query strings,
newsletter tokens, personal data, advertising and enhanced measurement.
Test fresh load, dismissal, rejection, withdrawal across tabs, blocked storage, keyboard,
mobile and preview hosts. Inspect network and cookies with a real adapter before activation.

## UES-WS01-007 review candidate

This section updates the earlier release notes. The adapter is included but disabled.
The owner reports Enhanced Measurement off for G-RTGNHTWQ26. Do not install GTM alongside it.
New form records use ues-web-v2 for the revised notice. Analytics consent uses ues.ga.v2
in browser storage independently of form consent. Run python test/privacy_browser.py
with Playwright and Chromium for intercepted tests of both switch positions.

The owner reports saving two months for event and user data with reset on activity off.
Google indicates changes take effect after 24 hours. Confirm the effective settings
before activation and review disclosure, linked destinations
and advertising settings. The proposed 90 days applies only to cookies. Obtain release
approval before changing enableGA4. Test the real tag in isolation with synthetic data.
Check requests for sensitive URLs, referrers, form values and duplicate events.
Verify no traffic before acceptance or after withdrawal, including other tabs.
Confirm one page view per load in Realtime and distinguish signup requests from confirmed
subscriptions and PDF clicks from completed downloads. Stop rollout if any check fails.
Rollback by restoring the prior Worker version and checking no Google script loads on refresh.
