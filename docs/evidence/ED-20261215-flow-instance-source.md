---
title: Raven Flow source selection for a single model instance
status: draft
date: 2026-12-15
owners:
  - '@dvt/contracts'
  - '@dvt/postgres-projection'
  - API
  - Web
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/planner/WorkspaceGraphAuthoringDraft.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/WorkspaceNodeInstance.v1.ts
  - packages/@dvt/postgres-projection/src/postgresInstanceSource.ts
  - apps/api/src/application/services/dvtProtectedTransformSelection.ts
  - apps/web/src/app/views/canvas/CanvasInstanceSourceField.tsx
  - apps/web/src/app/views/canvas/canvasInstanceSourceCommand.ts
evidence:
  tests:
    - packages/@dvt/contracts/test/workspaceNodeInstance.test.ts
    - apps/web/src/app/views/canvas/CanvasInstanceSourceField.test.tsx
    - apps/web/src/app/views/canvas/canvasNodeInstance.test.ts
    - apps/api/test/integration/dvtInstancePublication.integration.test.ts
    - pnpm verify:prepush
---

# Raven Flow source selection for a single model instance

[Phase B](https://github.com/dunay2/dvt/issues/4361) of
[Raven Flow](https://github.com/dunay2/dvt/issues/4357) uses the existing
[command and query boundaries](../architecture/command-query-rail-governance.md).
Previously all occurrences resolved the same definition metadata. A change to
one occurrence could only be expressed by changing the shared transformation.

## Ownership and behavior

```mermaid
flowchart LR
  Edit[ConfigureCanvasDvtNode] --> Draft[SaveWorkspaceGraphDraft]
  Draft --> Model[Shared transform]
  Draft --> Table[Registered table]
  Model --> Check[Check the current Read schema]
  Table --> Check
  Check -->|Compatible| Projection[Instance projection]
  Check -->|Incompatible| Repair[InspectCanvasNode]
  Projection --> PreviewPlan --> StartRun
```

The inspector requires edit access and a clean properties form. A single
physical input can be replaced by a registered table in the active Canvas.
The optional instanceSource stores a node ID and explicit logical to physical
column aliases. Clearing it restores inheritance. Materialization and target edits on a bound instance
use a separate instancePublication disposition. Restoring the default input
preserves the local destination. The definition owns the transformation and
its compiled SQL. The instance never persists a copy of that SQL. Existing drafts continue to use inheritance.
Readers must support the new optional property before writers start using it.

Web and API use the same PostgreSQL projection. Each read checks the current
shared definition against the table on the same connection. It compares
field names, concrete Substrait types and nullability, preserving field IDs and
changing only the decoded instance plan and its source binding. A compatible
revision takes effect automatically. An incompatible choice stays editable
without exposing the shared SQL as a fallback. The inherited dependency
retains its execution gate and remains outside the saved edges.

The API operates on the authorized tenant, project and environment draft.
PreviewPlan derives the selected upstream graph. StartRun uses the revision
check from [#4358](https://github.com/dunay2/dvt/issues/4358). The execution
boundary remains one PostgreSQL workload. Multiple outputs require
[#3207](https://github.com/dunay2/dvt/issues/3207).

## Acceptance and limits

- Contract tests check invalid references, inheritance and gate preservation.
- Web tests check the editor, visibility, connection, aliases, incompatible
  fields, automatic adoption, read-only access and JSON save and reopen.
- With DVT_PG_URL set, run
  `pnpm --dir apps/api test:integration:ci test/integration/dvtInstancePublication.integration.test.ts`.
  It derives the selected graph, captures the emitted SQL in the artifact
  harness and invokes the PostgreSQL publisher in a disposable database.
  The result contains two identical rows with amount 4.70, typed integer,
  date and numeric. The shared input retains its 99.00 row. This proof
  excludes Temporal dispatch and browser-driven publication.

See the [source binding risk](../risk-register/flow-instance-source-20261215.md)
for rollback and the distinction between schema and business compatibility.
