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
  - packages/@dvt/substrait-analysis/src/relationChangeGraph.ts
  - apps/web/src/app/views/canvas/canvasRelationalTreeRelationProjection.ts
  - packages/@dvt/postgres-projection/src/relationalSql/relations.ts
  - packages/@dvt/substrait-analysis/src/relationPlan.ts
  - packages/@dvt/postgres-projection/src/sqlSource/cteBindings.ts
  - packages/@dvt/postgres-projection/src/sqlSource/scalarTargets.ts
  - packages/@dvt/postgres-projection/src/relationalSql/sharedSources.ts
  - packages/@dvt/postgres-projection/src/sqlSource/sourceArithmetic.ts
  - packages/@dvt/postgres-projection/src/postgresDecimal.ts
  - packages/@dvt/contracts/src/contracts/planner/DvtSubstraitSupportedCapabilities.v1.ts
  - apps/api/src/application/services/verifyWorksheetOrigin.ts
  - apps/api/src/infrastructure/workspaceGraphDraft/worksheetOrigin.ts
  - packages/@dvt/contracts/src/contracts/canvas/WorksheetCanvasModelRequest.v1.ts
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
    - apps/web/src/app/views/canvas/canvasModelLayoutReconciliation.test.ts
    - apps/api/test/integration/sqlReadProof/modelSqlSharedSources.test.ts
    - apps/api/test/integration/worksheetCanvasLiteralModel.integration.test.ts
    - apps/api/test/integration/workspaceGraphDraftSemanticPersistence.test.ts
    - apps/web/cypress/e2e/canvas/canvas-dvt-terminal-transform-preview-live.cy.ts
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

## Worksheet origin and live publication

[Issue 4305](https://github.com/dunay2/dvt/issues/4305) extends the same guarded
save. With an altered source the original native regression returned 200 instead
of 409. Confirmation now rejects that mismatch, retains the generated field
identities of the reviewed proposal and stores the original in the transaction.
The PostgreSQL proof reads the original after reopening. Ordinary graph reads,
another principal and another Canvas return no source. Replaying a confirmed
request returns its initial revision. Source text stays out of graph payloads.

The isolated selected-closure run passed all 16 Cypress cases. It submitted
the exact previewed plan and reloaded the PostgreSQL evidence. The separate
native publisher test wrote three rows, repeated the same token, reported
zero new writes and verified the three existing IDs. The browser checks
selection, pointer and keyboard states independently, including a disabled
selected operation. This run does not establish release readiness on main.

## Q11 version and amount calculations

[Issue 4156](https://github.com/dunay2/dvt/issues/4156) uses CompileCanvasModelSql
for both initial conversion and reopening. The first failing native case rejected
the revision constant. The next rejected the two unnamed targets of the second
set operand. Name those fields by position when there is no local sort. Verify
the retained int4 identifiers, quantities and revisions against PostgreSQL.

The next failing case rejected a product within SUM. The projection now follows
the [pinned decimal rules](https://github.com/substrait-io/substrait/blob/v0.101.0/extensions/functions_arithmetic_decimal.yaml).
Integer operations keep overflow errors. Decimal SUM retains scale in groups
and moving windows. The native tests cover duplicates, negative amounts,
NULL, a preceding row and a running sum. Decimal tests reject lossy products
and exercise precision overflow. For the four successive Q11 CTEs in the
demo warehouse, the direct query, physical projection and recompiled model
returned identical ordered rows, names and PostgreSQL type IDs. This proof
ends at the control relation. It does not cover the final scalar subqueries.

## Q11 shared subtrees and final controls

[Issue 4156](https://github.com/dunay2/dvt/issues/4156) extends that comparison
through the final SELECT. On the demonstration database the original, projected
and reopened SQL produced one row with the same seven names, PostgreSQL type
identifiers and values in order. The values were 77, 72, 24, 180, 554100.00,
23 and 554100.00.

The isolated PostgreSQL test compares the populated and empty cases and checks
that each physical branch appears once. Analysis exports the same protobuf
from a session, selects each of the four consumers with its original field
identities and rejects a cyclic definition. The worksheet test rejects a
physical source captured by a same-name CTE during logical rebinding. Conversion
also rejects correlated targets, multiple columns and unbounded cardinality.

## Canvas placement and redundant projections

The shared-source Canvas regression showed four cards for six indexed
relations. Both reference cards now point to one placed definition. The
semantic expression view and the card layout agree on their edge count.

For [#4308](https://github.com/dunay2/dvt/issues/4308) the same read-only
comparison measured generated SELECT counts before and after the identity
check. Q11 decreased from 31 to 27 on conversion and from 46 to 29 on
reopening. The grouped top five decreased from 9 to 7 and from 18 to 9.
PostgreSQL returned the same rows, names, order and type identifiers.
These measurements concern SQL size. They do not measure execution time.

## Editing a shared definition

A session originally rejected the name change on each of the two shared
definitions as accidental sharing. The same test now renames both, reopens
the plan and checks the original consumers. Redirecting a reader to ordinal
zero fails and leaves both the previous document and revision intact. The
Q11 session also retained 28 cards, 29 edges and all seven public outputs.
