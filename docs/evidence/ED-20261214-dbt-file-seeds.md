---
title: Explicit dbt CSV loads from the file project
status: draft
date: 2026-12-14
owners:
  - '@dvt/contracts'
  - '@dvt/temporal-dbt-plugin'
  - API
  - Web
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/planner/DbtFileExecutionGraph.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/DbtStepSelector.v1.ts
  - packages/@dvt/temporal-dbt-plugin/src/dbtPluginManifest.ts
  - packages/@dvt/temporal-dbt-plugin/src/DbtCliPluginRunner.ts
  - apps/api/src/application/services/dbt/resolveDbtProjectPreviewSelection.ts
  - apps/web/src/app/views/canvas/dbtProjectFileExecutionStrategy.ts
  - apps/web/src/app/views/code/CodeModelCommands.tsx
evidence:
  tests:
    - packages/@dvt/contracts/test/step-registry.test.ts
    - packages/@dvt/temporal-dbt-plugin/test/dbtCommandSelection.test.ts
    - apps/api/test/application/services/dbt/DbtPreviewCompilationGate.test.ts
    - apps/web/src/app/views/canvas/dbtProjectFileExecutionStrategy.test.ts
    - apps/web/src/app/views/code/CodeModelCommandBar.test.tsx
    - apps/web/cypress/e2e/dbt/dbt-project-preview-run-live.cy.ts
    - pnpm verify:prepush
---

# Explicit CSV loads from dbt project files

[Issue #4313](https://github.com/dunay2/dvt/issues/4313) tracks execution in
[the course project](https://github.com/dunay2/dvt/issues/4311). ADR-0060
makes project files authoritative. The existing [command and query boundaries](../architecture/command-query-rail-governance.md)
and ADR-0003 keep selection and execution separate.

## Decision

Previously Canvas and the API each translated the same manifest nodes and
dependencies. A third interpretation of a seed would make a routine run
capable of rewriting a table. Both callers now use the same pure projection.
The server recomputes it from authorized files and checks the target and
revision again after native compilation.

```text
ProjectDbtGraphFromFiles → manifest → shared executable graph
Code or Canvas → explicit selection → PreviewExecutionPlan → persisted plan
StartRun → Temporal dbt plugin → dbt seed → run_results → run events
```

A workspace run or a model referencing a seed leaves that seed out of the
execution set. Explicitly selecting both retains dependency order. A dbt
ephemeral model stays in the visible lineage and contributes its executable
parents to consumers. It has no separate run receipt. A source is read-only.
An empty executable selection stays blocked.

The plugin alone maps step kinds to CLI commands. A DBT_SEED step requires
an exact native seed selector. Package, type, filename and FQN must resolve
to one resource. The code editor matches the open file by normalized path
and revision. A different project, stale buffer or unrecognized CSV cannot
supply an executable identity.

## Verification

The live Cypress spec uses an isolated PostgreSQL target and Temporal.
It checks the existing two-model run and a separate CSV run. Verify only
the requested step completes and the SQL read returns Ada, Leo and Sam.
The source action must remain unavailable.

A separate native check rendered all 17 default template files, loaded the
two CSVs individually and verified the exact unique ID in each receipt.
On PostgreSQL 16 with dbt 1.12.8 the customer totals were 75, 40 and 0,
then 100, 40 and 0 with refunds excluded. Seven data tests and one unit
test passed. This check covers the templates independently of browser QA.

## Rollout

Deploy contracts and worker support before enabling API and web producers.
Existing model, test and snapshot selectors retain their behavior. For
rollback stop producing new seed plans, drain accepted attempts and only
then roll back the worker. Table recovery is separate and described in
[the risk entry](../risk-register/dbt-file-seeds-20261214.md).
