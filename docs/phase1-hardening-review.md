# Phase 1 hardening — review only

## Boundaries and Git provenance

- Exact starting HEAD: `cf094da5facedea7631fd80c07a9cec749ac992d`.
- Baseline review branch: `audit/gi-phase1-baseline-20261203`, pushed to the existing GitHub origin.
- Implementation branch: `audit/gi-phase1-hardening-20261203`, created directly from that HEAD.
- GitHub main at start: `09ceb6fc541d574bd1870e5b79c0e89759590813`; baseline is 11 commits ahead.
- No merge, main update, publication, deployment-setting change, secret change, or production migration is authorized by this work.
- A PR to GitHub main necessarily includes those baseline commits as well as this hardening. Review the incremental security diff against the baseline branch separately.
- Branding, public editorial copy, legal pages, layout, images, and company cards are unchanged. The only frontend changes are invisible honeypot/idempotency handling and matching field bounds.

## Existing branch assessment

Inspected, without merging:

- `fix/c1-enquiry-email-header-injection` at `874e8b09052da4ae575e9cf1ac26274c417a8799`.
- `feat/phase2-enquiry-abuse-protection` at `fa9e599cd64584d983566d3dd36f4650c38d0dfa`.

Retained the useful approach of strict server validation, fixed email subject, encoded body, shared PostgreSQL storage, idempotency and delivery tracking. Reimplemented narrowly against the current baseline, not the branches' divergent homepage.

Shortcomings addressed:

1. Their quota counts and quota insertion are separate: concurrent replicas can exceed limits. New count/check/event/enquiry insertion occurs under a PostgreSQL transaction and site advisory lock.
2. Their proxy parser assumes two trusted hops and falls back to the leftmost entry on a short chain; that can trust spoofed input. New code requires explicit configuration and falls back to the socket address on malformed/short chains.
3. Their keyed hashing silently falls back to a known string. New code fails closed without a dedicated sufficiently long secret.
4. Their honeypot returns success without storing anything. New code returns validation failure; it never falsely confirms acceptance.
5. Their dedupe key can be reused with different content without detection. New code compares a keyed payload hash and returns 409 without overwriting the saved record.
6. Their retry pump runs on new enquiry traffic, not on a schedule; quiet sites do not recover. New code has a separate one-shot worker entry point.
7. Their stale-claim/network-error retries can repeat an already accepted Gmail message. New code quarantines ambiguous outcomes for manual reconciliation rather than claiming exactly-once email delivery.
8. The new Subject is fixed **and MIME encoded**, with visitor values confined to an encoded plain-text body except a strictly validated bare Reply-To mailbox.

## Implemented controls and semantics

### Input and browser behavior

- JSON body limit: 16 KiB on `/api/queries`.
- Name: 2–120 characters; email: valid mailbox, maximum 254; optional company: maximum 160; message: 10–5,000.
- Reject line/control/bidirectional formatting in single-line fields before whitespace normalization. Allow ordinary international names; allow message newlines/tabs but reject other disallowed controls.
- Require a UUID submission key; hidden `website` field must remain empty. Reject malformed values server-side.
- Browser keeps the same key after errors and generates a fresh key after success. A page reload loses that key: dedupe is guaranteed for the same keyed retry, not all semantically similar messages forever.
- Reusing the same form after an error while changing its content causes a deliberate 409 if the previous payload was already saved. The visitor must reload before submitting a distinct enquiry; values are never silently overwritten. A future UX improvement could explicitly distinguish “retry the same enquiry” from “start a new enquiry,” but it is outside the approved no-copy/no-layout-change scope.
- All SQL values are bound parameters. No visitor-supplied URLs are fetched, no HTML mail is generated, and no input is interpreted as HTML or shell commands.

### Shared quotas

- Per pseudonymous client: 5 accepted new enquiries / rolling 15 minutes and 20 / rolling 24 hours.
- Site-wide: 300 accepted new enquiries / rolling 24 hours.
- Matching duplicate retries do not create another row, quota event or notification.
- Limits are atomic across connections/replicas; no in-memory counter is relied on.
- Raw IP addresses are not stored by this implementation. Rate keys and payload fingerprints use purpose-separated HMAC-SHA256.
- Worker removes rate-event records older than 48 hours. This is **not** an enquiry-retention policy; enquiries are not automatically deleted.
- Invalid input is rejected cheaply before storage; this is not a universal DDoS firewall. API-edge/request-volume protection remains an operational consideration.
- Acquisition wait is bounded to 3 seconds; store statements to 3 seconds and advisory lock wait to 2 seconds. Storage/configuration failure gives a generic 503, not false acceptance.

### Persistence and notification

- Accepted means **persisted**, not necessarily emailed. First acceptance returns 201; matching duplicate returns 200; both return `{accepted:true}`.
- The form's existing receipt message remains truthful. Notification failure after a save no longer returns a false “not saved” result.
- Statuses: `legacy`, `pending`, `sending`, `sent`, `retry`, `uncertain`, `dead`.
- Pre-migration rows remain `legacy` and are never automatically emailed again.
- Atomic `FOR UPDATE SKIP LOCKED` claim and claim-token-checked completion prevent simultaneous worker sends of one row.
- Initial notification is attempted once during the originating request. Later recovery happens only through the independent worker, not unrelated traffic.
- HTTP 429 from the provider is eligible for delayed retry with exponential minute backoff; at most 5 attempts total. Provider 400/401/403/404 requires operator review (`dead`).
- Network failures, timeout, provider 5xx/other ambiguous responses, and expired sending leases become `uncertain`: manual reconciliation is required. This deliberately prefers avoiding duplicate notifications over blindly retrying uncertain delivery.
- The connector SDK does not accept AbortSignal. A 16-second application wait bounds the caller, but does **not** cancel the underlying connector HTTP request. Never infer non-delivery from a timeout. This limitation is explicit, and is why uncertain sends are not automatically retried.
- Saved data is not discarded for delivery failure. No exactly-once external email guarantee is claimed.
- Worker scans at most 10 deliverable records per run, stops starting work after 60 seconds, and may finish its current attempt afterward. Use an external job timeout of at least 120 seconds and alert on failures/backlog.

## Scheduling: prepared, not activated

Build produces `artifacts/api-server/dist/enquiryWorker.mjs`.

The reviewer must provision/approve an independent scheduler before release, for example a controlled scheduled job invoking:

```sh
NODE_ENV=production node artifacts/api-server/dist/enquiryWorker.mjs
```

Run approximately every five minutes with the same approved production database, connector access and required environment values. Do not put the command in an HTTP handler, do not rely on an Autoscale instance staying awake, and do not use a periodic in-process timer as a substitute. No scheduler/service/deployment configuration was created in this phase.

Required monitoring: missed worker runs, `enquiry_worker_failed`, `enquiry_attention_required`, old pending/retry backlog, and dead/uncertain counts. Notifications for those alerts must be configured independently of the enquiry email path.

## Migration and activation prerequisites — DO NOT RUN NOW

1. Keep the current live version running. Obtain a separate explicit production-change approval.
2. Confirm the exact intended database and its backup/PITR arrangements. Review existing columns/indexes and any prior security-branch migration before applying SQL; do not assume a virgin schema.
3. Rehearse `lib/db/migrations/phase1_enquiry.up.sql` in an isolated/staging copy. It is additive and preserves historical enquiries as legacy. Review table size/locking before production DDL.
4. Configure a dedicated random `ENQUIRY_ABUSE_SECRET` of at least 32 characters through Secrets, never code/chat. It must be identical across API/worker replicas. Rotation requires coordination because it changes quota keys and existing payload hashes.
5. Set `ENQUIRY_TRUSTED_PROXY_HOPS` only after confirming the actual trusted forwarding chain. Allowed 0–5; 0 ignores forwarding and groups by socket address. Too few hops may group legitimate visitors; too many trusted hops can trust spoofed addresses. Do not guess.
6. Confirm `QUERY_DESTINATION_EMAIL`, production database binding and Gmail connector access without exposing values.
7. **Superseded for the verified Replit-managed database:** do not execute SQL or Drizzle directly against production. Replit Publish compares the development and production schemas and applies the reviewed diff. See `website-release-checklist.md`; retain the SQL as an isolated-test fixture and review aid only. No migration is run by app startup or build.
8. Provision the independent worker scheduler and alerting. Verify dead/uncertain reconciliation procedures and access permissions.
9. Deploy frontend/API together only after separate publication approval; the new API requires the UUID field. A stale cached old frontend will receive validation failure, not false acceptance.
10. Perform a separately authorized synthetic delivery test. This phase sends no real enquiries or email.
11. Review privacy information for pseudonymous abuse keys, provider processing, retention, lawful basis and transfer particulars. Existing legal gaps and company-disclosure concerns are not fixed by this code.

Missing schema/configuration intentionally causes 503 for otherwise valid submissions. The development review preview is therefore not a claim that a migrated, fully configured end-to-end mail system is activated.

### Rollback

Stop the scheduled worker first, restore the preserved baseline frontend/API, and retain the additive schema. The old API continues inserting rows using `legacy` defaults. `phase1_enquiry.rollback.sql` is a non-destructive inspection script; it intentionally does not drop delivery/idempotency evidence. Audit pending/retry/sending/uncertain/dead records before manually notifying anyone. Do not publish or run rollback as part of this review.

## CORS and headers

- Removed credentialed arbitrary-origin CORS from the API; the site and Studio use same-origin routing.
- Enquiry requests with a supplied unapproved Origin receive 403. Canonical production origin is allowed; development permits its own exact host. Non-browser requests without Origin remain subject to validation and quotas.
- API responses receive `nosniff`, `no-store`, strict-origin referrer policy, DENY framing and an API-only `default-src 'none'` CSP.
- These are **API** headers, not a claim that static HTML headers have been fixed. Static frontend header configuration is unchanged; applying a compatible document CSP/security-header policy requires separate hosting review.
- No changes to Studio isolation, production routes, snapshot handling, fonts or public layout were made.

## Health-check investigation

- Current successful revision: `395ad683-e0af-403b-8af8-4c6f1043a3ba`, created 2026-12-01 16:24:38.052 UTC, updated 16:26:17.453 UTC.
- Retrieved 267 error-level entries in 2026-12-02 19:18–2026-12-03 19:18 UTC; all say `healthcheck /api returned status 500`. Oldest 2026-12-02 19:39:34.997, newest 2026-12-03 19:17:36.450.
- Configured startup health check remains `artifacts/api-server/.replit-artifact/artifact.toml` → `[services.production.health.startup] path="/api/healthz"`.
- Fresh external `/api/healthz` returned 200; `/api` returned 404. `/api` is not an implemented API handler.
- Additional startup context is important: at 19:17:35.940–19:17:36.450 on December 3 the errors precede `Server listening` at 19:17:36.564; `/api/healthz` then returns 200 at 19:17:36.671. A similar sequence occurs at 18:56. These logs support transient pre-listener/platform-gateway readiness errors, not 267 demonstrated user-request failures.
- Across the larger captured log (December 2 13:51:59–December 3 19:26:04 UTC), all 320 such errors form 40 pre-listener clusters. Every cluster ends before its listener event (46–773 ms gap), and all 40 starts are followed by healthz 200s (45 logged successes). This materially strengthens the startup/readiness explanation; the exact internal proxy trigger is still not proven.
- Platform probe internals/status translation are not exposed in source. Do not “fix” the healthy healthz handler, add a speculative `/api` alias, or change deployment configuration based only on the error string. Ask the platform/operator to confirm effective readiness routing and startup behavior if these remain concerning.

## Verification record

Executed before review:

- 24 unit/HTTP tests passed: bounds, international names, control/header injection, fixed MIME subject, bare addresses, honeypot, explicit proxy handling, origin restrictions, API headers, malformed/oversized bodies, persisted-vs-mail-failure semantics and duplicate handling.
- 9 real PostgreSQL integration tests passed, using only a newly created random `gi_phase1_test_*` schema in development and deleting that schema afterward. No application enquiry rows or production schema/data were touched.
- PostgreSQL coverage includes repeatable additive migration, legacy preservation, concurrent idempotency, payload conflicts, concurrent quota enforcement, rolling client/global limits, multi-worker claims, five-attempt backoff, ambiguous delivery quarantine and baseline-insert compatibility. All mail is stubbed.
- Full `pnpm run typecheck` passed across workspace packages.
- Production API/worker build and website build passed. Existing non-fatal Vite tooltip/label sourcemap warnings remain.
- API and website development workflows started cleanly.
- One development browser pass used guarded, stubbed POST responses only: a 503 retained values, retry reused the same UUID and succeeded, a new enquiry used a new UUID, and the hidden honeypot stayed empty and out of keyboard focus. No enquiry POST was forwarded and no real email was sent. Desktop 1440 and mobile 390 captures showed the unchanged four-card layout and no horizontal overflow. Browser stubs verify UI behavior, not real production email delivery.
- A separate development screenshot confirmed the unchanged desktop page and no browser errors.
- Live frontend JavaScript/CSS hashes remained the baseline hashes after development changes:
  - JS `9e7503a6610a16035a21eadbfd3e2d856886375d2dd7faad814019ea86b11cc6`
  - CSS `7e39a663b6bf0cb7054ec8e2e5d9b95a0ac70a266e9c76c75c8a24a9ee71b7c1`
- CI now includes API changes, unit/HTTP tests, isolated PostgreSQL tests and API build, with Node 22 and 24. Local checks used the installed Node runtime; matrix results must be checked on the draft PR.
- Local Node version: 24.22.3. GitHub main was reported unprotected by the branch-protection endpoint; no protection settings were changed.
- No dependencies were added or upgraded. No claim of a fresh dependency vulnerability/license audit is made.

### Commands

```sh
pnpm --filter @workspace/api-spec codegen
pnpm --filter @workspace/api-server test
# Existing DEVELOPMENT database only; test operates solely in a new isolated schema.
ENQUIRY_TEST_DATABASE=development pnpm --filter @workspace/api-server test:integration
pnpm run typecheck
NODE_ENV=production pnpm --filter @workspace/api-server build
PORT=4173 BASE_PATH=/ pnpm --filter @workspace/generational-intelligence build
```

## GitHub review/runbook

Compare `audit/gi-phase1-baseline-20261203...audit/gi-phase1-hardening-20261203` for this phase's exact incremental changes. Main must remain at its original SHA until the founder explicitly authorizes a future merge; publishing is another separate decision.

Only ordinary branch pushes are allowed:

```sh
git push origin audit/gi-phase1-hardening-20261203
```

Do not force push, reset main, merge the divergent security branches, run deployment commands, or apply production SQL. Reviewer actions: inspect incremental diff, inspect whole PR-to-main baseline reconciliation, check both CI matrix jobs, confirm proxy topology and scheduler prerequisites, review migration/rollback and unresolved legal/privacy issues.

**Release decision: NO-GO for publication under this Phase 1 authorization.** Code is prepared for review; production migration, secrets, scheduler, operational confirmation and explicit release approval remain separate prerequisites.
