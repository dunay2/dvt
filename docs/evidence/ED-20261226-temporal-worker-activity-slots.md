---
title: Temporal worker activity slots
status: final
date: 2026-12-26
owners:
  - Temporal
  - Contracts
arc_level: ARC-2
breaking: true
code_refs:
  - apps/temporal-worker/src/plugins/env.ts
  - apps/temporal-worker/src/runtime/temporalWorkerRuntimeResources.ts
  - apps/temporal-worker/src/runtime/temporalWorkerHost.ts
  - apps/temporal-worker/src/ops/TemporalWorkerMonitor.ts
  - apps/temporal-worker/src/ops/OperationalServer.ts
  - packages/@dvt/adapter-temporal/src/TemporalWorkerHost.ts
  - packages/@dvt/contracts/src/contracts/planner/PlannerPolicyVocabulary.v2.ts
  - packages/@dvt/contracts/src/contracts/planner/PolicyMappingTable.v1.ts
evidence:
  tests:
    - pnpm --dir apps/temporal-worker exec vitest run --config vitest.config.ts
    - pnpm --dir apps/temporal-worker exec vitest run test/host/dvtPostgres.service.integration.test.ts
    - pnpm --dir packages/@dvt/adapter-temporal exec vitest run test/TemporalWorkerHost.lifecycle.test.ts
    - pnpm --dir packages/@dvt/contracts exec vitest run test/planner-policy-vocabulary.test.ts
    - pnpm validate:contracts
    - pnpm golden:validate
---

# Temporal worker activity slots

[Decision for #2663](https://github.com/dunay2/dvt/issues/2663#issuecomment-7995922150)
and [worker policy](../architecture/components/engine/adapters/temporal/engine-policies.md).
The deployment sets remote activity slots for the lifetime of the worker.
The workflow schedules ready steps using the plan's admission bound (#2819).
The operator can read the configured capacity through `/healthz`, `/readyz`
and `dvt_temporal_worker_activity_slots`.

## Verification

- Environment tests exercise the SDK default of 100, a deployment with three
  slots and invalid strings including zero, fractions and unsafe integers.
  Runtime and host tests trace the value to `Worker.create` and check that
  workflow-task capacity stays under the SDK's own configuration.
- The operational endpoint test checks both responses and the gauge. The
  service test runs a real Temporal worker with three slots and verifies
  readiness before publishing order 7 with status `ready` to isolated
  PostgreSQL 16. It checks the completed step's receipt and actual rows.
  Set `DVT_PG_INTEGRATION=1`, `DVT_PG_URL` and `DVT_HET1_TEMPORAL_ADDRESS`
  for that test.
- The contract rejects activity slots in a planner policy. The workflow
  owns step retries and activity timeouts. Its existing tests cover those
  settings. The interval and distribution proofs belong to #4357 and #2599.

## Cutover

Rebuild the contracts, adapter and worker together. Remove imports of
`AdapterPolicyMapper` and `TemporalPolicyMapper` and set `activitySlots`
on direct host construction. The deployment parser supplies this value in
the service. Drain the worker before changing the deployment setting.
[Operational risk](../risk-register/temporal-worker-activity-slots-20261226.md).
