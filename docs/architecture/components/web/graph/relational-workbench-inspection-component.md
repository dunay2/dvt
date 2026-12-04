---
title: Relational Workbench Inspection Component
status: Active
owner: Frontend / Architecture
last_reviewed: 2026-11-17
---

# Relational Workbench Inspection Component

## Identity and responsibility

Planning DB component `SYS-CANVAS-RELATIONAL-TREE-WORKBENCH` owns relational
inspection presentation. Its parent is `SYS-WEB-ROOT`; the existing
`SYS-WEB-CANVAS-MODEL-SQL-AUTHORING` child owns logical SQL authoring. The
protected Workspace graph and canonical Substrait document retain semantic
authority. Inspector presentation has a Model-scoped relation identity, tab,
edit flag and selected-only flag.

The reason to change this component is a change to relational inspection,
local edit presentation or its handoff to the existing Model transaction.

## Physical responsibilities

| Surface                                | Owned concern                                               |
| -------------------------------------- | ----------------------------------------------------------- |
| `CanvasRelationalTreeSideInspector`    | Select the one visible relational inspector                 |
| `CanvasOperationInspectorTabs`         | Retain Model-scoped relation and tab presentation           |
| `CanvasRelationalTreeEditorFrame`      | Compose the inspector and route Edit and Close actions      |
| `canvasOperationInspectorPresentation` | Retain tab selection and editing presentation per Model     |
| `CanvasOperationInspectorPanels`       | Render tabs, panels and the selected-fields filter          |
| `CanvasTransformInspector`             | Inspect Transform properties and calculated outputs         |
| `CanvasModelOutputInspector`           | Inspect final Model composition and fields                  |
| `CanvasDraftModelOutputInspector`      | Present the current draft Output through the same inspector |
| `CanvasModelSqlOutput`                 | Explicit protected SQL projection and logical-editor entry  |

These existing functions and components live under
`apps/web/src/app/views/canvas/`. Domain analysis, command acceptance, persistence
and query authorization stay in their existing owners and ports.

## Close and local editing

Closing ends the inspector's local edit mode, clears selected-only presentation
and discards its uncommitted form inputs. Reopening returns to inspection with
SQL navigation available. A pointer close must not move focus first and thereby
commit a focused input through blur.

Closing issues no semantic save, SQL request or Model Apply. Previously
acknowledged edits remain acknowledged. The Workbench's separate staged
transaction keeps its explicit Apply/Cancel and navigation lifecycle; hiding an
inspector does not implicitly apply or replace that transaction.

The final Output card opens inspection in both the applied and staged views.
During a staged edit, the inspector reads the connected draft producer and
retains the operation editor and its local form state while hidden. Selecting
a card or adding an operation or Source returns to its own inspector. The draft
Input port and its connection own the connect and remove actions. A disconnected
or unresolved output exposes its current availability. Protected
SQL remains tied to the acknowledged Model revision and requires Apply first.

The semantic Explorer places the current Model's searchable Inputs below
Connections. It includes available linked outputs and local draft inputs.
Project Models remain in the main Canvas Explorer. A scoped drag from that
catalogue through an open Model tab delegates to the existing authoring session.

```mermaid
stateDiagram-v2
    Inspect --> Edit: Edit
    Edit --> Closed: Close and discard local form
    Closed --> Inspect: Reopen
    Edit --> Edit: Accepted semantic command
    Inspect --> SQL: Select SQL tab
    SQL --> Authoring: Explicit Edit SQL
    Authoring --> SQL: Collapse SQL panel
```

## SQL handoff and existing rails

`RenderCanvasContextualGraphSurface` governs this local presentation.
`ProjectCanvasTransformSql` projects saved physical SQL through the protected
query port, retaining scope, semantic digest, optional relation identity and
original/readable simplification evidence.

One explicit SQL action opens the Model SQL editor through its existing scoped
presentation context. `ProjectCanvasModelSqlContext` prepares the logical seed.
The buffer also accepts the physical names of those prepared inputs. Projection
failure leaves the editor entry available. Typing remains local.
The existing Model Apply chain and `SaveWorkspaceGraphDraft` retain command
acceptance and persistence.

## Corners and proof

The type icon on a configured JOIN opens its eligible types. Choosing LEFT or
RIGHT preserves the identity and order of both inputs. The icon and the
Properties selector share `ConfigureCanvasDvtNode` and its output-field checks.
The Properties selector highlights the current type. The Output tab indicates
which columns allow nulls using the derived schema of the selected relation.
One Edit action opens the entire JOIN draft from any inspector tab. The selected
tab stays active. During editing, SQL explains that generation requires Apply.
Apply saves the working copy through `SaveWorkspaceGraphDraft`. Cancel restores
the original type. Read-only cards and incomplete JOINs keep a passive icon.
Keyboard focus on the type control is independent of card selection and drag.

On a configured JOIN, the conditions panel opens the column pairing editor in
the same inspector. Each input has a searchable list of all its field bindings
and their types. Comparison admission runs after discovery. Selecting both sides
by keyboard or dropping a field on the opposite list opens a local comparison
with the same FieldIds. A drag belongs to the current editor instance and revision.
PostgreSQL pairs can offer an explicit conversion of either side between text,
integer and bigint when the selected direction is supported. Choosing a side
opens the formula with the existing predicate and the new comparison grouped.

```text
JOIN Properties -> open column pairing -> search and pair input fields
  -> comparison or explicit cast of one operand -> canonical Substrait predicate
  -> PostgreSQL projection of the validated ON expression
  -> ConfigureCanvasDvtNode -> Model Apply -> SaveWorkspaceGraphDraft
```

The existing Output and SQL tabs keep their own commands and query scope.

A pending JOIN with a diagnosed blocker exposes a warning on its card. The
card and Properties read the same diagnosis for the current draft. Activating
the warning selects that JOIN and focuses its Properties message. The warning
disappears when the editor can configure the operation.
Properties can disconnect either side of an incomplete JOIN through the
existing staged connection command. Its free port accepts a replacement through
the usual connection controls and the draft retains its explicit Apply/Cancel.
Configure condition appears above the input cards. When there is no suggested
comparison, it opens the available authoring choices. Compare columns shows
the current fields and types on both sides through the same pairing surface
and explains why the chosen pair cannot configure the draft. When two mapped
inputs share an admitted connection, Edit condition
as formula opens the shared formula editor. Cancel returns to the choices and
the disclosure stays open while a formula is being edited.

For incompatible inputs, the formula palette lists the fields already
described by the JOIN diagnosis. It shows the original type for fields
outside the formula compiler's admitted types. These entries are searchable
and the editor offers insertion and completion for admitted fields.

The pending operation header uses the compact inspector typography and
displays its status badge to the right of the operation name.

The formula heading can widen the Properties inspector up to the edge of its
graph container. The Explorer and the application rail are sibling surfaces.
Restoring the usual width keeps the same formula buffer. At the wider size the
formula uses the left two thirds and its field and function palette sits on the
right. The validated ON expression has a read-only PostgreSQL projection.
Conversions that can reject a data value report the execution behaviour.

```text
Connected inputs -> suggested comparison -> configured JOIN editor
Connected inputs -> no suggested comparison -> Configure condition
  -> compare columns or write a formula using admitted fields
  -> boolean predicate -> ConfigureCanvasDvtNode -> Model Apply
```

The pending editor derives field ordinals from the two input schemas before a
JOIN expression exists. It uses the same formula compiler, provider and mapped
Input restrictions as the configured editor. Opening and cancelling leave the
operation pending. Invalid results and changes to either input invalidate the
submission. A valid predicate configures the working copy and the Model
transaction owns Apply.

In JOIN Output, exclusion targets the selected field identity. An imported JOIN
can expose two fields with the same alias. Removing one may prune its forwarded
copies from intermediate operations and rebase their input ordinals in the same
semantic edit. Preserve the surviving field IDs and the final Model output.
Reject the edit atomically if an expression still references the removed field,
a set operation needs the input schema, or the removal changes the final output.

- A valid focused alias followed by pointer Close causes no PUT. Reopening is
  passive and SQL is enabled.
- Closing after an acknowledged alias preserves that accepted change.
- Closing an inspector during a separate staged Model transaction retains the
  central Apply/Cancel contract.
- Selecting the final Output card during a staged edit opens the Model
  inspector by pointer or keyboard and retains the operation's pending inputs.
- SQL projection starts only on its explicit action. Late results remain bound
  to their original relation, Model, scope and semantic digest.
- Generated SQL retains original/readable presentation, simplification evidence,
  exactly the requested GET calls and no implicit writes or runs.

Behavioral proof belongs to `CanvasRelationalTreeWorkbench.model-composition.test.tsx`,
`CanvasRelationalTreeWorkbench.draft-output.test.tsx`,
`CanvasRelationalTreeWorkbench.apply.test.tsx`, `CanvasModelSqlOutput.test.tsx`,
`canvas-model-sql-authoring.cy.ts` and `canvas-relational-workbench-output-code.cy.ts`.
The [executed evidence](../../../../evidence/ED-20261117-model-sql-authoring.md)
records commands, failures, successful cases and the integration boundary.

## Governing sources

- [Workbench command/query catalog](canvas-workbench-command-query-catalog.md)
- [Workspace graph draft persistence](../../../../contracts/planner/workspace-graph-draft-persistence-v1.md)
- [Model SQL source and presentation](../../adapters/postgres-model-sql-source.md)
- [Command/query governance](../../../command-query-rail-governance.md)
