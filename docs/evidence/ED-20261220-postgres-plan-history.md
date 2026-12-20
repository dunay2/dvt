---
title: Recover exact PostgreSQL target plans after reloading a Canvas model
status: draft
date: 2026-12-20
owners:
  - API
  - Web
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/canvas/CanvasPostgresPlanEvidence.v1.ts
  - apps/api/src/application/services/resolveCanvasPostgresTarget.ts
  - apps/api/src/application/services/canvasPostgresPlanEvidence.ts
  - apps/api/src/infrastructure/postgres/PostgresCanvasPlanStore.ts
  - apps/api/src/entrypoints/http/canvasPostgresPlanRoutes.ts
  - apps/web/src/app/views/canvas/useCanvasPlanHistory.ts
  - apps/web/src/app/views/canvas/CanvasSqlPlanComparison.tsx
  - apps/web/cypress/e2e/canvas/canvas-dvt-join-preview-live.cy.ts
evidence:
  tests:
    - pnpm --filter @dvt/contracts test
    - pnpm --filter @dvt/contracts schema:verify
    - pnpm validate:contracts
    - pnpm golden:validate
    - pnpm --filter dvt-api test:unit test/application/services/validatePostgresTransformSqlUseCase.test.ts test/application/services/projectCanvasSqlPresentation.test.ts test/application/services/projectCanvasTransformSqlQuery.test.ts test/entrypoints/http/canvasTransformSqlRoutes.test.ts test/infrastructure/warehouseSourceImport/WorkspacePostgresTransformSqlValidator.test.ts test/application/services/canvasPostgresPlanEvidence.test.ts test/entrypoints/http/canvasPostgresPlanRoutes.test.ts
    - pnpm --filter dvt-api test:integration:ci test/integration/sqlReadProof/planEvidence.test.ts test/integration/sqlReadProof/presentation.test.ts
    - pnpm --filter @dvt/web test:unit:run src/app/services/canvas/canvasTransformSql.api.test.ts src/app/views/canvas/canvasDvtSubstraitOutputProjection.test.ts src/app/services/canvas/canvasPostgresPlan.api.test.ts
    - pnpm --filter @dvt/web test:presentation:run src/app/views/canvas/CanvasModelSqlOutput.test.tsx src/app/views/canvas/CanvasSqlPresentationResult.test.tsx src/app/views/canvas/DvtTransformOutputView.test.tsx src/app/views/canvas/CanvasSqlPlanComparison.test.tsx
    - node scripts/run-selected-closure-live-proof.cjs --spec apps/web/cypress/e2e/canvas/canvas-dvt-join-preview-live.cy.ts
---

# Durable PostgreSQL target plans

[GH-3116](https://github.com/dunay2/dvt/issues/3116#issuecomment-7886389138)
extends the [data access contract](../contracts/data-access-modes.md#target-plan-receipts)
under ADR-0064. `RecordCanvasPostgresPlan` accepts a saved selection and
fingerprints. The protected projection and simplification services derive
the actual statements. `ListCanvasPostgresPlans` authenticates and rebinds
each read. An authorized inspection can also record the original alone.

## Native proof

The PostgreSQL integration recovered both kinds of observation through a new
service and store without repeating native planning. Concurrent commands
returned the same stored receipt. The test excluded another environment,
rejected a reused request on a different target, verified the newest 20
observations and rejected a corrupt digest. The provider adapter removes
filters and restricts names to safe identifiers in the authorized source list.

Chrome imported a three-source JOIN, compared its two estimated plans, reloaded
Raven and recovered the first UUID without another POST. Refresh created a
different UUID, and selecting the earlier observation left the write count
unchanged. No Run started in this case. Separate publication cases still
passed. The contract golden suite reports five successes and its existing
deprecated retry case awaiting issue 10.

## Operations

Start the API with normal protected-runtime migrations to create the
append-only application table and its scoped index. No warehouse objects are
created. Reverting the client and API leaves the table unused and preserves
the existing transient comparison query. A receipt describes planning at its
recorded time. Statistics and settings can change before the next observation.
