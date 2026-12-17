---
id: R-20261212-START-RUN-REPLAY-DEPLOYMENT
title: StartRun receipt replay requires an upgraded API
status: Open
date: 2026-12-12
owners:
  - API and Web / Runtime deployment
severity: Medium
probability: Low
---

# StartRun receipt replay requires an upgraded API

A mixed rollout can route a keyed retry to a server that predates
[ADR-0072](../../adr/ADR-0072-start-run-request-replay.md). That server
interprets the POST as an uncorrelated StartRun and can allocate another
execution.

Apply the additive request-binding migration and deploy the upgraded API
instances before serving the Web bundle that sends request keys. Keep the
binding table through rollback so its Run IDs remain available on recovery.
Pause exposure of the new Web bundle before rolling back the API.

An uncorrelated client continues to use the previous StartRun contract. A
keyed request on upgraded instances fails before dispatch when the binding
store is unavailable.

A server with request binding but an earlier receipt probe can still report an
expired attempt as pending. The browser keeps the original key on that response.
Deploy the expiration response with its tenant-scoped PostgreSQL probe before
expecting the UI to offer a fresh attempt. Check a database role subject to
row-level security during promotion, since a privileged role can mask a missing
tenant transaction context.
