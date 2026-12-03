---
name: Autoscale startup probes
description: Misleading API health-probe errors during cold starts and the evidence required before changing routes.
---

Do not infer a broken application health route solely from platform logs saying `healthcheck /api returned status 500`.

**Why:** Investigation found repeated error clusters entirely before the API listener started, each followed by successful `/api/healthz` requests. Post-start `/api` returned 404, not the logged 500. The errors therefore supported pre-listener/platform readiness behavior, not ongoing user-facing 500s; the proxy's exact internal cause was not exposed.

**How to apply:** Compare probe timestamps with listener startup and subsequent health responses on the same revision. Preserve the healthy endpoint unless new evidence establishes an application defect. Distinguish startup probe noise from failures after readiness and obtain effective platform probe criteria before changing deployment configuration.
