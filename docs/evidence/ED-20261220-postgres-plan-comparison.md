---
title: Compare PostgreSQL estimates for two authorized model SQL projections
status: draft
date: 2026-12-20
owners:
  - API
  - Web
  - Adapters
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/canvas/PostgresPlanComparison.v1.ts
  - packages/@dvt/contracts/src/contracts/canvas/TransformSqlProjection.v1.ts
  - packages/@dvt/postgres-projection/src/sqlPresentation/materializedOutput.ts
  - apps/api/src/application/services/projectCanvasSqlPresentation.ts
  - apps/api/src/application/services/validatePostgresTransformSqlUseCase.ts
  - apps/api/src/infrastructure/warehouseSourceImport/postgresPlanObservation.ts
  - apps/web/src/app/views/canvas/CanvasSqlPlanComparison.tsx
  - apps/web/cypress/e2e/canvas/canvas-dvt-join-preview-live.cy.ts
evidence:
  tests:
    - pnpm --filter @dvt/contracts test
    - pnpm --filter @dvt/contracts schema:verify
    - pnpm validate:contracts
    - pnpm golden:validate
    - pnpm exec vitest run packages/@dvt/postgres-projection/test
    - pnpm --filter dvt-api test:integration:ci test/integration/sqlReadProof/presentation.test.ts
    - pnpm --filter @dvt/web test:presentation:run src/app/views/canvas/CanvasModelSqlOutput.test.tsx src/app/views/canvas/CanvasSqlPresentationResult.test.tsx src/app/views/canvas/DvtTransformOutputView.test.tsx
    - node scripts/run-selected-closure-live-proof.cjs --spec apps/web/cypress/e2e/canvas/canvas-dvt-join-preview-live.cy.ts
---

# PostgreSQL plan comparison in the model inspector

[#3116](https://github.com/dunay2/dvt/issues/3116) uses the existing
`ProjectCanvasTransformSql` query and the
[SQL presentation component](../architecture/components/adapters/postgres-sql-presentation.md)
under ADR-0064. The [access contract](../contracts/data-access-modes.md)
governs both projections. Only a complete rewrite from
`SimplifyPostgresSqlPresentation` is eligible. The browser requests comparison
by revision and target. The API derives both statements.

## Native proof

A publishable three-input JOIN originally retained all projection layers.
The generated output included five native text casts. It now keeps the five
conversions on the final columns while reducing the SELECT count. PostgreSQL
checked the result bag in both directions, including duplicate rows, and checked
output names, order, type OIDs and modifiers. An unsafe or nested conversion
continues to retain the complete original. A separate query that would fail on
execution confirms that obtaining estimates does not consume its rows.

The adapter requests two plain `EXPLAIN (FORMAT JSON)` plans in one read-only
repeatable-read transaction. The response carries the scoped connection, time,
server version, page costs, digests and bounded operator trees. It omits raw
provider text. Cancellation, malformed plans and binding mismatches cannot
produce a partial pair. See [risk controls](../risk-register/readable-model-sql-20261116.md).

## Results and boundary

- 1,125 contract tests, 25 schema checks, 24 contract checks and 493 projection
  tests passed. The golden suite passed five cases and reported its existing
  retry skip (#10).
- 43 targeted API tests and 20 disposable PostgreSQL integration cases passed.
  Web passed 14 client tests, 32 presentation tests and 30 architecture tests.
- Chrome passed all three live JOIN cases with PostgreSQL and Temporal. Opening
  the comparison generated no Run. Both roots reported a Nested Loop with three
  estimated rows and total cost 3.21 on that dataset. Escape returned focus to
  the trigger. The other cases verified publication and reopening.

Estimates are contextual. The comparison supplies neither a duration nor a
claim that rewriting improves execution speed. This slice keeps observations
within the inspection session. Durable historical retrieval under #3116 remains
open. There is no change to the executable plan, model storage or publication SQL.
