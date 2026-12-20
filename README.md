# Universal Enterprise Solutions website

Cloudflare Workers serves public/ through src/index.js. The Worker handles
inquiries and newsletter actions with D1, Turnstile and Resend.

**Local bootstrap recovered.** See [schema verification](database/README.md).
Never apply the bootstrap to production. Verify D1 ownership and deployed
bindings before release. The privacy notice and consent version are drafts.

## Local checks

Use Node 24.22 or later and npm from the repository root.

```sh
npm ci
npm test
npm run check:build
npm run dev
```

The build check only bundles the production target in dry-run mode.
The local server listens on loopback. Expect the homepage and /sitemap to
return 200 with a noindex header, /robots.txt to block crawling and POST
/api/capture to return 503. Tests use synthetic requests and in-memory SQLite.
Never supply live credentials for tests. Run `npm run check:schema` separately
to check the entire bootstrap.

## Environments

| Wrangler selection | Behavior |
| --- | --- |
| Default | Local development only. Placeholder D1 ID, disabled intake and blocked indexing |
| staging | Separate Worker, blocked indexing and intake, intentionally no D1 binding. Wrangler may warn about this omission |
| production | Original Worker name and original D1 binding pending verification. Existing capture flag remains enabled |

Only the HTTPS apex in the production environment allows public indexing.
The Worker supplies production robots rules and the sitemap URL. The static
robots file is the restrictive default. Both approved HTTPS business hosts
can process customer actions. Preview hosts cannot use the business endpoints.
Staging is suitable for static smoke tests only. Use synthetic tests for writes.

## Release checklist

1. Stop automatic deployment from the old unqualified Wrangler build command
   before merging. Check the Cloudflare project, production branch, current
   Worker name, version, routes, custom domains and D1 ID with the owner.
   A default deploy would target the local name. Only an explicitly approved
   production build may select `--env production`. CI here never deploys.
2. Record previous version, bindings, domain rules, current schema revision
   and D1 recovery point. Confirm rollback compatibility and test restoration
   with isolated synthetic data. Require both CI jobs and a reviewed schema
   comparison. A successful SQL parse alone cannot establish parity.
3. Verify production secret bindings for TURNSTILE_SECRET_KEY and RESEND_API_KEY,
   sender approval and consent requirements. Check whether any outstanding
   confirmation or unsubscribe links point to workers.dev. Arrange continuity
   for those links before switching, since the new code blocks preview actions.
4. Verify HTTP and www redirects to the HTTPS apex for marketing pages.
   Preserve query strings. Check newsletter links and POST routes separately.
   Verify staging isolation, then obtain release approval. Do not attach
   production domains or production secrets to staging.
5. After an approved release, purge stale robots and page responses if needed.
   Verify /robots.txt, /sitemap.xml, / and /sitemap over public HTTPS.
   Confirm no conflicting edge noindex rules, and confirm /privacy and
   transactional pages remain excluded. Check Worker errors and delivery
   monitoring. Use approved synthetic records only for intake checks.

## Rollback

If the site is unavailable, intake fails, environment bindings are wrong or
indexing is exposed on a preview, halt promotion. The authorized operator
should select the recorded known-good version in Cloudflare Workers
Deployments, confirm binding compatibility and roll back the affected Worker.
Restore any separately changed routing and cache rules from the release record.
Repeat public and staging checks, including robots rules, since the previous
Worker may globally block indexing. Reconcile accepted submissions and email
delivery before retrying. Record the incident and deployed version.

Worker rollback does not restore D1. Preserve writes and obtain separate
approval for any database recovery. Validate restoration in isolation and
reconcile newer records before a production cutover.
