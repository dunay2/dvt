---
title: Read the public columns of an opaque PostgreSQL view
status: draft
date: 2026-12-22
owners:
  - API
  - Web
  - Adapters
  - '@dvt/contracts'
arc_level: ARC-2
breaking: true
code_refs:
  - apps/api/src/application/services/projectCanvasSqlPresentation.ts
  - apps/api/src/application/services/admitPostgresSqlPresentationViews.ts
  - apps/api/src/application/ports/postgresSqlPresentationEvidence.ts
  - apps/api/src/infrastructure/warehouseSourceImport/postgresSqlPresentationCatalog.ts
  - packages/@dvt/postgres-projection/src/sqlPresentation/simplify.ts
  - packages/@dvt/postgres-projection/src/sqlPresentation/admission.ts
  - apps/api/test/application/services/projectCanvasSqlPresentation.test.ts
  - apps/api/test/application/services/admitPostgresSqlPresentationViews.test.ts
  - apps/api/test/integration/sqlReadProof/presentation.test.ts
  - packages/@dvt/contracts/src/contracts/canvas/TransformSqlProjection.v1.ts
  - apps/web/src/app/views/canvas/CanvasSqlPresentationResult.tsx
  - apps/web/src/app/views/canvas/CanvasSqlPresentationResult.test.tsx
  - apps/web/src/app/services/canvas/canvasTransformSql.api.ts
  - packages/@dvt/contracts/test/canvas/TransformSqlProjection.v1.test.ts
  - packages/@dvt/postgres-projection/test/sqlSimplificationRules.test.ts
  - apps/web/src/app/services/canvas/canvasTransformSql.api.test.ts
  - apps/api/test/integration/sqlReadProof/viewProjection.test.ts
evidence:
  tests:
    - pnpm --filter @dvt/contracts build
    - pnpm --filter @dvt/contracts test --maxWorkers=3
    - pnpm --filter @dvt/contracts typecheck
    - pnpm --filter @dvt/contracts schema:verify
    - pnpm validate:contracts
    - pnpm golden:validate
    - node scripts/compare-hashes.cjs
    - pnpm --filter @dvt/postgres-projection typecheck
    - pnpm exec vitest run packages/@dvt/postgres-projection/test --maxWorkers=3
    - pnpm --filter @dvt/postgres-projection build
    - pnpm --dir apps/api test:unit projectCanvasSqlPresentation.test.ts admitPostgresSqlPresentationViews.test.ts projectCanvasTransformSqlQuery PostgresSqlPresentationEvidenceReader collectPostgresSqlPresentationRelations resolveCanvasPostgresTarget --maxWorkers=2
    - pnpm --dir apps/api test:integration:ci test/integration/sqlReadProof --maxWorkers=2
    - pnpm --dir apps/api test:integration:ci test/integration/sqlReadProof/modelSqlSource.test.ts --maxWorkers=1 -t 'preserves fractional values through multiplication, grouped SUM, LAG and running SUM'
    - pnpm --dir apps/api test:integration:ci test/integration/sqlReadProof/viewProjection.test.ts test/integration/sqlReadProof/presentation.test.ts --maxWorkers=1
    - pnpm --dir apps/api typecheck
    - pnpm --dir apps/api lint
    - pnpm --dir apps/web exec vitest run --config vitest.unit.config.ts canvasTransformSql.api.test.ts
    - pnpm --dir apps/web test:presentation:run CanvasSqlPresentationResult.test.tsx CanvasSqlPlanComparison.test.tsx DvtTransformOutputView.test.tsx CanvasModelSqlOutput.test.tsx
    - pnpm --dir apps/web typecheck
    - pnpm --dir apps/web lint
    - pnpm --dir apps/web test:e2e:native --spec cypress/e2e/canvas/canvas-relational-workbench-output-code.cy.ts
---

# Read the public columns of an opaque PostgreSQL view

## Boundary

[Issue #4510](https://github.com/dunay2/dvt/issues/4510) continues the
[direct read](https://github.com/dunay2/dvt/issues/4506) through
`ProjectCanvasTransformSql` and `SimplifyPostgresSqlPresentation`. ADR-0064,
ADR-0069, the [access contract](../contracts/data-access-modes.md) and the
[projection rules](../architecture/components/adapters/postgres-sql-presentation.md#direct-columns-of-an-opaque-view)
govern the result. See the [design](https://github.com/dunay2/dvt/issues/4510#issuecomment-7961781179) and
[materialized output case](https://github.com/dunay2/dvt/issues/4510#issuecomment-7962456103).

`view_projection` is a new response discriminator. Deploy the strict Web
consumer and API together. Roll back the pair together. No stored model,
database migration, public route or permission changes. The original SQL
and its execution identity stay intact. The status has no paired plan or
readable SQL digest and cannot supply an experiment variant.

## Verification

- The compiler admits a single bound column path with one-to-one wrappers.
  It preserves renamed and reordered fields and existing final materializer
  conversions. Tests reject a missing field, dropped or repeated references,
  joins, predicates, nested casts and missing scalar evidence.
- A disposable PostgreSQL database covers a CTE, nested views, cycles, a
  security barrier, a materialized 18-field read, duplicates and nulls.
  Both direct and fused results avoid native preflight. Compare requests
  still require the complete definition proof.
- On PostgreSQL 16.12 the original 18-column wrapper over
  `demo_sales_stage.staged_sales_lines` became the same single SELECT as
  the direct read. Both returned 72 rows, with equal ordered names, type
  OIDs and modifiers. Bidirectional `EXCEPT ALL` returned zero differences
  in a read-only transaction that was rolled back.
- [Browser verification](https://github.com/dunay2/dvt/issues/4510#issuecomment-7962606005) covers the actual Flow
  card and semantic editor. Reopening the input, regenerating SQL, selecting
  the final output and returning to Flow preserved the direct result. The
  449 visible SQL characters matched, including four numeric casts and the
  text day key. The controlled Cypress scenario independently covers the
  ordinary variant selector and keyboard navigation.
- Of 619 integration tests, 618 passed together. One fractional-window
  case exceeded the five-second timeout and passed alone under that same
  limit. The final targeted view and presentation run passed all 25 tests,
  including the added materializer case. Contract hash verification checked
  five baselines. Its existing unimplemented retry baseline is skipped by
  the comparison script.

## Risk

The [readable SQL risk](../risk-register/readable-model-sql-20261116.md)
tracks incomplete evidence and the difference between displaying a query
and admitting a native plan. Keep the approved metadata snapshot, permission
checks and complete-candidate guards in force. No execution performance
claim follows from the reduced SQL text.
