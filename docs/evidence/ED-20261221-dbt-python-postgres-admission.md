---
title: PostgreSQL admission for Python models in dbt
status: draft
date: 2026-12-21
owners:
  - API
  - Web
  - '@dvt/contracts'
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/planner/DbtFileModelCompatibility.v1.ts
  - packages/@dvt/contracts/test/dbt-postgres-python-admission.contract.test.ts
  - apps/api/src/infrastructure/dbt/dbtManifestResourceProjection.ts
  - apps/api/src/infrastructure/dbt/dbtProjectImportFilePolicy.ts
  - apps/api/src/infrastructure/dbt/dbtProjectImportScan.ts
  - apps/api/src/infrastructure/dbt/LocalDbtProjectImportInspector.ts
  - apps/api/src/application/services/dbt/resolveDbtProjectPreviewSelection.ts
  - apps/api/test/application/services/resolveAuthorizedPreviewSelection.fileAdmission.test.ts
  - apps/api/test/infrastructure/dbt/LocalDbtProjectImportInspector.test.ts
  - apps/api/test/infrastructure/dbt/dbtManifestProjection.test.ts
  - apps/web/src/app/views/canvas/dbtProjectFileExecutionStrategy.ts
  - apps/web/src/app/components/dbtProjectImport/dbtProjectImportPresentationModel.ts
  - apps/web/src/app/components/dbtProjectImport/dbtProjectImportPresentationModel.test.ts
  - apps/web/src/app/views/code/codeFileModelPlan.test.ts
  - apps/web/src/app/views/canvas/DbtFileCommandBar.test.tsx
  - apps/web/src/app/views/canvas/useDbtProjectFileExecution.ts
  - apps/web/src/app/views/canvas/DbtFileCommandBar.tsx
  - apps/web/cypress/node/dbtProjectRevision.ts
  - apps/web/cypress.config.ts
  - apps/web/src/testing/dbtProjectRevision.architecture.test.ts
  - apps/web/cypress/e2e/dbt/dbt-python-admission-live.cy.ts
evidence:
  tests:
    - pnpm --filter @dvt/contracts build
    - pnpm --filter @dvt/contracts typecheck
    - pnpm --filter @dvt/contracts exec vitest run
    - pnpm --filter @dvt/contracts schema:verify
    - pnpm validate:contracts
    - pnpm golden:validate
    - pnpm --filter dvt-api test:unit test/infrastructure/dbt/LocalDbtProjectImportInspector.test.ts test/infrastructure/dbt/dbtManifestProjection.test.ts test/application/services/resolveAuthorizedPreviewSelection test/application/services/dbt/DbtPreviewCompilationGate test/application/services/dbtPreviewParameterAdmission.test.ts test/application/projectDbtGraphFromFilesUseCase.test.ts test/application/dbtProjectRootRelocation.test.ts test/application/services/PreviewPlanUseCase.outcomes.test.ts test/entrypoints/http/previewPlanRoute test/application/validateDbtProjectImportUseCase.test.ts test/application/importDbtProjectUseCase.test.ts test/infrastructure/dbt/dbtProjectSourceSnapshot.test.ts
    - pnpm --filter dvt-api typecheck
    - pnpm --filter dvt-api lint
    - pnpm --filter @dvt/web test:unit:run src/app/views/code/codeFileModelPlan.test.ts src/app/components/dbtProjectImport src/app/views/canvas/dbt src/app/views/canvas/canvasPlan src/app/views/canvas/canvasExecution src/app/views/canvas/canvasReadiness src/app/views/canvas/canvasDbt src/app/services/dbtProject
    - pnpm --filter @dvt/web test:presentation:run src/app/components/dbtProjectImport src/app/views/canvas/DbtProjectFileStatus src/app/views/canvas/DbtFileCommandBar src/app/views/canvas/useDbtProjectFile src/app/views/canvas/useCanvasExecutionActions src/app/views/code/CodeModel src/app/views/code/WorkspaceFileCodeEditor src/app/views/canvas/CanvasDbtProject src/app/views/canvas/CanvasPlan src/app/views/canvas/CanvasOperationalDrawer
    - pnpm --filter @dvt/web test:architecture:run
    - pnpm --filter @dvt/web typecheck
    - pnpm --filter @dvt/web lint
    - node scripts/run-selected-closure-live-proof.cjs --spec apps/web/cypress/e2e/dbt/dbt-python-admission-live.cy.ts
---

# PostgreSQL admission for Python models in dbt

The [admission design](https://github.com/dunay2/dvt/issues/4314#issuecomment-7899573676)
and the [browser proof](https://github.com/dunay2/dvt/issues/4314#issuecomment-7899795502)
follow ADR-0060. Project files and the authorized manifest own selection.
The shared predicate is additive. Wire versions, grants, worker commands
and available adapters are unchanged.

## Before the change

With dbt Core 1.12.8 and dbt-postgres 1.11.0, a native parse of an SQL
model, a downstream Python model and its SQL consumer succeeded. The
manifest included both dependencies. A PostgreSQL selection could reach
compilation even when the imported graph contained that Python model.
The original file importer rejected new Python files with a generic
message. The new tests reproduced both behaviors.

## Admission

ValidateDbtProjectImport reports the file and the SQL remedy for unsupported
Python input. Security and binary rejections keep their own diagnostics.
Raven still permits external file changes after adoption. Flow and Code
explain the blocked resource before preview. PreviewExecutionPlan repeats
the decision after resolving the authorized projection and selection. Tests
cover direct requests, transitive consumers, test targets, cycles, command
variants and independent SQL. Python source never populates compiled SQL.

## Native exercise

The browser adopted an SQL project. The isolated test installed a fixed
Python model in its existing workspace, then opened the new revision. A
fresh import refused the file. The dependent SQL file in Code and the two
affected selections in Flow produced zero preview requests and zero new
runs. The SQL parent produced one preview and one successful build.
Run `run_01a29680-f32e-7403-b61f-8d7334927e2e` exposed its dbt receipt.
The two warehouse checks found the value 42 and neither blocked relation.
Chrome passed in 88 seconds with zero skips.

## Checks and boundaries

The suites passed 1,190 contract tests, 152 API tests, 363 web unit tests,
150 presentation tests and 1,393 web architecture tests. The final focused
presentation rerun passed 14 cases. The schema and contract validators
passed 25 cases each. Five golden cases passed. The pre-existing retry
case remains excluded under [#10](https://github.com/dunay2/dvt/issues/10).

This covers the incompatible adapter case in lesson 15. Execution with
Snowpark and the provider exercises still require authorized infrastructure.
