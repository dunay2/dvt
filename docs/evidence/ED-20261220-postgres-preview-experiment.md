---
title: Measure two immutable PostgreSQL previews for one Canvas JOIN
status: draft
date: 2026-12-20
owners:
  - API
  - Web
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/canvas/CanvasPostgresExperiment.v1.ts
  - packages/@dvt/postgres-projection/src/postgresJoinVariant.ts
  - apps/api/src/application/services/canvasPostgresExperiment.ts
  - apps/api/src/application/services/postgresExperiment/journal.ts
  - apps/api/src/application/services/postgresExperiment/statistics.ts
  - apps/api/src/infrastructure/postgres/experiment/PostgresCanvasExperimentStore.ts
  - apps/api/src/infrastructure/postgres/experiment/PostgresExperimentProbe.ts
  - apps/api/src/infrastructure/postgres/experiment/PreviewArtifactRepository.ts
  - apps/api/src/entrypoints/http/canvasPostgresExperimentRoutes.ts
  - apps/web/src/app/views/canvas/experiment/ExperimentReport.tsx
  - apps/web/cypress/e2e/canvas/canvas-postgres-experiment-live.cy.ts
evidence:
  tests:
    - pnpm --filter @dvt/contracts test
    - pnpm --filter @dvt/contracts schema:verify
    - pnpm validate:contracts
    - pnpm golden:validate
    - pnpm --filter @dvt/postgres-projection test
    - pnpm exec vitest run packages/@dvt/postgres-projection/test/postgresJoinVariant.test.ts packages/@dvt/postgres-projection/test/modelSqlSource.joins.test.ts
    - pnpm --filter dvt-api test:unit test/application/services/validatePostgresTransformSqlUseCase.test.ts test/application/services/projectCanvasSqlPresentation.test.ts test/application/services/projectCanvasTransformSqlQuery.test.ts test/entrypoints/http/canvasTransformSqlRoutes.test.ts test/infrastructure/warehouseSourceImport/WorkspacePostgresTransformSqlValidator.test.ts test/application/services/canvasPostgresPlanEvidence.test.ts test/entrypoints/http/canvasPostgresPlanRoutes.test.ts test/application/services/canvasPostgresExperiment.test.ts test/application/services/postgresExperimentStatistics.test.ts test/entrypoints/http/canvasPostgresExperimentRoutes.test.ts test/entrypoints/http/protectedRuntimeRouteDependencies.test.ts test/entrypoints/http/registerProtectedRuntimeRoutes.test.ts test/infrastructure/postgres/PostgresCanvasTransformDataSampleProbe.test.ts test/entrypoints/http/canvasTransformDataSampleRoutes.test.ts test/modules/resolveContentAddressedArtifactRuntime.test.ts
    - pnpm --filter dvt-api test:integration:ci test/integration/sqlReadProof/
    - pnpm --filter dvt-api test:integration:ci test/integration/sqlReadProof/experiment.test.ts
    - pnpm --filter @dvt/web test:unit:run src/app/services/canvas/canvasTransformSql.api.test.ts src/app/views/canvas/canvasDvtSubstraitOutputProjection.test.ts src/app/services/canvas/canvasPostgresPlan.api.test.ts src/app/services/canvas/canvasPostgresExperiment.api.test.ts
    - pnpm --filter @dvt/web test:presentation:run src/app/views/canvas/CanvasModelSqlOutput.test.tsx src/app/views/canvas/CanvasSqlPresentationResult.test.tsx src/app/views/canvas/DvtTransformOutputView.test.tsx src/app/views/canvas/CanvasSqlPlanComparison.test.tsx src/app/views/canvas/experiment/CanvasPostgresExperiment.test.tsx
    - node scripts/run-selected-closure-live-proof.cjs --spec apps/web/cypress/e2e/canvas/canvas-postgres-experiment-live.cy.ts
---

# Measured PostgreSQL previews

[GH-4045](https://github.com/dunay2/dvt/issues/4045#issuecomment-7886829365)
uses `MeasureCanvasPostgresVariants` and `ListCanvasPostgresExperiments`
under the [data access contract](../contracts/data-access-modes.md#explicit-postgresql-preview-experiments)
and ADR-0064. The inspector supplies the saved model identity. The API
recreates both PostgreSQL projections, preserves output identity and verifies
the immutable document, SQL and bounded statement artifacts before replay.

## Evidence

- A disposable PostgreSQL database included repeated and null keys and unmatched
  clients. The ordered LEFT JOIN returned seven rows. Equivalence covered column
  types, names, multiplicity and order before either instrumented statement.
  Concurrent requests admitted one campaign with ten attempts. A fresh service
  recovered those attempts, including the first warm-up pair.
- The volume test retained the estimate at 15 input rows from histories at 10
  and 20, excluded a different page limit and matched the subsequent observation
  without changing the historical estimate. Four matched pairs per volume are
  needed. The interquartile range represents sample dispersion.
- A locked input reached the real statement timeout. Terminating only the
  isolated measurement connection after the first attempt preserved its success
  and a failed second attempt. Replay did not contact the warehouse again.
  Other tests cover wrong scope, stale authorization, damaged or missing
  artifacts, invalid digests and unavailable persistence.
- Chrome imported the compiled model in a protected project and read empty
  history before the first command. Both exact statements, plan hashes, request
  ID and all ten attempts survived reload. One POST, zero Run starts. The
  selected target volume had insufficient evidence. No model was applied.
- Contract golden validation passed five paths. Its deprecated retry path
  remains skipped by the existing suite pending issue 10.

## Operations

Start protected storage with the additive application migration and a configured
artifact store. The client never submits arbitrary SQL. Both statements use one
read-only snapshot under the current metadata, graph and SQL grants. A lost
reply can only replay the same intent. A failed journal write stops measurement.
A partial receipt preserves its known prefix. Rollback removes the client and
command surface while retaining stored evidence. No target relation is created.

The measurements apply to the bounded, instrumented page. Estimated plans remain
in [GH-3116](ED-20261220-postgres-plan-history.md). Publication and planner
prediction use independent contracts.
