# Website release checklist — NOT authorised to publish

**CONTACT FORM NOT LIVE READY. Keep the current deployment unchanged.**

This is a preparation/runbook, not permission to publish, merge main, send mail,
change production secrets or apply production DDL.

## Release gates requiring owner/reviewer action

- Resolve the missing verified CRO registered office with a legally acceptable
  disclosure decision and qualified advice. No residential address is included.
  Do not describe the current website as fully statutorily compliant.
- Approve the CARMA SVG against the actual supplied original. The PR artwork is a
  lightweight reproduction, not proof of exact fidelity. The original transparent
  WebP files were not available to compare in this workspace.
- Review privacy/controller contact, lawful basis, retention/deletion policy,
  processors/subprocessors, hosting location and international-transfer safeguards.
  The present implementation does not establish these policy decisions. Include
  HMAC-based abuse records and 48-hour worker cleanup in that review. Hashes are
  pseudonymous personal data, not a guarantee of anonymity.
- Confirm the destination mailbox and Gmail connector authorisation. No genuine
  message was sent by this work; mocked success is not end-to-end delivery proof.
- Resolve or explicitly accept the remaining dependency advisories documented in
  `website-finishing-review-20261204.md`; run both Node CI jobs.

## Development preparation

The current database binding was verified as Replit-managed development. The
development schema is now aligned with `lib/db/src/schema`. Two pre-existing
enquiries were retained. No production database change was performed.

Use separately scoped development settings for any subsequent manual development
mail test. Set `ENQUIRY_ABUSE_SECRET` to a securely generated random secret of at
least 32 characters using Replit Secrets. For a **direct local** test the trusted
proxy hop count is `0`; do not assume that value for Replit's public proxy.
Keep production and development values separate; do not print or commit them.
The checks below deliberately need no production access and send no real mail:

```sh
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm --filter @workspace/api-server test
ENQUIRY_TEST_DATABASE=development NODE_ENV=development pnpm --filter @workspace/api-server test:integration
NODE_ENV=production pnpm --filter @workspace/api-server build
PORT=4173 BASE_PATH=/ pnpm --filter @workspace/generational-intelligence build
pnpm --filter @workspace/generational-intelligence test
# Optional read-only prerequisite diagnostic, after configuring DEVELOPMENT:
NODE_ENV=development pnpm --filter @workspace/api-server check:enquiries
```

The integration suite creates a random temporary schema and drops only that
schema. It refuses production execution. The diagnostic sends no mail, reads no
visitor rows and reports no credential values. A failed configuration reports
`schema:null` (not checked), not evidence of a broken schema. Successful
prerequisites are **not** proof of Gmail delivery, scheduling or legal readiness.

## Future production configuration — owner-authorised separate operation only

1. Confirm Publish's production `DATABASE_URL` has not been overridden with an
   external database. The inspected binding was Replit-managed; if overridden,
   stop and obtain the external database's approved migration procedure.
2. Set a dedicated `ENQUIRY_ABUSE_SECRET` (32+ random characters) and a verified
   `ENQUIRY_TRUSTED_PROXY_HOPS` using production-scoped Secrets. Establish the
   exact proxy topology without storing/logging visitor IPs. Do not guess the
   production hop count or trust attacker-supplied leftmost forwarded addresses.
   Secret rotation invalidates stored HMAC fingerprints; coordinate it with the
   retry/idempotency window rather than silently rotating during active retries.
3. Confirm the destination and Gmail connector scopes; do not copy their values
   into commands, logs, PRs or source.
4. Review the **Replit Publish database diff**, derived from the now-aligned
   development schema. Expect the nine additive enquiry columns, the unique
   nullable idempotency constraint, the delivery index, and the rate-events table
   plus indexes. Existing rows must remain `legacy`; they must not be re-sent.
   Reject truncation, drops, renames and any unrelated schema changes.
5. Do not select any overwrite-data option. Take/confirm a recoverable backup and
   rehearsal before approving a future Publish. Large-table locks/index creation
   may need a separate reviewed maintenance plan.
6. Never run `psql`, `drizzle push`, the review SQL files, or a bespoke production
   migration script against the production database. Never add schema mutation
   to a build/startup command. The managed Publish diff is the supported path.
7. Provision an explicitly authorised scheduled invocation of the bounded
   `enquiryWorker.mjs`, with the correct environment and connector access, about
   every five minutes. No scheduler has been created. Autoscale traffic and
   in-process timers are **not** reliable scheduled retries.
8. Ensure an operator reviews `dead`/`uncertain` notifications and periodically
   checks pending age/failed workers. Cleanup of rate records runs only when the
   worker runs; it is not an automatic retention guarantee while unscheduled.
9. Confirm the prepared static route rewrites on a release preview and evaluate
   hosting HTTP headers/cache/compression. Then obtain explicit release approval.

## Smoke checks for that separately authorised release

- GET `/`, `/company-information`, `/privacy`, `/terms`, `/sitemap.xml`,
  `/robots.txt`, and every referenced brand asset. Legal documents must have
  their own static content, title, description and canonical before JavaScript.
- `/api/healthz` remains a 200 liveness probe; it does **not** prove enquiries work.
  `/api/studio/*` must remain unavailable in production.
- Invalid, overlong, honeypot and unapproved-Origin requests must fail without
  saving rows or sending mail. Use the isolated suite for real rate/dedupe tests.
- Only after explicit mail-test approval: one controlled enquiry; verify one
  persisted row and actual mailbox delivery, same-key retry returns 200 without
  another row/mail, and delivery status agrees with provider outcome. Delete
  approved test data according to an owner-approved procedure.
- Provider 429 must retain a due retry; successful later scheduled work must send
  once. Timeout/ambiguous 5xx must become `uncertain`, not be blindly re-sent.
- Keyboard navigation and validation, 1440/768/390/320 widths, no clipped footer,
  authentic logos, three actual product links and no invented Hidden Gems URL.

## Rollback

Stop the scheduled worker first. Restore the last owner-approved website/API
deployment through Replit's release controls only after approval. Keep additive
columns, indexes and stored delivery/idempotency evidence; **do not roll schema
back destructively or restore development data over production**.
Historical baseline inserts remain compatible (`legacy` default).
The older published Phase 1 code was already unconfigured, so simply restoring
that code does not restore a functional form. Use an owner-approved known-working
release/configuration, preserve enquiries and reconcile ambiguous mail manually.

No single command is an inherently safe/reversible production migration here.
Review the managed diff and retained evidence before any later release decision.
