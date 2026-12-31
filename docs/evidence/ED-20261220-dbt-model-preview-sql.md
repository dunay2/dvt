---
title: Inspect compiled dbt model SQL from a saved Code preview
status: draft
date: 2026-12-20
owners:
  - API
  - Web
  - '@dvt/contracts'
  - '@dvt/temporal-dbt-plugin'
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/dbt-project/DbtModelPreviewSql.v1.ts
  - packages/@dvt/contracts/src/schema-packs/plan-preview-request.ts
  - packages/@dvt/contracts/src/schema-packs/plan-preview-response.ts
  - apps/api/src/application/services/dbt/dbtModelPreviewSql.ts
  - apps/api/src/application/services/dbt/DbtPreviewCompilationGate.ts
  - apps/api/src/application/services/dbt/resolveDbtProjectPreviewSelection.ts
  - apps/api/src/application/services/PreviewPlanUseCase.ts
  - apps/api/src/entrypoints/http/previewPlanRoute.ts
  - apps/api/src/entrypoints/http/previewPlanRouteResponseMapper.ts
  - packages/@dvt/temporal-dbt-plugin/src/dbtCliArguments.ts
  - packages/@dvt/temporal-dbt-plugin/src/DbtCliPluginRunner.ts
  - apps/web/src/app/services/plans/plansService.api.ts
  - apps/web/src/app/services/plans/planViewMapper.ts
  - apps/web/src/app/views/code/codeFileModelPlan.ts
  - apps/web/src/app/views/code/useCodeModelExecution.ts
  - apps/web/src/app/views/code/CodeCompiledSqlDialog.tsx
  - apps/web/cypress/e2e/dbt/dbt-model-sql-live.cy.ts
evidence:
  tests:
    - pnpm --filter @dvt/contracts build
    - pnpm --filter @dvt/contracts exec vitest run
    - pnpm --filter @dvt/contracts typecheck
    - pnpm --filter @dvt/contracts schema:verify
    - pnpm validate:contracts
    - pnpm golden:validate
    - pnpm --filter dvt-api typecheck
    - pnpm --filter dvt-api test:unit test/application/services/dbt/DbtPreviewCompilationGate test/application/services/dbtPreviewParameterAdmission.test.ts test/application/services/resolveAuthorizedPreviewSelection test/application/services/PreviewPlanUseCase.outcomes.test.ts test/entrypoints/http/previewPlanRoute
    - pnpm --filter @dvt/temporal-dbt-plugin typecheck
    - pnpm --filter @dvt/temporal-dbt-plugin test
    - pnpm --filter @dvt/web typecheck
    - pnpm --filter @dvt/web test:unit:run src/app/services/plans
    - pnpm --filter @dvt/web test:presentation:run src/app/views/code/CodeAnalysisCommands.test.tsx src/app/views/code/CodeModelCommands src/app/views/code/CodeModelCommandBar.test.tsx src/app/views/code/WorkspaceFileCodeEditor
    - node scripts/run-selected-closure-live-proof.cjs --spec apps/web/cypress/e2e/dbt/dbt-model-sql-live.cy.ts
    - pnpm --filter @dvt/contracts exec vitest run test/validation.test.ts test/plan-preview-provenance.contract.test.ts
---

# Inspect compiled dbt model SQL from a saved Code preview

## Decision

[The preview design](https://github.com/dunay2/dvt/issues/4313#issuecomment-7892251828)
keeps the native compiler behind `PreviewExecutionPlan`. An explicit
selection in Code binds the file hash, the selected model and the typed
values. The HTTP boundary checks run, graph and file access for this
read. The server verifies the project revision again after compilation.
Only the successful response can carry SQL, outside the stored plan.
A subsequent parameterized Run rechecks the revision and admits its own
plan on submission.

The first live attempt completed both steps but returned an empty event
list. [The diagnostic decision](https://github.com/dunay2/dvt/issues/4313#issuecomment-7892668199)
keeps parameterized execution silent without a protected subscriber.
With capture enabled, only the bounded event classifier consumes the
private JSON stream. Native result metadata remains tied to the same
invocation. The classifier discards raw text and variables.

## Observed in Chrome

The isolated workspace held a saved orders model, a dependency, a macro
that converts money to cents and a loop over measures controlled by
`include_fee`. Inspecting and reopening the first result used one
preview and created neither a Run nor a table. Six previews covered the
three inspections and three separately submitted parameterized Runs.

| Run                                        | Result in PostgreSQL                                                                                        |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| `run_01a294e0-fa1a-717a-a8ce-10a5c4e3e453` | Three rows with 12550, 9800 and 21275 cents, plus 200 cents each for the fee.                               |
| `run_01a294e3-1269-73d8-9820-88b7795e8adf` | The three amounts remained. The fee column disappeared.                                                     |
| `run_01a294e4-d05b-73b4-b9e0-b0b1189c7c44` | The upstream step completed. An invalid cast failed the replacement. The previous data and schema survived. |

Nine SQL probes and six step evidence reads checked the data, statuses,
time bounds and event identifiers. The report emitted `LogModelResult`
on both outcomes. Its evidence excluded the parameter name, projected
column names and invalid cast literal. The original model was restored
and reopened. The live test passed in 7 minutes and 24 seconds.

## Checks

The full contract suite passed 1,182 tests. After strengthening the
receipt checks, both focused suites passed 123 cases. Schema and contract
checks passed 25 cases each. The final API, plugin, web service and
editor suites passed 91, 111, 18 and 46 cases respectively. Five golden
cases passed. The existing deprecated retry case remains excluded under
[#10](https://github.com/dunay2/dvt/issues/10).
