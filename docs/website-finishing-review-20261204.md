# GI website finishing review — 4 December 2026

## Decision: NO-GO for production; review branch only

All work is in the existing project. No publication, GitHub-main update,
production-secret change or production migration is authorised or performed.
See `website-release-checklist.md` for release gates and non-destructive rollback.

## Preserved history and artwork

- Recovery branch `recovery/gi-pre-finishing-20261204` was pushed at
  `e9e0e878d8e25bb472e432c0c287b797cadb10d5`, the original clean local main.
- Review branch `review/gi-website-finishing-20261204` starts there and integrates
  logo PR #4's history/artwork. No reset, force push, older-main checkout or
  blind replacement of newer descriptions occurred.
- GitHub main was verified at `de1dfe879fd58e7ecf7bf6ebab9399c9caedbf6f`.
  The nine local baseline commits remain ancestors of this review.
- Original GI, Angaro and GatherWell files are unchanged. Hidden Gems SVG is the
  PR artwork recorded as copied from the official repository. Its independent
  provenance was not re-certified. CARMA is PR #4's reproduction; exact-original
  approval remains necessary because the supplied original WebPs are not
  available in the accessible project files. No replacement artwork was drawn.

## Website changes

- Retained the compact warm-white/navy/blue/gold layout and headline, exactly
  four portfolio cards, original Triskelion, one enquiry form, footer-only About,
  company facts, legal pages and all three existing product URLs.
- Visible semantic product headings, descriptive Visit links, accessible
  new-tab announcements and honest Hidden Gems coming-soon text.
- Fixed a real CARMA rendering defect: an intrinsic-size SVG collapsed to zero
  inside a shrink-to-fit flex panel. Explicit proportional CSS dimensions fix
  it without modifying the artwork. GatherWell's padded original is optically
  enlarged; its opaque artwork remains within the panel.
- Narrow-screen heading sizing, stacked tablet contact area, wrapping legal
  groups without orphaned separators, visible focus and reduced-motion handling.
- Inline pending/success/error feedback; field length bounds; understandable
  400/429/503/uncertain errors; retained inputs; identical retries retain their
  UUID. An edited ambiguous attempt requires an explicit restore/separate-send
  choice, rather than silently risking duplicates. No browser persistence of PII.
- Homepage and Company Information share one portfolio-content module. Intended
  capabilities and commercial model are preserved. The term “software companies”
  was narrowed to “software portfolio”; no separate-incorporation claim remains
  in that Terms sentence. No other privacy/terms policies were rewritten.

## SEO, public delivery and bundle

- Four routes now have build-time rendered real HTML, distinct titles,
  descriptions/canonicals, social metadata using the existing GI asset and
  hydration of the existing React implementation. No SSR application server,
  additional public page or new framework was introduced.
- Real XML sitemap and robots sitemap reference. Legal-route static rewrites
  were schema-validated through the artifact configuration service. These are
  prepared source changes only, not a change to the current deployment.
- Document meta CSP constrains scripts/styles/fonts/images/connections and
  disallows objects; API HTTP headers remain separate. A meta CSP cannot enforce
  `frame-ancestors` or replace HTTP `nosniff`/framing headers. Hosting-wide HTTP
  header configuration remains an explicit release-preview check.
- Precompressed HTML `.gz`/`.br` sidecars are built, but hosting negotiation and
  cache policy are not claimed verified. Do not add `Content-Encoding` manually
  or assume sidecars are automatically served. Static edge caching/compression
  must be checked after a separately authorised release preview.
- Removed unused toast/tooltip root providers. Initial built JS decreased from
  440.93 KB / 137.80 KB gzip to 371.79 KB / 114.30 KB gzip. CSS is 92.47 KB /
  16.36 KB gzip. These are build sizes, not measured Core Web Vitals.

## API, database, security and operations

- Phase 1's database-backed atomic quota, HMAC client keys, field/header
  sanitation, fixed MIME subject, honeypot, UUID/payload dedupe, persisted
  acceptance semantics and bounded delivery states remain intact.
- Compressed request bodies now fail with safe 415 responses. Query JSON remains
  capped at 16 KB; other Express body parsers have explicit limits. No changes
  to the healthy `/api/healthz` handler or startup probe.
- Added a read-only operator prerequisite check, not a public configuration
  endpoint. It returns booleans/unknown only, no enquiry data or credentials,
  and does not call Gmail. Missing configuration fails closed.
- Development schema was aligned using the existing Drizzle dev flow, explicitly
  declining truncation. Two existing enquiry rows remain. Integration tests use
  a separate random schema and drop only that schema.
- Production still needs its missing Phase 1 schema and abuse/proxy settings.
  Development abuse/proxy settings are also absent; this is reported, not
  silently worked around with a weak default or reuse of another secret.
- Mail tests are injected mocks. No genuine delivery proof was fabricated.
  Worker scheduling and monitoring remain owner-authorised operational gates:
  autoscale traffic is not a scheduler, uncertain mail must not be resent
  blindly, and rate-event cleanup depends on worker invocation.
- Replaced the earlier manual production-migration recommendation with the
  verified Replit-managed Publish diff procedure. The SQL files remain isolated
  test/review fixtures, not instructions to run production DDL.
- Studio still has real CMS/assets/snapshot/rollback dependencies; its workflows
  and API were not destructively removed. Its historical UI claims about
  controlling the public page can confuse operators. Current Git-authored
  public pages do not read that snapshot. Further Studio retirement needs a
  distinct approved migration, not deletion during website finishing.

## Health-check evidence

Historical review evidence identified 320 `/api` 500 entries in 40 pre-listener
clusters, followed by healthy `/api/healthz` responses. Fresh deployment logs on
4 December show the same sequence:

- 20:57:19.973–20:57:20.871 errors, listener 20:57:21.364,
  `/api/healthz` 200 at 20:57:22.309 UTC.
- 21:31:15.932–21:31:17.024 errors, listener 21:31:17.335,
  `/api/healthz` 200 at 21:31:17.686 UTC.

This supports platform/startup readiness timing, not proof of post-start enquiry
failures. The platform's internal `/api` status translation remains unproven.
No speculative `/api` alias or production healthcheck change was made.

## Dependency/security review

Registry existence and permissive licenses were checked for the compatible
patches. New direct build-tool declaration: existing esbuild 0.28.2, MIT.
Patches include Vite 7.3.8, proxy-addr, body-parser, follow-redirects, fast-uri,
markdown-it, postcss-selector-parser, qs, source-map-js and Clerk's existing
major-version patch. The firewall rejected Vite 7.3.7; 7.3.8 was accepted without
bypassing the firewall or release-age rules.

Dependency audit improved from **1 critical, 10 high, 9 moderate, 4 low** to
**0 critical, 2 high, 0 moderate/low**:

- `uuid@9.0.1` (CVE-2026-41907 / CVE-2026-41988), through the existing Google
  storage stack. Advisory concerns caller-supplied buffers in v3/v5/v6; inspected
  gaxios/teeny-request callers use v4. This is not a blanket reachability proof.
  Fix is a major-version dependency change, not forced into unrelated storage.
- `zod@3.25.76` (CVE-2023-54404), unbounded invalid-array issue accumulation.
  Public enquiry fields are bounded strings with a 16 KB server body cap and
  manual server validation, not an unbounded array schema. The advisory still
  remains; the fixed v4 line requires coordinated v3 form-resolver/Studio review.

Do not describe the dependency audit as clean. Major upgrades require focused
compatibility work and review. Final SAST and dataflow scans returned no
findings; they are not a legal audit or proof of no defects.
Existing Clerk/React peer warnings remain in Studio; React's exact version is
workspace-pinned for compatibility and was not silently changed.

## Verification record

- Workspace-wide TypeScript checks passed, including Studio and sandbox.
- 25 API unit/HTTP tests passed, including compressed body rejection and
  prerequisite-check failure semantics.
- Nine isolated PostgreSQL integration tests passed: concurrent quotas/dedupe,
  payload conflicts, claim exclusivity, bounded 429 retries, uncertain/dead
  delivery handling and additive backwards compatibility.
- Production API/worker/checker and website builds passed.
- Three static HTML/metadata/portfolio/sitemap checks passed.
- The aggregate build initially hit Studio's intentional production-build guard.
  The root command now selects the API and public website only, while retaining
  workspace-wide typechecks and Studio's guard; no Studio production service was
  added.
- CI remains Node 22 + 24 with disposable PostgreSQL; prerender assertions were
  added. The remote results and final browser evidence are recorded in the PR.
- Browser verification is development-only with guarded mocked enquiry POSTs.
  Production hydration/hosting behaviour must not be represented as tested if
  the browser runner cannot load the built output directly.
- Browser widths 1440/768/390/320 passed without horizontal overflow. Measured
  document widths were 1425/753/375/305 respectively (scrollbar excluded). All
  four logos loaded, visible product headings and intended links were present.
  Keyboard skip link, first-invalid-field focus, labels, inline 503/429 states,
  retained inputs and same-UUID retry passed. Legal page titles/canonicals and
  return-home links passed; Company Information was also viewed at 390.
- The browser found a real restore/retry default-values bug. It was corrected:
  restoring keeps the original empty defaults, and successful sends explicitly
  clear all fields. A focused regression confirmed same-key restored retry and
  explicitly separate edited submission both clear fields; the separate UUID is
  created only on the visitor's deliberate, validated choice. Nine mocked POSTs
  across the main/regression flow were recorded; none was forwarded.
- Company print stylesheet was inspected, not physically printed/emulated.
  Built-output hydration and production-edge rewrite/header/compression
  behaviour remain unverified. No broad browser rerun was performed after the
  narrowly scoped retry fix; earlier layout/link checks remain applicable.
- Screenshots are retained under ignored `generated-artifacts/website-review/`:
  `home-1440.png`, `home-768.png`, `home-390.png`, `home-320.png`, company/legal
  captures. They are review evidence, not application/deployment assets.

## Still required before any release

Registered-office/legal/privacy decisions, actual CARMA original approval,
production schema/settings, verified Gmail delivery and scheduled worker,
remaining dependency risk disposition, hosting header/cache/static-route smoke
checks, passing CI and explicit founder publication approval.

Current live build remains the existing successful deployment
`8a0be548-f100-4bb5-ad77-88219fdcabbe`, completed
2026-12-03 23:25:11.239 UTC. A production instance waking/scaling on 4 December
does not mean a new version was published.
