---
title: Worksheet conversion, Canvas continuity and PostgreSQL publication evidence
status: draft
date: 2026-12-14
owners:
  - '@dvt/contracts'
  - '@dvt/postgres-projection'
  - '@dvt/adapter-postgres'
  - '@dvt/adapter-temporal'
arc_level: ARC-2
breaking: false
code_refs:
  - apps/api/src/application/services/proposeWorksheetCanvasModel.ts
  - apps/web/src/app/views/canvas/useCanvasRemoteRevision.ts
  - apps/web/src/app/views/runs/runExecutionProvenance.ts
  - packages/@dvt/contracts/src/schema-packs/common.ts
  - packages/@dvt/contracts/src/contracts/planner/DvtOperationalWorkload.v1.ts
  - packages/@dvt/adapter-postgres/src/PostgresDvtStableTablePublisher.ts
  - packages/@dvt/adapter-temporal/src/workflows/runPlanWorkflow.stepExecution.ts
  - packages/@dvt/postgres-projection/src/sqlSource/groupedTargets.ts
evidence:
  tests:
    - apps/api/test/application/services/proposeWorksheetCanvasModel.test.ts
    - apps/api/test/integration/sqlWorksheet/postgresSqlWorksheet.test.ts
    - apps/api/test/integration/sqlReadProof/modelSqlSource.test.ts
    - apps/api/test/integration/dvtSinkPublication.integration.test.ts
    - apps/web/src/app/views/canvas/useCanvasController.reloadProtectedDraft.test.tsx
    - apps/web/src/app/views/runs/RunStates.timelineTrust.test.tsx
    - packages/@dvt/adapter-postgres/test/PostgresDvtStableTablePublisher.integration.test.ts
    - pnpm verify:prepush
---

# Worksheet, Canvas and execution evidence

[Issue 4302](https://github.com/dunay2/dvt/issues/4302) exercises the existing
[model SQL path](../architecture/components/adapters/postgres-model-sql-source.md)
and the existing protected run path. There is no separate save or repeat command.

## Reproduction and decision

A retained editor could see the new catalogue while its working set still
described a previous revision. The controller regression produced zero visible
nodes, then passed with both nodes and their edge. The inspector regression
lost an unsent change when the selected node changed. Its replacement keeps
the edit inside the workspace and clears it on reset. New worksheet cards
previously started 360 pixels apart. The regression now checks at least 448.

The browser proof opened the existing QA Canvas. All four cards intersected
the viewport without overlapping, and the three expected edges were present.
The unselected branches showed a neutral choice. Selecting categories produced
three nodes and one step. The preview was closed without running the plan.

## Native checks

The eleven report statements ran in a read-only PostgreSQL transaction.
Q09 was the intentional unknown column (42703). Q04 returned five rows,
157750 cents and no missing or extra rows. Q08 returned 72 lines, 180 units,
554100 cents and no differences. Q10 correctly detected the simulated increase
to 80 lines and 619200 cents. Q11 retained 72 of 77 rows and closed at 554100.
Its reused CTE remains outside Canvas conversion and now has a specific reason.

For Q02 and both directions of Q07 the direct result matched both the compiled
and reopened projection by value, field name, PostgreSQL type ID and order.
The published tables were read only. The publisher and sink suites exercised
writes in isolated PostgreSQL fixtures. The existing marker path reports zero
writes and a separate target count. Older events remain immutable.

## Traceability

The PostgreSQL operational step carries its validated compiled SQL artifact at
start when scope matches. The UI pairs the receipt by run, step, attempt and
event order, then checks kind, URI, digest and size. Missing or conflicting
evidence stays visible. See the [rollout risk](../risk-register/raven-etl-qa-20261214.md).
