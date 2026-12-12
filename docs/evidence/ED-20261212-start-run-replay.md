---
title: StartRun receipt replay over one durable execution identity
status: draft
date: 2026-12-12
owners:
  - API and Web / Run command
arc_level: ARC-2
breaking: false
code_refs:
  - apps/api/src/entrypoints/http/startRunRoute.ts
  - apps/api/src/application/services/startRunRequestBinding.ts
  - apps/api/src/infrastructure/startRun/PostgresStartRunRequestIdentityStore.ts
  - apps/api/src/infrastructure/startRun/PostgresDuplicateRunProbe.ts
  - apps/web/src/app/services/runs/startRunRequest.ts
  - packages/@dvt/adapter-postgres/src/index.ts
evidence:
  tests:
    - apps/api/test/entrypoints/http/startRunRoute.requestReplay.test.ts
    - apps/api/test/integration/startRunReceiptProbe.integration.test.ts
    - apps/web/src/app/services/runs/runsService.test.ts
    - apps/web/src/app/services/runs/startRunRequest.test.ts
    - apps/web/cypress/e2e/canvas/canvas-dvt-sink-publication-live.cy.ts
    - pnpm verify:prepush
---

# StartRun receipt replay over one durable execution identity

[ADR-0072](../adr/ADR-0072-start-run-request-replay.md) and
[issue #4178](https://github.com/dunay2/dvt/issues/4178) govern the existing
StartRun rail. The HTTP adapter authenticates and authorizes before resolving
the durable request binding. The same application service and engine dispatch
policy handle the resulting Run ID on first admission and on replay.

The browser service regression failed on the baseline because the StartRun
request carried no correlation key. The candidate unit tests exercised the
same key after restarting the service, a new key after receipt, and rejection
of an invalid acceptance payload. The protected HTTP tests exercised current
authorization, differing content, and the distinction between an active
intent and persisted Run metadata.

The PostgreSQL probe used two independent pools on one disposable database.
Concurrent claims of one key and one fingerprint resolved one Run ID.
Reusing the key with a different fingerprint was rejected. A distinct key
allocated a distinct Run ID.

[Issue #2679](https://github.com/dunay2/dvt/issues/2679) covers expired intents.
The receipt probe uses the adapter's canonical transaction tenant context from
[ADR-0031](../adr/ADR-0031-adapter-tenant-isolation.md). The PostgreSQL test
uses the native runtime stores and a read role subject to row-level security.
It checks precedence of persisted Run, active intent and expired intent, along
with rejection of a lookup in another tenant. The HTTP and Web tests check that
expiration produces a terminal response, while an ambiguous receipt retains
its key. A new key requires another explicit user action.
