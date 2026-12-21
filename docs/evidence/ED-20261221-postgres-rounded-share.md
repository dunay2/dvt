---
title: Guarded PostgreSQL shares with exact decimal factors
status: draft
date: 2026-12-21
owners:
  - API
  - '@dvt/contracts'
  - '@dvt/substrait-analysis'
  - '@dvt/postgres-projection'
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/planner/DvtSubstraitPostgresNumeric.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/DvtSubstraitStandardGroups.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/DvtSubstraitBoundedExtension.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/DvtSubstraitCapabilityCatalog.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/DvtSubstraitCapabilityCatalogSchema.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/DvtSubstraitStandardSelection.v1.ts
  - packages/@dvt/substrait-analysis/src/decimalLiteral.ts
  - packages/@dvt/substrait-analysis/src/schemaLiteral.ts
  - packages/@dvt/postgres-projection/src/substrait-profile/windowFrame.ts
  - packages/@dvt/postgres-projection/src/substrait-profile/roundedRatio.ts
  - packages/@dvt/postgres-projection/src/substrait-profile/roundedOutput.ts
  - packages/@dvt/postgres-projection/src/sqlSource/windowAggregates.ts
  - packages/@dvt/postgres-projection/src/sqlSource/comparisonOperands.ts
  - packages/@dvt/postgres-projection/src/sqlSource/nullIfTarget.ts
  - packages/@dvt/postgres-projection/src/sqlSource/roundedRatio.ts
  - packages/@dvt/postgres-projection/src/relationalSql/roundedRatio.ts
  - packages/@dvt/postgres-projection/src/relationalSql/scalars.ts
  - packages/@dvt/postgres-projection/src/relationalSql/scalarBindings.ts
  - packages/@dvt/postgres-projection/test/modelSqlSource.share.test.ts
  - packages/@dvt/substrait-analysis/test/decimalLiteral.test.ts
  - packages/@dvt/contracts/test/dvt-substrait-standard-invocations.contract.test.ts
  - apps/api/test/integration/sqlReadProof/modelSqlSource.analytics.ts
  - apps/api/test/integration/sqlReadProof/modelSqlSource.analytics.proof.ts
  - apps/api/test/integration/sqlReadProof/modelSqlSource.test.ts
evidence:
  tests:
    - pnpm --filter @dvt/contracts build
    - pnpm --filter @dvt/contracts typecheck
    - pnpm --filter @dvt/contracts test
    - pnpm --filter @dvt/contracts schema:verify
    - pnpm validate:contracts
    - pnpm golden:validate
    - pnpm --filter @dvt/contracts test test/dvt-substrait-postgres-numeric.contract.test.ts test/dvt-substrait-capability-admission.contract.test.ts test/dvt-substrait-capability-catalog.contract.test.ts test/dvt-substrait-admission-types.contract.test.ts test/dvt-substrait-standard-invocations.contract.test.ts
    - pnpm --filter @dvt/substrait-analysis build
    - pnpm --filter @dvt/postgres-projection build
    - pnpm exec vitest run packages/@dvt/postgres-projection/test
    - pnpm --filter dvt-api test:integration:ci test/integration/sqlReadProof/modelSqlSource.test.ts
    - pnpm exec vitest run packages/@dvt/substrait-analysis/test
    - pnpm --filter @dvt/postgres-projection typecheck
    - pnpm --filter @dvt/substrait-analysis typecheck
    - pnpm --filter dvt-api typecheck
    - pnpm --filter dvt-api test:unit test/application/services/canvasModelSqlRetainedReads.test.ts test/application/services/proposeWorksheetCanvasModel.test.ts test/application/services/previewCanvasTransformRows test/application/services/resolveCanvasTransformProjection test/application/services/dvtPostgres test/application/services/resolveDvtTerminal test/application/services/compileCanvasModelSql test/application/services/canvasLiteralModelConnection test/application/services/resolveAuthorizedExecutableSubgraph
    - pnpm --filter @dvt/web typecheck
    - pnpm --filter @dvt/web test:unit:run src/app/views/canvas/canvasMeasureFunctions src/app/views/canvas/canvasNodePresentationProjection src/app/views/canvas/canvasRelationalOperationPresentation src/app/views/canvas/canvasSelectedRelationWindow src/app/views/canvas/canvasDvtJoinTypeAdmission src/app/views/canvas/canvasRelationalOperationChoices.capabilities src/app/views/canvas/modelVersions/modelVersion src/app/views/canvas/canvasDvtSubstraitProjection src/app/views/canvas/canvasRelationAnalysisSession
    - pnpm --filter @dvt/web test:architecture:run
    - pnpm --filter dvt-api lint
    - pnpm --filter dvt-api test:integration:ci test/integration/sqlReadProof/modelSqlSource.test.ts -t 'monthly CTE|guarded share|declared share precision|net_cents. OVER|WITH grouped|WITH shares|NULLIF'
    - pnpm exec vitest run packages/@dvt/postgres-projection/test/modelSqlSource.share.test.ts packages/@dvt/contracts/test/dvt-substrait-capability-catalog.contract.test.ts packages/@dvt/postgres-projection/test/substraitProfileBoundary.test.ts packages/@dvt/postgres-projection/test/modelSqlSource.average.test.ts packages/@dvt/postgres-projection/test/modelSqlSource.windows.test.ts
    - pnpm exec vitest run packages/@dvt/postgres-projection/test/modelSqlSource.share.test.ts
---

# Guarded PostgreSQL shares with exact decimal factors

## Decision

[Q09](https://github.com/dunay2/dvt/issues/4156#issuecomment-7908081710),
[default frames](https://github.com/dunay2/dvt/issues/4155#issuecomment-7908088192)
and [proof boundaries](https://github.com/dunay2/dvt/issues/4156#issuecomment-7908601607)
use ADR-0064, the v0.110.0 profile and the
[Model SQL component](../architecture/components/adapters/postgres-model-sql-source.md).
The worksheet proposal, model compilation and PostgreSQL preview use the
same protected inputs. This adds neither an endpoint nor an execution mode.

The standard NULLIF comparison keeps the left operand type and returns a
nullable value. Ordered implicit frames include peers. Full partitions have
unbounded endpoints. The signed decimal literal uses 16 little-endian bytes
and preserves trailing fractional zeros. The standard decimal divide would
turn a share of 1.0049999 into 1.005000 before rounding to cents. That
intermediate can change the final answer. The bounded PostgreSQL numeric
extension evaluates the product and division before a single ROUND. A type
argument fixes the result scale. Only the completed value crosses the output
boundary. A zero denominator must be guarded explicitly.

## Proof

Use DVT_PG_URL with a PostgreSQL role allowed to create the disposable
fixture database. The native oracle compares the original, emitted and
reopened SQL including multiplicity, guaranteed order, result type, typmod,
nulls and exact values. The scaled share returns 1.00, 1.01 and 1.01 on
the positive side of a tie and the corresponding negatives. Zero and
all-null partitions return null. An oversized result fails with 22003 in
both generated statements. An unordered partition and ordered peers use
separate test cases. Negative tests mutate the divisor, its zero, the frame,
the factor, the signature, provider, options, scale and type witness.

The original 20 statements in the #4153 workbook ran in a local read-only
PostgreSQL 16.12 transaction. Both projected versions matched in all 40
comparisons. The physical recompilation oracle constructs fresh calculated
columns and does not prove identity. A separate exercise called
compilePreparedCanvasSql with retained physical reads, once with the
projected buffer and again with comments and different formatting. All 20
kept the serialized plan and its entire sidecar, with 64 output fields.
That check starts at a prepared context. Browser authorization and persistence
are tracked by #4153.

Initial failures covered the missing SQL shapes, exact decimals and new
catalogue entry. After the changes 551 projection tests, 159 analysis tests,
167 native cases, 114 API tests, 147 web tests and 1427 architecture tests
passed. The focused run of 11 native cases includes two additional assertions
on metadata and overflow. The contract run passed 1203 tests with one
compile-time admission failure. The corrected schema passed type checking
and all 62 targeted tests including that admission test. Schema and contract
checks passed 25 each. Golden passed five with the existing #10 exception.
CodeScene scored 33 files at 10 and returned no grade on six.
See the [rollout risk](../risk-register/postgres-rounded-share-20261221.md).
