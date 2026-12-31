---
title: Execute explicit native dbt commands from an authorized Flow
status: draft
date: 2026-12-20
owners:
  - API
  - Web
  - '@dvt/temporal-dbt-plugin'
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/planner/DbtFileOperation.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/DbtFileExecutionGraph.v1.ts
  - packages/@dvt/contracts/src/contracts/dbt-project/DbtStepEvidence.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/DbtFileResourceSelector.v1.ts
  - apps/api/src/application/services/dbt/resolveDbtProjectPreviewSelection.ts
  - apps/api/src/application/services/resolveAuthorizedPreviewSelection.ts
  - apps/api/src/application/services/dbt/dbtFreshnessTarget.ts
  - apps/api/src/application/services/dbt/dbtRunParameterBinding.ts
  - packages/@dvt/temporal-dbt-plugin/src/dbtCliArguments.ts
  - packages/@dvt/temporal-dbt-plugin/src/dbtCommandReceipt.ts
  - packages/@dvt/temporal-dbt-plugin/src/dbtCatalog.ts
  - apps/web/src/app/views/canvas/useDbtFileCommand.ts
  - apps/web/src/app/views/canvas/DbtFileCommandBar.tsx
  - apps/web/src/app/views/runs/DbtResourceEvidence.tsx
  - apps/web/cypress/e2e/dbt/dbt-native-commands-live.cy.ts
evidence:
  tests:
    - pnpm --filter @dvt/contracts exec vitest run
    - pnpm --filter @dvt/contracts exec vitest run test/dbt-project-file-projection.contract.test.ts test/step-registry.test.ts test/dbt-step-selector.contract.test.ts
    - pnpm --filter @dvt/contracts schema:verify
    - pnpm validate:contracts
    - pnpm golden:validate
    - pnpm --filter @dvt/temporal-dbt-plugin exec vitest run --config vitest.config.ts
    - pnpm --filter @dvt/adapter-temporal exec vitest run test/activities.test.ts
    - pnpm --filter dvt-api test:unit test/infrastructure/dbt/dbtManifestProjection.test.ts test/application/services/dbt/DbtPreviewCompilationGate.test.ts test/application/services/dbt/dbtCompiledStepSelectors.test.ts test/application/analyzeSelectedDbtModelQuery.test.ts test/application/selectedDbtModelExecutionSql.test.ts test/application/services/RunExecutionContextBindingUseCase.test.ts test/application/services/dbtPreviewParameterAdmission.test.ts test/application/services/resolveAuthorizedExecutableSubgraph.test.ts test/entrypoints/http/dbtProjectGraphRoutes.test.ts test/application/services/resolveAuthorizedPreviewSelection.fileAdmission.test.ts test/application/services/dbtPlanExecutionBinding.test.ts test/application/services/resolveAuthorizedPreviewSelection.test.ts
    - pnpm --filter dvt-api test:unit test/application/services/dbt/DbtPreviewCompilationGate.test.ts test/application/services/resolveAuthorizedPreviewSelection.fileAdmission.test.ts test/application/services/resolveAuthorizedPreviewSelection.test.ts
    - pnpm --filter @dvt/web test:unit:run src/app/views/canvas/dbtProjectFileExecutionStrategy.test.ts src/app/views/canvas/dbtProjectFileProjection.test.ts src/app/views/runs src/app/views/canvas/dbtProjectFileProjection.architecture.test.ts src/app/views/canvas/canvasPlanAction.dbtProjectFiles.test.ts src/app/views/canvas/canvasPlanReadiness.dbt.test.ts
    - pnpm --filter @dvt/web test:presentation:run src/app/views/canvas/dbtExecutionTargetWorkbenchContribution.test.tsx src/app/views/runs src/app/views/canvas/DbtProjectFileStatus.test.tsx src/app/views/canvas/DbtFileCommandBar.test.tsx src/app/components/PlanPreviewModal.test.tsx
    - node scripts/run-selected-closure-live-proof.cjs --spec apps/web/cypress/e2e/dbt/dbt-native-commands-live.cy.ts
---

# Run a native dbt command on a selected resource

[The decision for #4313](https://github.com/dunay2/dvt/issues/4313#issuecomment-7889510452)
applies ADR-0060 and ADR-0003 at the [file-backed Flow boundary](../architecture/components/web/graph/dbt-project-import-and-source-authority-component.md).
An explicit command carries one root and its name. The API reconstructs
the permitted graph, compiles the revision, and binds each resource to
an exact selector. Existing selection and execution remain the default.

| Command          | How to check the result                                                                                                                                                                                                           |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build            | Select the report. Check that the view runs first and a failing cast prevents publication. After correction compare the three amounts with the control SQL and verify that the unrelated table stays absent.                      |
| Source freshness | Select an alias with the physical report as its identifier. Check the maximum loaded time, check time and age when the timestamp is three days old. Refresh the input and compare two passing checks with the historical failure. |
| Generate docs    | Select the report before it exists. A successful native exit cannot certify a missing relation. After publication check three columns, their types and the description counts in the Run.                                         |

## Compatibility and controls

Ship the readers, registry and worker before enabling new selections.
Old requests omit the operation. Legacy projections omit the additional
freshness flag. To roll back, stop accepting the three operations while
keeping the evidence reader and worker for already admitted attempts.
Existing file selectors, single-test diagnostics and data-test samples
continue to use their native receipts.

A generic graph cannot request these file operations. A changed file,
physical identity, environment, operation, step set or invocation
digest invalidates admission. The worker only accepts the matching
resource in fresh native artifacts for that invocation. Raw descriptions,
warehouse messages and CLI output stay outside the receipt.

## Observed results

The protected Chrome proof ran for 11 minutes 30 seconds with a
disposable PostgreSQL database, the real API, Temporal and dbt Core.
The trace contains nine plan previews and nine Run submissions.
Each command had two successes and one deliberately provoked failure.
All nine finished as expected. The 33 SQL checks include checks
before execution and after recovery. The twelve step receipts and
the extra read of the expired observation account for thirteen
evidence requests. Reopening the older failure after the second
successful freshness check returned identical evidence.

A prior trial returned 422 when admission dropped the physical
source identity. Both sides of the compilation check now request
that identity. Contract and API suites cover substituted bindings
and unauthorized selection. The golden suite passes its five active
paths with the existing deprecated retry exclusion under #10.
