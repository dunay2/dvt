---
title: Confirmed PostgreSQL publications during native cancellation
status: final
date: 2026-12-26
owners:
  - Temporal
arc_level: ARC-2
breaking: true
code_refs:
  - packages/@dvt/adapter-temporal/src/workflows/runPlanWorkflow.stepExecution.ts
  - packages/@dvt/adapter-temporal/src/workflows/runPlanWorkflow.layers.ts
  - apps/temporal-worker/test/host/dvtDependentPublication.integration.test.ts
evidence:
  tests:
    - pnpm --dir packages/@dvt/adapter-temporal exec vitest run test/runPlanWorkflow.concurrency.controls.test.ts test/runPlanWorkflow.layers.order.test.ts test/runPlanWorkflow.cancellation.test.ts test/runPlanWorkflow.layerResults.test.ts
    - pnpm --dir packages/@dvt/adapter-temporal exec vitest run test/integration.time-skipping.test.ts
    - pnpm --dir apps/temporal-worker exec vitest run test/host/dvtDependentPublication.integration.test.ts test/host/dvtPostgresConcurrency.integration.test.ts test/host/dvtPostgres.service.integration.test.ts --maxWorkers=1
    - pnpm validate:contracts
    - pnpm golden:validate
---

# Confirmed PostgreSQL publications during native cancellation

[Decision](https://github.com/dunay2/dvt/issues/4357#issuecomment-8096681545)
and [regression proof](https://github.com/dunay2/dvt/issues/4357#issuecomment-8096480381).
The runtime drains admitted activities before the native cancellation
finalizer. The layer executor keeps confirmed results in plan order. If an
activity rejects with cancellation, the executor forwards confirmed results
before propagating the original exception. A native cancellation may also
arrive while an activity is returning successfully. The layer checks its
scope after draining and applies the same rule. Only the confirmed appends
run inside a non-cancellable scope. The root owns the terminal event.

## Verification

A real worker, Temporal and PostgreSQL exercise two Runs using a single
stored plan. The first publishes GC, TF and their union. The next Run uses
the previous publication tokens. TF reads a separate source, and the total
depends on both named publications. The test compares the actual PostgreSQL
marker, changed rows and transaction identifiers.

- Removing a source column fails TF, keeps GC and blocks the total.
- The cancellation test blocks TF in PostgreSQL, requests native cancellation
  and waits for a heartbeat after the cancellation request before releasing
  the lock. The original implementation recorded only the terminal events
  after both starts. The corrected order includes StepCompleted for GC before
  RunCancelRequested and RunCancelled. The prior TF and total are intact.
- A test-only worker exits after TF has returned its real committed result.
  The next process receives activity attempt two on the same queue. Its
  receipt reports verified-existing, one target row and zero writes. The
  row retains its transaction identity and the total uses the current TF.
- Removing the marker before recovery leaves TF unconfirmed. The total must
  remain unchanged. The application does not dispatch another Run.

## Deployment

This changes the command history for interrupted workflows. Follow the
[workflow boundary](../architecture/components/engine/adapters/temporal/temporal-planref-workflow-boundary.md)
and drain the previous workers before activation. Keep the existing event
contract, activity retry policy and application admission rules.
