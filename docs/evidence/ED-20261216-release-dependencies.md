---
title: Raven 0.25.0 dependency integration
status: draft
date: 2026-12-16
owners:
  - '@dvt/adapter-temporal'
  - CI Governance
arc_level: ARC-2
breaking: false
code_refs:
  - package.json
  - pnpm-lock.yaml
  - apps/temporal-worker/package.json
  - packages/@dvt/adapter-temporal/package.json
  - packages/@dvt/contracts/package.json
  - packages/@dvt/contracts/public/substrait.ts
  - tsconfig.json
  - tools/ci/contracts-package-governance.test.mjs
  - apps/api/src/infrastructure/postgres/PostgresReadSession.ts
  - apps/api/src/infrastructure/postgres/readPostgresCursorBatch.ts
  - apps/api/src/infrastructure/sqlWorksheet/PostgresWorkspaceSqlExecutor.ts
  - apps/api/src/infrastructure/workspaceFiles/NativeFlowGit.ts
  - apps/web/src/app/views/canvas/modelVersions/modelVersionTargets.ts
  - apps/web/src/app/views/canvas/modelVersions/modelVersion.ts
  - packages/@dvt/postgres-projection/src/postgresInstanceSource.ts
  - packages/@dvt/postgres-projection/src/relationalSql/groupedSelectInputs.ts
  - packages/@dvt/postgres-projection/src/sqlSource/comparisonOperands.ts
  - packages/@dvt/postgres-projection/src/substrait-profile/roundedRatio.ts
  - packages/@dvt/contracts/src/contracts/canvas/WorksheetCanvasModelRequest.v1.ts
  - packages/@dvt/contracts/src/contracts/entities/EntityModel.v1.ts
  - packages/@dvt/contracts/src/contracts/local-data/LocalDataWorkbench.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/DbtFileExecutionGraph.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/WorkspaceInstancePublication.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/WorkspaceInstanceSource.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/WorkspaceNodeInstanceReference.v1.ts
  - packages/@dvt/contracts/src/contracts/canvas/FlowDocument.v1.ts
  - packages/@dvt/contracts/src/contracts/canvas/FlowLayout.v1.ts
  - packages/@dvt/contracts/src/contracts/dbt-project/CompiledDbtAnalysis.v1.ts
  - packages/@dvt/contracts/src/contracts/dbt-project/DbtModelPreviewSql.v1.ts
  - packages/@dvt/contracts/src/contracts/dbt-project/DbtProjectPackages.v1.ts
  - packages/@dvt/contracts/src/contracts/dbt-project/DbtStepEvidence.v1.ts
  - packages/@dvt/contracts/src/contracts/dbt-project/DbtTestFailureSample.v1.ts
  - packages/@dvt/contracts/src/contracts/dbt-project/dbtSqlFields.ts
  - packages/@dvt/contracts/src/contracts/dbt-project/dbtStepBinding.ts
  - packages/@dvt/contracts/src/contracts/planner/DbtFileModelCompatibility.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/DbtFileResourceSelector.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/DvtPublicationRequirements.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/DvtSubstraitBoundedExtension.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/DvtSubstraitFunctionInvocation.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/DvtSubstraitStandardGroups.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/DvtSubstraitStandardSelection.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/RunPlanProvenance.v1.ts
  - apps/api/src/application/services/startRunRequestBinding.ts
  - traceability.config.json
  - apps/web/package.json
  - .github/actions/setup-node-pnpm/action.yml
  - .github/workflows/release.yml
evidence:
  tests:
    - packages/@dvt/adapter-temporal/test/activities.test.ts
    - apps/api/test/integration/sqlWorksheet/postgresSqlWorksheet.test.ts
    - apps/api/test/integration/postgresLocalDataAcquisition.proof.ts
    - apps/api/test/infrastructure/workspaceFiles/LocalWorkspaceFileHistoryRepository.test.ts
    - apps/api/test/infrastructure/sqlWorksheet/PostgresWorkspaceSqlExecutor.test.ts
    - packages/@dvt/postgres-projection/test/modelSqlSource.publication.test.ts
    - apps/web/src/app/views/canvas/modelVersions/modelVersion.test.ts
    - pnpm install --frozen-lockfile
    - pnpm validate:contracts
    - pnpm golden:validate
    - pnpm test:contracts
    - pnpm traceability:adr0
    - pnpm arch:deps
    - pnpm ci:code:static
    - pnpm --filter @dvt/contracts test
    - pnpm --filter @dvt/postgres-projection test
    - node --test tools/ci/contracts-package-governance.test.mjs
    - pnpm verify:prepush
---

# Raven 0.25.0 dependency integration

[The release review](https://github.com/dunay2/dvt/issues/4380) combines the
eight dependency proposals and [the version proposal](https://github.com/dunay2/dvt/pull/3991)
using the [existing promotion route](../guides/pr-preflight-and-ci-triage.md#pull-request-targets).
The application commands, query scopes and serialized contracts remain unchanged.

## Verification

The combined lock resolved all 14 directly proposed npm packages with the
integrity values recorded on the corresponding Dependabot branches. The five
internal Vitest overrides follow 5.1.2. The Temporal worker, clients, activity
and workflow libraries resolve to one 1.27.0 SDK family.

The composite setup action and direct workflow steps use the same setup-node
commit. CodeQL initialization and analysis share the same commit. Only the
action pins changed in the workflows. The Release workflow still runs on a
push to main and checks its governance credential.

## Release traceability

The full comparison with main exposed six missing decision links and one
missing version on V1 contracts. The headers record their existing decisions
without changing the schemas. The reverse check also requires the binding in
[ADR-0072](../adr/ADR-0072-start-run-request-replay.md). StartRunRequestBinding
hashes the authorized principal, scope and command without the provisional run
ID. Include that service in the governed paths and verify the existing replay
tests, including receipt loss and changed requests. Keep the issue baseline
unchanged.

### Follow-up on the December 28 promotion

The [promotion check](https://github.com/dunay2/dvt/issues/4575) reported
16 missing ADR links and one missing contract version. Use the existing
authoring, execution, publication and semantic decisions as the sources for
the headers. The Flow envelope binds scope and identity to the Git path.
Layout settings have presentation authority only. dbt files own their
model definitions, while run evidence belongs to the recorded attempt.
Substrait admission still depends on the selected capability and its proof.

Compare all 17 files with the previous revision after removing only the
leading documentation block. Verify the contract package and run
`pnpm traceability:adr0` against the existing issue baseline. The header
version describes the existing contract and carries no wire migration.

## Source and compiled entrypoints

The [Canvas inspector](../architecture/components/web/graph/canvas-inspector-authoring-component.md)
uses the scoped Substrait export of the contracts package. The compiled export
uses the correct barrel, but the workspace wildcard resolved that same public
import straight into package internals. Mirror the package's root entrypoint
pattern for this public export. Resolve public facades before the source fallback
in the workspace. Both forms share the same implementation and dependency rules.

```mermaid
flowchart LR
  Canvas --> Public["@dvt/contracts/substrait"]
  Public -->|workspace| Entry["contracts/public/substrait.ts"]
  Entry --> Source["src/substrait.ts"]
  Public -->|package| Output["dist/substrait.js"]
  Source -->|build| Output
```

## Promotion review

[Promotion #4386](https://github.com/dunay2/dvt/pull/4386) exposed three
integration problems. The tests reproduce the incorrect table selection,
misclassified Git snapshots and dependency on a generated SQL wrapper.

- Project a workspace instance using its physical identifier. Only a missing
  identifier allows the legacy table name. Validate the projected SQL for a
  quoted physical name, legacy metadata and invalid identifiers.
- Classify both native transform kinds once in the contracts package. Git,
  the model version selector and restore use that classification. Exercise
  direct worksheet creation, commit and reopening before a Canvas save.
- [Worksheet execution](../architecture/components/api/sql-worksheet-component.md)
  fetches a single bounded batch over a PostgreSQL cursor. It shares the batch
  reader with local capture. Check zero rows, duplicate columns, statement
  boundaries, timeouts, rollback and error positions against PostgreSQL.
  The Linux acquisition suite also checks native resource closure and DuckDB
  publication with a dedicated reader.

### Physical source coverage

The PostgreSQL publication proof exposed a mismatch in the downstream
coverage check for `PreviewPlan` and `PreviewCanvasTransformRows`. Projection
used the physical identifier while the API compared the logical alias. Share
the workspace lookup before either comparison. Continue to require the
authorized connection, source object, schema and exact dependency coverage.

```mermaid
flowchart LR
  Before[Physical Read] --> Alias[API checks alias] --> Mismatch[Rejected]
  Definition[Saved source] --> Identifier[Physical name or legacy table name]
  Identifier --> Read[Project instance Read]
  Identifier --> Coverage[Check protected source coverage]
  Read --> Coverage --> Publication[Publish authorized relation]
```

Exercise a real instance with different logical and physical names, preserving
duplicate rows. Reject an alias substituted for the physical relation, a
wrong schema and an invalid explicit identifier even when the alias matches.

### Review of the integrated candidate

The second review found the cursor and truncation checks still relied on
values reread from the request after validation. Exercise changes to the
caller during asynchronous admission. Require one validated snapshot for
the statement, portal count, returned rows and truncation flag. Validate
the public entrypoint against the exact configured wildcard and its
compiled target.

Linux Chrome captured auto-grouping at the narrower viewport and a
calculated expression below the visible tree. Reveal the source through
the density control and bring the actual removal button into the viewport
using workbench navigation before the gesture. Require normal hit testing.

### Physical reads after a source rebind

[The binding decision for #2904](../planning/proposals/mandatory/runtime-and-contracts/gh-2904-stable-logical-physical-binding-hardcut-20260905.md)
requires `RebindWarehouseSource` to preserve authored Plan bytes, RelationIds
and FieldIds. A new source reference can therefore accompany an older
named table. Preview and publication used the old name and failed protected
coverage. Rewriting the saved plan would break that identity contract.

```mermaid
flowchart LR
  Saved[Unchanged authored plan] --> Index[Resolved producer index]
  Reference[Updated sidecar reference] --> Index
  Selection[Protected source and object ID] --> Locator[Verified catalog locator]
  Index --> Match[Named physical Reads only]
  Locator --> Match
  Match --> Copy[Execution copy and matching plan hash]
  Copy --> SQL[PostgreSQL projection]
  SQL --> Coverage[Exact protected coverage]
```

Only the selected closure can supply coordinates. Require the exact connection,
object ID and catalog locator before replacing coordinates. The original
revision remains subject to digest validation. Test a real PostgreSQL self-join
after rebinding, selected-relation preview, unchanged saved identity, and
rejection of mismatched metadata. Keep external producers independent.

Keep the [dependency risk controls](../risk-register/release-dependencies-20261216.md)
with this candidate. Record the final release checks and published revision
on the governing issue.

### Root compilation after the December 31 promotion

The [main build](https://github.com/dunay2/dvt/actions/runs/53037630894/job/164229257040)
reported TS7030 in four functions. The package builds and root compiler
use different configurations. The root check requires an explicit result
when no dbt blocker, transparent input, lossless cast or share scale is
found. Each function returns `undefined` on that path. The correction in
[#4623](https://github.com/dunay2/dvt/issues/4623) preserves the existing
admission rules. Run the root static gate and both package suites together.
