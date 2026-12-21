---
title: Named PostgreSQL literal inputs and calendar totals
status: draft
date: 2026-12-21
owners:
  - API
  - Web
  - '@dvt/contracts'
  - '@dvt/postgres-projection'
  - '@dvt/substrait-analysis'
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/test/dvtSubstraitLiteralRow.contract.test.ts
  - packages/@dvt/contracts/src/contracts/planner/DvtSubstraitLiteralRow.v1.ts
  - packages/@dvt/substrait-analysis/src/relationInput.ts
  - packages/@dvt/substrait-analysis/src/index.ts
  - packages/@dvt/substrait-analysis/src/producerGraph.ts
  - packages/@dvt/substrait-analysis/src/producerPublication.ts
  - apps/web/src/app/views/canvas/canvasConnectedRelationInputs.ts
  - apps/web/src/app/views/canvas/canvasSubstraitGraphBindings.ts
  - apps/web/src/app/views/canvas/canvasLiteralCtePublication.test.ts
  - apps/api/src/application/services/canvasModelSqlReadInputs.ts
  - packages/@dvt/postgres-projection/src/relationalSql/admission.ts
  - packages/@dvt/postgres-projection/src/relationalSql/modelSource.ts
  - apps/api/test/integration/sqlReadProof/modelSqlSourceEquivalence.fixtures.ts
  - packages/@dvt/postgres-projection/src/sqlSource/cteDeclarations.ts
  - packages/@dvt/postgres-projection/src/sqlSource/cteScope.ts
  - packages/@dvt/postgres-projection/src/sqlSource/cteBindings.ts
  - packages/@dvt/postgres-projection/src/sqlSource/selection.ts
  - packages/@dvt/postgres-projection/src/sqlSource/relations.ts
  - packages/@dvt/postgres-projection/src/sqlSource/literalRow.ts
  - packages/@dvt/postgres-projection/src/sqlSource/compile.ts
  - packages/@dvt/postgres-projection/test/modelSqlSource.ctes.test.ts
  - apps/api/test/application/services/canvasModelSqlRetainedReads.test.ts
  - apps/api/test/application/services/proposeWorksheetCanvasModel.test.ts
  - apps/api/test/integration/sqlReadProof/modelSqlSource.fixtures.ts
  - apps/web/cypress/support/liveModelSql.ts
  - apps/web/cypress/support/dbtFileProjection/mixedModelSql.ts
  - apps/web/cypress/e2e/dbt/dbt-model-sql-reapplication-live.cy.ts
  - apps/web/cypress.supportCapabilities.ts
  - apps/web/cypress/e2e/canvas/canvas-postgres-typed-join-live.cy.ts
  - apps/api/src/application/services/dvtRelationFamily.ts
  - packages/@dvt/postgres-projection/src/sqlSource/calculatedTargets.ts
  - packages/@dvt/postgres-projection/src/sqlSource/coalesceTarget.ts
  - packages/@dvt/postgres-projection/test/modelSqlSource.coalesce.test.ts
evidence:
  tests:
    - pnpm --filter @dvt/contracts build
    - pnpm --filter @dvt/contracts typecheck
    - pnpm --filter @dvt/contracts test
    - pnpm --filter @dvt/substrait-analysis build
    - pnpm --filter @dvt/postgres-projection build
    - pnpm --filter @dvt/substrait-analysis typecheck
    - pnpm exec vitest run packages/@dvt/substrait-analysis/test
    - pnpm --filter @dvt/postgres-projection typecheck
    - pnpm exec vitest run packages/@dvt/postgres-projection/test
    - pnpm --filter dvt-api typecheck
    - pnpm --filter @dvt/contracts schema:verify
    - pnpm validate:contracts
    - pnpm golden:validate
    - pnpm --filter dvt-api test:unit test/application/services/canvasModelSqlRetainedReads.test.ts test/application/services/proposeWorksheetCanvasModel.test.ts test/application/services/previewCanvasTransformRows test/application/services/resolveCanvasTransformProjection test/application/services/dvtPostgres test/application/services/resolveDvtTerminal test/application/services/compileCanvasModelSql test/application/services/canvasLiteralModelConnection test/application/services/resolveAuthorizedExecutableSubgraph
    - pnpm exec vitest run packages/@dvt/postgres-projection/test/modelSqlSource.coalesce.test.ts packages/@dvt/postgres-projection/test/modelSqlSource.ctes.test.ts
    - pnpm --filter dvt-api lint
    - pnpm --filter dvt-api test:integration:ci test/integration/sqlReadProof/modelSqlSource.test.ts
    - pnpm --filter @dvt/web test:unit:run src/app/views/canvas/canvasConnectedRelationInputs src/app/views/canvas/canvasCanonicalGraphEditing src/app/views/canvas/canvasProducerInputRecovery src/app/views/canvas/canvasDvtConnectionProvenance src/app/views/canvas/canvasDbtModelCompositionDiscovery src/app/views/canvas/canvasLiteralCtePublication src/app/views/canvas/canvasSubstraitGraphBindings src/app/views/canvas/canvasModelComposition src/app/views/canvas/canvasModelProducerComposition
    - pnpm --filter @dvt/web typecheck
    - pnpm --filter @dvt/web lint
    - pnpm --filter @dvt/web test:architecture:run
    - node scripts/run-selected-closure-live-proof.cjs --spec apps/web/cypress/e2e/canvas/canvas-postgres-typed-join-live.cy.ts,apps/web/cypress/e2e/dbt/dbt-model-sql-reapplication-live.cy.ts,apps/web/cypress/e2e/dbt/dbt-project-file-projection-live.cy.ts
---

# Named PostgreSQL literal inputs and calendar totals

## Ownership and behavior

ADR-0064 and the [PostgreSQL model SQL profile](../architecture/components/adapters/postgres-model-sql-source.md)
govern [Q14](https://github.com/dunay2/dvt/issues/4156#issuecomment-7903719783)
and [Q17](https://github.com/dunay2/dvt/issues/4156#issuecomment-7905190305).
ProposeWorksheetCanvasModel and CompileCanvasModelSql bind CTE column names
by position. The local row uses the current typed Substrait literal contract.
ProjectCanvasModelSqlContext, SaveWorkspaceGraphDraft, PreviewCanvasTransformRows,
PreviewPlan and StartRun continue to check the selected physical dependencies.
There is no new SQL execution endpoint or change to the serialized contract.

The producer graph resolves the authorized source once and hands the same
source ID to column publication. The [operational family check](https://github.com/dunay2/dvt/issues/4156#issuecomment-7905284422)
distinguishes a local UNION ALL of literal rows from a set with external
operands. Combining a physical JOIN with that external set still fails.
Source-free proposals retain their single-row limit. COALESCE uses the
existing scalar signature, argument checks and lossless integer widening.

## Reproduction and outcome

The native suite uses a disposable PostgreSQL database through DVT_PG_URL.
The independent oracle compares the source statement with the executable
projection and its reopened counterpart. It checks ordered rows where the
statement specifies an order. All 145 cases passed, including half-open
intervals, a shared duplicate value set, aliases, a missing month, NULL input,
a negative total and a sum above the bigint range. The original Q14 and Q17
returned 12 and 5 rows in the local warehouse. Both comparisons for each
query had zero differences. No warehouse credentials or result extracts are
required in the repository.

The [protected browser exercise](https://github.com/dunay2/dvt/issues/4156#issuecomment-7904952444)
observed a 422 after reopening the model before the family correction.
It subsequently read, previewed and published six rows using the same
semantic digest. Four copies of the key on the boundary selected the second
version. Two unmatched rows retained NULL. The same SQL editor gestures
use the explicit canvas and model identifiers for the dbt exercises.

The [downstream publication check](https://github.com/dunay2/dvt/issues/4156#issuecomment-7906527947)
initially returned no input for a saved producer with a named local row.
The next model can now consume both fields on the original connection.
A missing edge and an unrelated physical table both fail admission.

The contract suite passed 1201 cases. Schema verification and contract
validation passed 25 checks each. Five golden cases passed and one remains
excluded by the existing issue #10. Substrait analysis passed 139 cases,
PostgreSQL projection 509, API unit coverage 114, Web unit coverage 89 and
Web architecture 1427. Run the package lint and type checks, review changed
files with the pre-commit rules and run `pnpm verify:prepush -- --base develop`.
The GitHub issue carries the accepted candidate and final browser results.
