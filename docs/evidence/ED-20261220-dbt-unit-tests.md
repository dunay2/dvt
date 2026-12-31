---
title: Run explicitly selected native dbt unit tests without publishing their models
status: draft
date: 2026-12-20
owners:
  - API
  - Web
  - '@dvt/temporal-dbt-plugin'
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/planner/DbtProjectGraphProjection.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/DbtFileExecutionGraph.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/DbtStepSelector.v1.ts
  - apps/api/src/infrastructure/dbt/dbtManifestProjection.ts
  - apps/api/src/application/services/dbt/dbtUnitTestTargets.ts
  - apps/api/src/application/services/dbt/DbtPreviewCompilationGate.ts
  - packages/@dvt/temporal-dbt-plugin/src/DbtCliPluginRunner.ts
  - packages/@dvt/temporal-dbt-plugin/src/dbtRunResult.ts
  - apps/web/src/app/views/canvas/dbtExecutionTargetWorkbenchContribution.tsx
  - apps/web/src/app/views/runs/DbtEvidenceReport.tsx
  - apps/web/cypress/e2e/dbt/dbt-unit-tests-live.cy.ts
evidence:
  tests:
    - pnpm --filter @dvt/contracts test
    - pnpm --filter @dvt/contracts exec vitest run test/dbt-project-file-projection.contract.test.ts test/dbt-step-selector.contract.test.ts
    - pnpm --filter @dvt/contracts schema:verify
    - pnpm validate:contracts
    - pnpm golden:validate
    - pnpm --filter @dvt/temporal-dbt-plugin exec vitest run --config vitest.config.ts
    - pnpm --filter dvt-api test:unit test/infrastructure/dbt/dbtManifestProjection.test.ts test/application/services/dbt/DbtPreviewCompilationGate.test.ts test/application/services/dbt/dbtCompiledStepSelectors.test.ts test/application/analyzeSelectedDbtModelQuery.test.ts test/application/selectedDbtModelExecutionSql.test.ts test/application/services/RunExecutionContextBindingUseCase.test.ts test/application/services/dbtPreviewParameterAdmission.test.ts test/application/services/resolveAuthorizedExecutableSubgraph.test.ts test/entrypoints/http/dbtProjectGraphRoutes.test.ts
    - pnpm --filter @dvt/web test:unit:run src/app/views/canvas/dbtProjectFileExecutionStrategy.test.ts src/app/views/canvas/dbtProjectFileProjection.test.ts src/app/views/runs src/app/views/canvas/dbtProjectFileProjection.architecture.test.ts src/app/views/canvas/canvasPlanAction.dbtProjectFiles.test.ts
    - pnpm --filter @dvt/web test:presentation:run src/app/views/canvas/dbtExecutionTargetWorkbenchContribution.test.tsx src/app/views/runs
    - node scripts/run-selected-closure-live-proof.cjs --spec apps/web/cypress/e2e/dbt/dbt-unit-tests-live.cy.ts
---

# Select a native dbt unit test

[Design and responsibility review](https://github.com/dunay2/dvt/issues/4313#issuecomment-7889098523)
follows ADR-0060 and ADR-0003. The [file projection](../architecture/components/web/graph/dbt-project-import-and-source-authority-component.md)
uses the manifest to identify the YAML and the model it exercises.
A model-only graph retains its original behavior. A project with unit
tests needs readers that recognize the additional resource type before
the projection includes it. Release the worker and readers before the
producer. For rollback, suspend new unit selections and retain readers
until admitted attempts finish.

## Isolation

The lineage graph keeps the test target. Planning schedules an explicit
test without a write to its model. Native compilation must still find
the matching SQL and YAML. The worker verifies the exact selector and
reads the matching test status and failure count. Counts describe the
inputs and expected rows without exposing their values. Unit failures
have no warehouse audit sample.

## Proof

- Contract, API and worker tests reject a mismatched model, forged
  selector and unrelated native results. An absent unit list remains
  compatible with older manifests.
- The Chrome proof uses the real API, Temporal, dbt Core on PostgreSQL
  and the authorized SQL worksheet. A factor of ten fails one assertion.
  A factor of a hundred passes twice with distinct Run identifiers.
  Each result carries two comparison rows, event logs and duration.
  The original receipt reopens in Spanish with the same evidence as in
  English. A warehouse read before and after each Run finds no table
  for the model under test.
- The golden suite retains the pre-existing deprecated retry exclusion
  under #10.
