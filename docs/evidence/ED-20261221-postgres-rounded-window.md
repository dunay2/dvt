---
title: Bounded rounding for PostgreSQL bigint moving averages
status: draft
date: 2026-12-21
owners:
  - API
  - '@dvt/contracts'
  - '@dvt/postgres-projection'
arc_level: ARC-2
breaking: false
code_refs:
  - apps/api/test/integration/sqlReadProof/modelSqlSource.fixtures.ts
  - packages/@dvt/contracts/src/contracts/planner/DvtSubstraitCapabilityCatalog.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/DvtSubstraitCapabilityCatalogSchema.v1.ts
  - packages/@dvt/contracts/src/substrait.ts
  - packages/@dvt/contracts/test/dvt-substrait-capability-admission.contract.test.ts
  - packages/@dvt/postgres-projection/src/relationalSql/windows.ts
  - packages/@dvt/postgres-projection/src/sqlSource/computedTargets.ts
  - packages/@dvt/postgres-projection/src/sqlSource/windowTargets.ts
  - packages/@dvt/postgres-projection/src/substrait-profile/functions.ts
  - packages/@dvt/postgres-projection/src/substrait-profile/invocation.ts
  - packages/@dvt/contracts/src/contracts/planner/DvtSubstraitFunctionInvocation.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/DvtSubstraitPostgresNumeric.v1.ts
  - packages/@dvt/contracts/test/dvt-substrait-postgres-numeric.contract.test.ts
  - packages/@dvt/postgres-projection/src/sqlSource/roundedTargets.ts
  - packages/@dvt/postgres-projection/src/sqlSource/windowBindings.ts
  - packages/@dvt/postgres-projection/src/sqlSource/windowInvocation.ts
  - packages/@dvt/postgres-projection/src/substrait-profile/roundedAverage.ts
  - packages/@dvt/postgres-projection/test/modelSqlSource.average.test.ts
  - packages/@dvt/postgres-projection/test/substraitProfileBoundary.test.ts
evidence:
  tests:
    - pnpm --filter @dvt/contracts build
    - pnpm --filter @dvt/contracts typecheck
    - pnpm --filter @dvt/contracts test
    - pnpm --filter @dvt/substrait-analysis build
    - pnpm --filter @dvt/postgres-projection build
    - pnpm --filter @dvt/postgres-projection typecheck
    - pnpm exec vitest run packages/@dvt/postgres-projection/test
    - pnpm --filter dvt-api typecheck
    - pnpm --filter @dvt/contracts schema:verify
    - pnpm validate:contracts
    - pnpm golden:validate
    - pnpm --filter dvt-api test:unit test/application/services/canvasModelSqlRetainedReads.test.ts test/application/services/proposeWorksheetCanvasModel.test.ts test/application/services/previewCanvasTransformRows test/application/services/resolveCanvasTransformProjection test/application/services/dvtPostgres test/application/services/resolveDvtTerminal test/application/services/compileCanvasModelSql test/application/services/canvasLiteralModelConnection test/application/services/resolveAuthorizedExecutableSubgraph
    - pnpm --filter dvt-api lint
    - pnpm --filter dvt-api test:integration:ci test/integration/sqlReadProof/modelSqlSource.test.ts
    - pnpm --filter @dvt/web typecheck
    - null
    - pnpm --filter @dvt/web test:architecture:run
    - pnpm exec vitest run packages/@dvt/postgres-projection/test/modelSqlSource.average.test.ts packages/@dvt/postgres-projection/test/modelSqlSource.windows.test.ts packages/@dvt/postgres-projection/test/substraitFunctionProfiles.test.ts packages/@dvt/postgres-projection/test/substraitProfileBoundary.test.ts
    - pnpm --filter dvt-api test:integration:ci test/integration/sqlReadProof/modelSqlSource.test.ts -t 'SELECT customer_id, net_cents|ROUND.AVG|LAG|frame|ALL.*ROW_NUMBER'
---

# Bounded rounding for PostgreSQL bigint moving averages

## Ownership and behavior

ADR-0064 and the [PostgreSQL model SQL profile](../architecture/components/adapters/postgres-model-sql-source.md)
govern [Q08 and its measured upstream gap](https://github.com/dunay2/dvt/issues/4155#issuecomment-7907545827).
ProposeWorksheetCanvasModel and CompileCanvasModelSql reuse the same parser,
typed window scope and ProjectCanvasModelSqlContext. PreviewCanvasTransformRows,
SaveWorkspaceGraphDraft, PreviewPlan and StartRun retain their current source
authority and permissions. This change adds a PostgreSQL capability in the
existing catalogue. No endpoint, Step, read authority or new wire envelope
is required.

The [profile proof](https://github.com/dunay2/dvt/issues/4155#issuecomment-7907828594)
checks a direct bigint field and a required decimal type argument against the
declared nullable result. The ordered ROWS frame, partition and sort expressions
retain their source fields. PostgreSQL computes the average and rounds once.
The renderer applies its precision check after rounding. Unsupported targets,
forged invocations, bare AVG and out-of-range scales reject. Stored standard
entries retain their original identities and historical catalogue fingerprints.

## Reproduction and outcome

The original five-row Q08 in the local warehouse matched both the projected
statement and the editable round trip. With DVT_PG_URL set, the native test
leases a disposable database for physical and logical inputs. All 157 cases
passed. The window cases include an empty input, an all-null partition, initial
short frames, tied rows, negative values, adjacent values at the bigint limit,
and output scales 0, 2 and 19. The versioned declaration also validated
against the simple extension schema pinned by the contracts package.

The initial absence of an admission and the SQL rejection were reproduced
before implementation. After retaining the static profile boundary and
validating the private binding independently, all 532 projection tests passed.
Contracts passed 1203 tests, API 114 and the affected Web suite 147.
Contract validation and schema verification each passed 25 checks. Five
golden cases passed with the existing issue #10 exclusion. The final focused
checks exercise profile validation and native windows after the readability
refactor. The GitHub issue contains the final candidate and quality evidence.
