---
title: Step-bound PostgreSQL Run publications
status: final
date: 2026-12-23
owners:
  - Contracts
  - API
  - Temporal
arc_level: ARC-2
breaking: true
code_refs:
  - packages/@dvt/contracts/src/contracts/engine/DvtPostgresRunBindings.v1.ts
  - packages/@dvt/contracts/src/contracts/engine/RunExecutionContext.v1.ts
  - apps/api/src/application/services/postgres/postgresRunSelection.ts
  - apps/api/src/application/services/postgres/DvtPostgresRunExecutionContextPreparer.ts
  - packages/@dvt/temporal-dvt-postgres-plugin/src/DvtPostgresStepActivity.ts
  - packages/@dvt/temporal-dvt-postgres-plugin/src/DvtPostgresPluginRunner.ts
evidence:
  tests:
    - pnpm --dir packages/@dvt/contracts test dvt-postgres-run-context.contract.test.ts
    - pnpm --dir apps/api test:unit postgresRunSelection.test.ts RunExecutionContextBindingUseCase.dvt.test.ts dvtSinkRunContext.test.ts
    - pnpm --dir packages/@dvt/temporal-dvt-postgres-plugin test
    - pnpm --dir apps/temporal-worker test dvtPostgres.service.integration.test.ts temporalWorkerDvtPostgresProfile.test.ts
    - pnpm --dir apps/web test:unit:run canvasPlanAction.dvtProtectedPreview.test.ts
    - pnpm validate:contracts
---

# Step-bound PostgreSQL Run publications

[Decision for #3207](https://github.com/dunay2/dvt/issues/3207#issuecomment-7992253561).
ADR-0064 keeps a single semantic document per workload. ADR-0066 keeps one
transaction per destination. StartRun now binds one to three independent
publications in one immutable context. Each attempt token covers the sorted
set, the Run, the plan reference and the step. The worker checks the selected
workload digest and the complete token set before reading the SQL artifact.

## Acceptance boundary

- API tests verify one context write and one dispatch
  for three steps in a different selection order. An unmanaged final target
  yields zero writes and zero dispatches. Selection, scope, connection, revision,
  distinct targets and independence are checked before observing predecessors.
- Activity tests reorder a table and a Sink and exercise missing, extra, altered
  and exchanged bindings. A receipt with a different token or table fails.
- The worker service test uses a running Temporal server and isolated PostgreSQL
  with `DVT_PG_INTEGRATION=1`, `DVT_PG_URL` and `DVT_HET1_TEMPORAL_ADDRESS`.
  It publishes a single result and reads back order 7 with status `ready`.
  Three publications through the protected Flow selector and recovery after a
  worker loss require separate end-to-end evidence under #4357.

## Cutover

Stop admission and drain active attempts before replacing both API and worker.
All new Runs use `dvt-postgres-run.v1`, even for one table. Reject an unversioned
context and create a fresh preview and Run. Do not convert existing tokens.
ExecutionPlanV1 and the Planner port are unchanged. See the
[publication risk](../risk-register/run-publication-set-20261223.md).
