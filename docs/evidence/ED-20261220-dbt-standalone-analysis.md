---
title: Compile standalone dbt analyses from saved files
status: draft
date: 2026-12-20
owners:
  - API
  - Web
  - '@dvt/contracts'
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/dbt-project/CompiledDbtAnalysis.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/DbtProjectGraphProjection.v1.ts
  - apps/api/src/application/services/dbt/CompileDbtAnalysis.ts
  - apps/api/src/entrypoints/http/dbtAnalysisCompilationRoutes.ts
  - apps/api/src/infrastructure/dbt/dbtManifestAnalysisFiles.ts
  - apps/api/src/application/services/dbt/dbtCompiledStepSelectors.ts
  - apps/web/src/app/services/dbtProject/dbtAnalysis.api.ts
  - apps/web/src/app/views/code/useCodeAnalysis.ts
  - apps/web/src/app/views/code/CodeAnalysisCommands.tsx
  - apps/web/cypress/e2e/dbt/dbt-analysis-live.cy.ts
evidence:
  tests:
    - pnpm --filter @dvt/web test:unit:run src/app/services/composition/appServices
    - pnpm --filter dvt-api test:unit test/infrastructure/dbt/DbtCliProjectAnalyzer test/infrastructure/dbt/dbtAnalysisReuse test/application/services/dbt/CompileDbtAnalysis.test.ts
    - pnpm --filter @dvt/contracts build
    - pnpm --filter @dvt/contracts exec vitest run
    - pnpm --filter @dvt/contracts typecheck
    - pnpm --filter @dvt/contracts schema:verify
    - pnpm validate:contracts
    - pnpm golden:validate
    - pnpm --filter dvt-api typecheck
    - pnpm --filter dvt-api test:unit test/entrypoints/http/dbtProjectGraphRoutes.test.ts test/application/projectDbtGraphFromFilesUseCase.test.ts test/infrastructure/dbt/dbtManifestProjection.test.ts test/application/services/dbt/CompileDbtAnalysis.test.ts test/application/services/dbt/dbtCompiledStepSelectors.test.ts test/infrastructure/dbt/dbtAnalysisReuse.compile.test.ts test/infrastructure/dbt/DbtCliProjectAnalyzer.identity.test.ts test/entrypoints/http/dbtAnalysisCompilationRoutes.test.ts test/infrastructure/dbt/DbtCliProjectAnalyzer.snapshot.test.ts test/modules/buildDbtProjectImportRuntime.test.ts
    - pnpm --filter @dvt/web typecheck
    - pnpm --filter @dvt/web test:unit:run src/app/services/dbtProject/dbtAnalysis.api.test.ts src/app/services/dbtProject/dbtProjectGraph.api.test.ts
    - pnpm --filter @dvt/web test:presentation:run src/app/views/code/CodeAnalysisCommands.test.tsx src/app/views/code/CodeModelCommands.parameters.test.tsx src/app/views/code/CodeModelCommands.errors.test.tsx src/app/services/AppServicesContext.test.tsx src/app/views/code/CodeModelCommandBar.test.tsx src/app/views/code/WorkspaceFileCodeEditor src/app/views/code/useCodeWorkspaceFileContext
    - pnpm --filter @dvt/web exec tsc -p tsconfig.eslint.json --noEmit
    - node scripts/run-selected-closure-live-proof.cjs --spec apps/web/cypress/e2e/dbt/dbt-analysis-live.cy.ts
    - pnpm --filter dvt-api test:unit test/infrastructure/dbt/DbtCliProjectAnalyzer.snapshot.test.ts test/infrastructure/dbt/DbtCliProjectAnalyzer.identity.test.ts test/infrastructure/dbt/dbtAnalysisReuse.compile.test.ts
---

# Compile standalone dbt analyses from saved files

## Decision

[The design record](https://github.com/dunay2/dvt/issues/4313#issuecomment-7890859031)
and ADR-0060 keep dbt project files authoritative. The native manifest
can declare a SQL analysis outside the set of executable steps. Only an
opted-in graph reader receives its catalog entry. The compiled SQL is
returned by `CompileDbtAnalysis` after two scoped grants, current file
and project digests, exact native selection and a fresh target check.

With dbt Core 1.12.8 and dbt-postgres 1.11.0 a shortened FQN exited
successfully with no selected result. The full FQN from the manifest
returned compiled code for the intended resource. Missing or extra
compiled analyses, selector ambiguity and changed dependencies therefore
fail the read. An invalid parse cannot reach compilation.

## Observed in Chrome

The protected workspace contained a model reading a source, an analysis
referencing that model, a project variable listing two measures and a
macro converting each one to cents. Code opened the saved file and
returned both expanded expressions and the model dependency. A compiler
error returned 422 without the error text. Editing and reopening the
analysis returned the revised threshold (21 instead of 10) and the digest
matched the saved file. Three compile requests produced no plan previews
or new Runs. SQL probes before and after the exercise found neither the
model nor the analysis in the target schema.

Compilation uses the configured dbt profile. A dbt macro can issue
database statements while rendering. The observation above applies to
this reviewed project. The query never schedules execution of its result.

## Checks

All 1,174 contract tests and both sets of 25 schema and contract checks
passed. API tests covered 126 cases in ten suites, with another focused
run of 28 snapshot and identity cases. The adapter and Code suites passed
14 and 83 cases. After separating the snapshot checks and dbt port
composition, focused suites passed 139 API and 18 web cases. Five golden
cases passed. The existing deprecated retry
case remains excluded under [#10](https://github.com/dunay2/dvt/issues/10).
