---
title: Recover bounded PostgreSQL samples for a failed dbt data test
status: draft
date: 2026-12-20
owners:
  - API
  - Web
  - '@dvt/temporal-dbt-plugin'
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/dbt-project/DbtTestFailureSample.v1.ts
  - packages/@dvt/contracts/src/contracts/engine/RunExecutionContext.v1.ts
  - packages/@dvt/temporal-dbt-plugin/src/diagnostics/dbtFailureSample.ts
  - packages/@dvt/temporal-dbt-plugin/src/diagnostics/dbtAttemptEvidence.ts
  - apps/temporal-worker/src/runtime/dbtFailureSample.ts
  - apps/temporal-worker/src/runtime/dbtFailureTable.ts
  - apps/api/src/application/services/dbt/DbtRunExecutionContextPreparer.ts
  - apps/api/src/application/services/readDbtTestFailureSample.ts
  - apps/api/src/entrypoints/http/readDbtStepEvidenceRoute.ts
  - apps/web/src/app/views/runs/DbtFailureSample.tsx
  - apps/web/cypress/e2e/dbt/dbt-test-diagnostics-live.cy.ts
evidence:
  tests:
    - pnpm --filter @dvt/contracts test
    - pnpm --filter @dvt/contracts schema:verify
    - pnpm validate:contracts
    - pnpm golden:validate
    - pnpm --filter @dvt/temporal-dbt-plugin exec vitest run --config vitest.config.ts
    - pnpm --filter dvt-temporal-worker exec vitest run --config vitest.config.ts test/runtime/dbtDiagnosticPublisher.test.ts
    - pnpm --filter dvt-temporal-worker exec vitest run --config vitest.config.ts test/runtime/dbtFailureSample.integration.test.ts
    - pnpm --filter dvt-api test:unit test/application/services/readDbtStepEvidence.test.ts test/entrypoints/http/getRunEventsRoute.test.ts test/entrypoints/http/registerProtectedRuntimeRoutes.test.ts test/entrypoints/http/protectedRuntimeRouteDependencies.test.ts test/modules/resolveContentAddressedArtifactRuntime.test.ts test/application/services/readDbtTestFailureSample.test.ts test/application/services/RunExecutionContextBindingUseCase.test.ts
    - pnpm --filter @dvt/web test:unit:run src/app/services/runs src/app/views/runs src/app/services/composition/appServices.test.ts
    - pnpm --filter @dvt/web test:presentation:run src/app/views/RunsView.test.tsx src/app/views/runs src/app/queries/runEventFeedQuery.test.tsx
    - node scripts/run-selected-closure-live-proof.cjs --spec apps/web/cypress/e2e/dbt/dbt-test-diagnostics-live.cy.ts
---

# Read the rows associated with a failed test

[Design and responsibility review](https://github.com/dunay2/dvt/issues/4313#issuecomment-7888571756)
and [test ownership](https://github.com/dunay2/dvt/issues/4313#issuecomment-7888863327)
extend the [existing diagnostic](ED-20261220-dbt-step-diagnostics.md).
ADR-0003 and ADR-0060 keep the terminal event and versioned project as
authorities for the attempt and test definition.

## Boundary

The project [opts in by column](../architecture/components/web/graph/dbt-project-import-and-source-authority-component.md#historical-test-rows).
The plugin checks the selected failed test, its native invocation and
the database, schema and relation named by both native artifacts. The
worker checks the current invocation marker under a read-only table lock.
It projects up to eight typed fields and probes one extra row to bound
the sample at ten rows. The artifact has its own digest and size bound.
The log endpoint redacts the private reference. The second query checks
both current permissions, the same principal, workspace and attempt, and
the original connection identifier, database and credential alias.

The opt-in fields are optional for historical receipts and existing
runs. Deploy the readers before enabling capture on workers. A stale
reader can refuse newer diagnostics. Disable sample collection by removing
the opt-in in the project or reverting the worker while retaining compatible
readers. There is no change to the terminal event or Run outcome.

## Proof

- The original implementation returned no rows even with eleven native
  failures stored. The PostgreSQL worker suite checks truncation, exact
  decimals, dates, nulls and booleans. It refuses a later invocation,
  a view or incompatible columns. It uses a disposable database with
  `DVT_PG_INTEGRATION=1`.
- API and presentation tests exercise an independent denial, stale
  identities, closed dialogs, scope switches and missing artifacts. The
  protected route takes a Run and sequence only within the environment.
- The Chrome proof runs a negative amount through dbt, reloads the
  terminal event, corrects the model, then reopens the original failed
  attempt. Each explicit request checks the original order and amount
  even after the correction replaces the dbt audit table.
- The contract golden suite reports five successes. Its existing
  deprecated retry case remains excluded under #10.
