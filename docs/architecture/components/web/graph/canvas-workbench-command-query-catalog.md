---
title: Canvas Workbench Command And Query Catalog
status: Proposed
owner: Frontend / Architecture
last_reviewed: 2026-11-08
planning_type: architecture
---

# Canvas Workbench Command And Query Catalog

## Purpose

File-owned Sources and Models may have repeated visual placements through
`PersistCanvasLayout` / `GetCanvasLayout`. The layout stores instance/resource
IDs and coordinates, never a copied semantic graph. The existing contextual
graph query resolves current definitions; inspection and execution use the
original resource identity. A fresh authorized project query and completed
layout hydration admit drops; stale, missing, unsupported and foreign resource
IDs reject. Removing one placement cannot remove a definition or a sibling.
This layout capability does not grant edge editing or SQL writes. The rationale
and current/target diagram are in the Code workspace component guide.

Native file-model instances use the existing `CreateCanvasNode` and
`SaveWorkspaceGraphDraft` rails, distinct from resource layout placements.
Definitions retain scoped references and assigned output IDs; placements are
independent cards with no automatic dependencies. Protected
`PreviewCanvasTransformRows` and `PreviewPlan` collaborate with the existing
native dbt analyzer through a model-producer application port. File-view
authorization, current authority/revision/schema and the provider connection
must resolve before compiling selected producers. This adds no SQL write rail,
file mutation, endpoint or second graph authority.

This catalog is the Web Graph bounded-context C&Q list for the Canvas
workbench, Canvas route placement, project resource discovery, route-local
layout preferences, and project-snapshot file handoff.

It exists to keep product intent out of routes, components, plugin manifests,
and Cypress helpers. Those surfaces implement rails; they do not define new
product semantics.

## Governing Sources

- `AGENTS.md`
- `docs/planning/status/governance-document-rule-inventory.md`
- `docs/architecture/command-query-rail-governance.md`
- `docs/architecture/fowler-opportunity-planning-governance.md`
- `docs/architecture/components/web/graph/canvas-layout-persistence-component.md`
- `docs/architecture/components/web/graph/canvas-project-snapshot-component.md`
- `docs/architecture/components/web/graph/canvas-shell-component.md`
- `docs/planning/proposals/mandatory/frontend-and-ux/canvas-workbench-fowler-remediation-plan-20260504.md`

## Bounded Context

Bounded context: Web Graph Canvas Workbench.

DDD ownership rules:

- Shell navigation owns global workbench destinations only.
- Canvas graph presentation owns the contextual graph surface and operational
  route-local projections; retired workbench-tab placement no longer defines
  product navigation.
- Plugin contribution registry owns static placement registration policy.
- Canvas layout presentation owns viewport and node-coordinate projection.
- Canvas viewport presentation owns route-local visual preferences such as grid
  visibility, grid color, and snap-to-grid.
- Project workspace I/O owns project snapshot file validation, export read
  models, and import commands before imported data can become workspace draft
  authority.
- Project workspace explorer owns discovery of existing project resources. It
  does not own new node-type creation.
- Project canvas lifecycle owns the worksheet list inside one project draft:
  create, select, rename, property updates, and delete. It does not create
  global shell navigation or replace the active worksheet as a side effect of
  creating another worksheet.
- Canvas resource attachment owns compatibility policy when an existing
  project resource is attached to a graph object or selected card.
- Protected authoring draft owns graph meaning. It does not own local layout
  preferences or workbench tab placement.

<!-- markdownlint-disable MD060 -->

## Contextual surface composition ownership

`RenderCanvasContextualGraphSurface` retains its existing authority. The
`GH-3561-CANVAS-SHELL-CONCERNS` design separates presentation concerns without a
new command, query, DTO, or data-acquisition path:

- `CanvasShell` composes the existing layout contracts and contextual dialogs.
- `canvasShellNodeProjection` projects card actions and already-observed run
  evidence without React, stores, or service calls. Workspace paths are resolved
  once by `canvasWorkspaceFilePath`; the Code contribution owner reuses it.
- `useCanvasModelSelection` owns the selected Model tab; protected leave/apply
  decisions remain in the existing `useCanvasModelNavigation` inside the editor.
- `useCanvasCodeWorkbench` owns Code scope and flush-on-close, while
  `useCanvasOperationDataTab` owns the existing drawer tab and portal host.
- `useCanvasWorkbenchFocus` shares opener capture/restoration between editors.

Pure card decisions are tested without mounting the shell. DOM tests retain the
observable editor lifecycle, permissions, focus, query revision, and drawer
contracts. TypeScript import-boundary checks prevent card policy or acquisition
from moving back into the shell.

```mermaid
flowchart LR
  Route[Route-owned contracts] --> Shell[CanvasShell composition]
  Route --> Cards[Pure card projection]
  Cards --> Shell
  Shell --> Model[Model selection and existing leave guard]
  Shell --> Code[Scoped Code workbench and flush]
  Shell --> Data[Operation data drawer host]
  Model --> Focus[Shared opener focus]
  Code --> Focus
```

## Canvas card gesture admission

The [current Model view navigation policy](../appshell/model-view-navigation.md)
supersedes delayed, mutually exclusive pointer inspection. The first admitted
click selects and dispatches `InspectCanvasNode` immediately. A native double
click invokes a genuine Model-open action once; its first click may inspect.
Sources and file-backed dbt models retain inspection without acquiring a fallback
open or creation action. Properties retains Code and its permission guards.

The shell composes one gesture owner. Embedded controls, default-prevented,
modified and consumed drag clicks remain excluded. There is no pending-click
timer or document-wide gesture listener. The existing keyboard router uses the
shell's open/inspect capability: Enter opens an eligible Model or inspects
directly. Controls retain their own keys.
This changes no execution selection, file authority or command permission and
adds no rail, navigation store or data-acquisition path.

## Explicit removal in the project explorer

Use DeleteProjectCanvas on the active Flow. Closing its tab is a navigation
gesture. Removal requires the named Flow to remain active, edit access,
a writable and synchronized project draft and a second Flow. The preview
names the successor and counts the definitions in the selected document.
Use the next sibling, or the preceding one for the final tab, in project
order independent of filters or closed tabs. No other workspace is edited.
The deletion must be refused if a remaining workspace would lose a producer
or if the current inspector has uncommitted changes. A closed document or
a stale confirmation cannot act on a different document.

SaveWorkspaceGraphDraft owns the conditional write, including its existing
warehouse source reconciliation. Explain the effect on generated source
declarations when those are present. Previously committed files in Git
and physical database relations remain untouched. Replace the local draft,
activate the successor and restore its positions only upon acknowledgement.
Report the outcome through the existing scoped operation history. A
conflict, failed write or cancellation cannot acknowledge a removal.

## Single project catalogue

The single Elements activity presents independently collapsible Connections and
Models sections. Models form one catalogue with one base icon; Source is an
independent property badge, never a second entity type or section. The read-model
adapter translates the existing explicit source resource discriminant (or an
admitted legacy source kind when no more precise resource discriminant exists).
It must not infer Source from the input role, SQL, dbt origin or a physical
connection: seeds also have the input role, and valid logical models can remain
unbound. This is presentation adaptation, not a backend migration or a persisted
`isSource` field.

Connection management and model creation delegate to the existing import Wizard
and `CreateCanvasAuthoringNode` adapters. The import action retains the existing
`ImportWarehouseSources` command. Available connections, registered model
definitions and placed instances remain distinct. The native definition adapter
excludes occurrence references; equal names do not imply equal identity. File
definitions deduplicate only by their explicit Canvas owner and unique resource
ID. Repeated placement uses the existing guarded command and never creates a
SQL file per placement.

Connections are shared project resources queried once through the existing
`IWarehouseSourceImportPort.listWarehouseConnections` boundary and a registered
React Query key containing the granted tenant, project and environment. The
sidebar, import Wizard and manual-source Inspector share this query. Create and
rename receipts update and invalidate only their captured scope. A late response
or receipt from one scope cannot populate or select a connection in another.
The connection DTO exposes only ID, name, type and database; listing does not
test health. Counts require a successful snapshot, and empty, unavailable,
loading, denied and refresh-error states remain distinguishable. No credentials
or connection configuration are copied into model rows.

New authoring definitions reserve identities from the canonical catalogue,
including unplaced definitions, and from immediately admitted placements. The
existing `CreateCanvasAuthoringNode` allocator must not reuse a registered
definition ID. Visible cards determine placement only; they do not determine
which identities are available. Placing an existing definition remains a
separate instance action and preserves the registered definition.

Catalogue activation requests the existing `InspectCanvasNode` command and opens
right Properties. When its occurrence is outside the visible frame, reveal it
without changing the execution selection or creating an instance. Enter/Space
has the same inspection intent. Only catalogue
drag/drop uses the dropped graph position and existing guarded instance admission.
Disclosure and menus remain independent. The shared gesture arbiter inspects the
first click immediately; subsequent native clicks do not duplicate inspection.
Drag, replacement and unmount leave no delayed inspection to dispatch.

The [shared workbench frame](https://github.com/dunay2/dvt/issues/4490#issuecomment-7934058486)
places one strip of open documents immediately above the editors, beside the
resizable project Explorer. The application header keeps project context and
route commands. Splitting the workbench, changing the active pane or opening an
activity preserves the document controls and the mounted editors. The Explorer
and strip share one layout. Neither calculates an offset from the other.
Inspector disclosure keeps the camera still while the selected card and its
actions fit. When the available space would hide a port, the camera reveals
the card with the smallest necessary correction, then restores the anchor on
close. In narrow panes the minimap yields to the card and its action rail.
The measured node includes the sample row reserved by `CanvasNodeShell`.
The frame adds horizontal port clearance only, with no second action row.

After Generate Model, `GetCanvasLayout` and `PersistCanvasLayout` retain the
position of a unique projection across a display-only SQL alias change. This
correspondence applies to the diagram only. Keep source identity, input order,
expressions and field types in the comparison. Never resolve ambiguous matches
by index, or modify semantic identities for layout.

The Flows section reads `ListProjectCanvases` for the granted workspace,
including project documents hidden by `CloseProjectCanvasTab`. Filter by title
without changing selection. Opening a Flow follows the same `SelectProjectCanvas`
and `SelectCanvasWorkbenchTab` activation as its tab. Use the document id to
deduplicate tabs. If a save, permission check or scope check fails, keep the
current document. Returning to the current Flow from a Model or SQL document
does not author a second project revision. Closing a tab only changes the
visible list. Removing a Flow is an explicit `DeleteProjectCanvas` command.

The same Flows collection owns **Save Flow** and **Git versions** (#4507).
The protected Workspace Graph Draft is the only project working copy.
The project canvas lifecycle reads `GetWorkspaceGraphDraft` and submits a
document change through the existing graph authoring port and
`SaveWorkspaceGraphDraft`. Saving captures the selected document's durable
graph, node positions and explicit layout. Ordinary pan, zoom and tab changes
remain session actions. A confirmed save can request a separate
`CommitWorkspaceFileVersion` for exactly that revision. Report Git failure
separately if the project save succeeded.

[Workspace Version Control](../code-workbench-workspace-files-component.md)
owns history, immutable content and publication. History and preview use
file and graph read grants for the same tenant, project and environment.
Opening a version cannot select, save, execute or publish a graph. To replace a
Flow, first show its read-only graph and request confirmation. Require graph
write access and a clean, still-current draft revision. Reject foreign
identities, missing or stale references, dirty working sets and loss of a
producer used by another Flow. Preserve all unrelated documents. Cancelling
has no write effect. `DeleteProjectCanvas` remains the only Flow deletion
command. The separate Views collection and view-file deletion rail are retired.

The explicit Semantic/SQL browsing mode is a separate navigation intent through
`SelectCanvasWorkbenchTab`. Its icon reveals the existing project list and opens
the requested surface for the current eligible Model, the last accepted Model
in the same workspace and Canvas, or the first eligible visible catalog result,
in that order. With no eligible result the catalog handles its empty or
unavailable state. Preserve an explicit Source or file inspection through its
supported capability. Resolve a definition's
existing occurrence context without allocating one, and ask when several
contexts are possible. Other resources retain `InspectCanvasNode` and their
actual Code capability. The [Model view contract](../appshell/model-view-navigation.md)
owns this mode, retained drafts, focus and negative proof. Normal catalog
inspection and drag placement keep the behavior described above.

Instances reference one registered definition and retain their own placement
identity, name and position. They do not create a consumer Read, copy the model
document or add a dependency edge to the original. The shared contract resolves
configuration and query-time input context from the definition. Derived input
context is neither persisted nor displayed as automatic Canvas connections.
Occurrence references are excluded from definition discovery.

Presentation invalidation follows changed nodes and their consumers through the
previous and current dependency graph, including shared-definition references.
Deleting or editing an unrelated card preserves the existing presentation object
and does not query its schema again. Affected cards retain their displayed fields
while pending; cancelled revisions cannot publish. This is local reuse within the
existing contextual graph query, not a new cache or mutation rail.
`ListWorkspaceFiles`, `GetWorkspaceFileContent` and `ProjectDbtGraphFromFiles`
remain scoped queries. Governed dbt file models use the existing instance
admission when the current Canvas permits creation; read-only or unavailable
admission remains disabled. The Code explorer owns file navigation.
The project Explorer uses the common dense UI typography roles from
`styles/fonts.css`: UI for names, headings and search (the shell's 12 px control
scale), caption for secondary metadata (11 px), and micro for badges/counts
(10 px). This supersedes the initial 14/12 content-role choice without resizing
the application's content typography. It retains one common Model icon, an informational Source
badge and an optional SQL file-format label. The latter is derived only from an
actual accepted `.sql` file path, independently of Source, plugin, connection or
execution readiness. A logical inline SQL definition without such a file must
not acquire that file-format label. Names remain the primary collapsed row
content; actual secondary metadata stays in the accessible name/title, search
and progressive detail. The Graph adapter supplies contextual Explorer/Project
heading copy, while the internal Model catalogue keeps its existing heading and
activity semantics. This adds no global theme, fixed dock width or preview
wrapper. [Compact presentation refinement](https://github.com/dunay2/dvt/issues/3765#issuecomment-6728465872),
[shared UI typography](https://github.com/dunay2/dvt/issues/3765#issuecomment-6728952540).

The existing shared list owns model search, result counts, selection highlight
and detail disclosure as separate presentation states. Search uses names and
actual metadata, including the localized Source property. A sibling disclosure
button can inspect metadata even when placement is unavailable; it must not
activate, drag or open Properties. Native keyboard activation retains the
existing inspection command. The first pointer click inspects immediately; a
catalogue double-click sequence never creates an instance or opens a Model.
Section and detail controls expose coherent `aria-expanded` and
`aria-controls`. The dock retains the existing layout-state owner and resize
persistence. The Model's internal relational input catalogue keeps its own
existing owner. [Unified catalogue design and negative tests](https://github.com/dunay2/dvt/issues/3765#issuecomment-6727884137).

The interaction owner stores one scoped Inspector target: an actual canonical
node ID or a dbt file binding plus unique ID. The facade derives a canonical ID
for existing graph consumers; file targets are not inserted into the draft or
execution selection. Current catalogue definitions remain inspectable without a
placed card or placement permission. Unsupported unplaced transform mutation
stays read-only under the existing authoring guard. A conditional file adapter at
the existing right workbench resolves the independently current project-root
authority and renders real read-only metadata and file Code contributions. It
does not replace the catalogue's graph array, allocate executable identities,
copy connection configuration or add a query/cache/store. Scope, binding, root
and confirmed membership revocation fail closed. Existing explicit tab requests
and Overview request epochs remain authoritative.
[Inspection intent and boundaries](https://github.com/dunay2/dvt/issues/3765#issuecomment-6729355692).

### Worksheet links to a saved Flow

`SelectProjectCanvas` admits a worksheet link only for the current tenant, project
and environment. A unique Flow id and a model belonging to that Flow are required.
A direct SQL session may request just the Flow with an explicit `open=flow`
discriminator and no model. It reads the same authorized draft catalogue until
the retained workbench publishes the project session. A link omitting the model
without this discriminator is invalid.
The route performs no write when it already owns the destination. Otherwise the
selection command verifies the model against the destination workspace before
the guarded revision write. The workbench waits for that Flow's graph, then
dispatches the existing model selection once. A new navigation supersedes a
pending continuation. The Run return path keeps its own authority checks.

An invalid scope, foreign model, read-only switch or failed save retains the
request and offers retry or an explicit return to the current Flow. A retry
checks the current scope and revision again. No link may prepare a preview or
start a Run. Tests cover both navigation directions, same-Flow reload, rejection
before a write, failed persistence, stale completion and StrictMode replay.

After the destination has been displayed, leaving it consumes the worksheet
link once per admitted navigation identity. Mark that departure before replacing
the URL. A pending session or context loader may cause the editor to render
again, but must never restart the same replacement or reselect the old model.
A later link receives its own admission. The browser proof must exercise the
real return from a saved model to Flow and SQL.

## C&Q Summary

### Existing transform preview projection boundary

`PreviewCanvasTransformRows` remains the existing `CanvasTransformDataSample`
query declared by [GH-3237](https://github.com/dunay2/dvt/issues/3237). PostgreSQL
producer composition is internal to that rail and its existing `PreviewPlan`,
`CompilePlan`, and `StartRun` consumers; it introduces no new command, query,
authorization path, or public package API.

Inside a native Model, Read cards in the existing canonical
`connectedModelRelationIds` inventory use that same selected-relation query. This
includes dbt model inputs. They retain the displayed model name and the existing
saved-revision, output-plan, readiness and permission guards. Physical Source
cards keep their governed physical-source query; missing source references never
become guessed model inputs. Selecting a card does not execute either query.

Model samples use a revision of their own effective query context: the target,
its shared definition, and its upstream inputs and bindings. An unrelated
placement, another branch, or a downstream consumer does not invalidate ready
rows or an in-flight response and does not issue another query. Changes to that
query context, target removal, or a Canvas change still invalidate the sample;
the existing saved-digest and response-admission guards remain mandatory.
Context revisions are resolved only for requested samples and reused within the
current graph snapshot. An unavailable current context opens the existing error
state without saving or querying; an obsolete action cannot open it.

Selected-relation PostgreSQL projection validates the physical inputs actually
used by that projection. An authorized dbt-model Read can have no physical
inputs of its own while another branch of the enclosing Model uses a physical
Source. That unrelated available Source does not create a physical-input
requirement for the selected Read. Complete operational publication retains its
existing full-source coverage check; used physical inputs retain the same exact
reference, schema and table checks. Producer authorization, current compilation,
field identity, connection and saved/output-plan admission remain upstream
requirements. This decision belongs to the existing API projection caller,
not to a weaker coverage predicate or another preview rail.

An operation selected for Preview can emit distinct fields with the same
display name, such as both keys of a Join. PostgreSQL assigns stable aliases
to repeated result names in that sample and uses them in the sample columns
and ordering. Field order and identity come from the selected relation.
Full model publications continue to require unique output names.

### Default JOIN operands

The existing `ConfigureCanvasDvtNode` authoring rail proposes operands from
compatible fields. It gives exact unqualified names and aliases priority,
then compares case and common separators, then compares names with an
`id` prefix or suffix. A qualified display label remains presentation
metadata. The same matcher serves the initial JOIN, staged JOIN and operation
replacement. The existing compatible fallback remains an editable proposal.
An explicit predicate or a CROSS JOIN retains its existing semantics.

```mermaid
flowchart LR
  Inputs[Current compatible operands] --> Exact[Exact field name or alias]
  Exact -->|No match| Folded[Compare case and separators]
  Folded -->|No match| Identifier[Compare ID prefix and suffix]
  Identifier -->|No match| Fallback[Existing compatible fallback]
  Exact --> Proposal[Editable JOIN predicate]
  Folded --> Proposal
  Identifier --> Proposal
  Fallback --> Proposal
```

Producer composition builds AST and projection metadata first. Internal producer
bindings carry AST, ordering, output, and source metadata without SQL text. SQL
serialization occurs once for the requested target at the existing public async
projection boundary, which still returns AST, SQL, ordering, and projection
metadata. No optional or placeholder SQL value represents an intermediate result.
The AST construction helper remains internal to the package.

```mermaid
flowchart LR
  Admission[Existing scoped producer-closure admission] --> Producers[Compose producer AST and metadata]
  Producers --> Target[Requested target AST and metadata]
  Target --> Render[Existing PostgreSQL renderer once]
  Render --> Result[Existing public projection result]
```

This Split Phase boundary preserves protected closure and source/connection
admission, selected relation semantics, ordering, nullability, and error
propagation. Shared producers retain the existing closure memoization. Package
tests count calls through the real renderer, prove AST/SQL/metadata parity and
input immutability, and retain renderer and invalid-closure failures. The existing
API preview consumer proves that the query still executes its selected producer
projection. No wall-clock speedup follows solely from reduced render counts.

### Catalog

| Rail                                  | Type    | Status   | Bounded context               | DDD owner                            |
| ------------------------------------- | ------- | -------- | ----------------------------- | ------------------------------------ |
| `ListShellNavigationItems`            | query   | accepted | Web shell navigation          | `ShellNavigationReadModel`           |
| `ListCanvasWorkbenchLogEntries`       | query   | accepted | Canvas workbench presentation | `CanvasWorkbenchLogEntriesReadModel` |
| `SetOperationalDrawerTabVisibility`   | command | accepted | Canvas workbench presentation | `OperationalDrawerTabVisibility`     |
| `RequestCanvasExecutionScope`         | command | accepted | Canvas workbench presentation | `CanvasExecutionScopeRequest`        |
| `RegisterPluginViewPlacement`         | command | accepted | Plugin contribution registry  | `PluginViewPlacementRegistration`    |
| `PersistCanvasLayout`                 | command | accepted | Canvas layout presentation    | `CanvasLayoutProjection`             |
| `GetCanvasLayout`                     | query   | accepted | Canvas layout presentation    | `CanvasLayoutProjection`             |
| `ConfigureCanvasViewportPreferences`  | command | accepted | Canvas viewport presentation  | `CanvasViewportPreferences`          |
| `FocusCanvasGraphNode`                | command | accepted | Canvas viewport presentation  | `CanvasViewportNodeFocus`            |
| `ResolveCanvasContextMenu`            | query   | accepted | Canvas interaction surface    | `CanvasContextMenuModel`             |
| `ProjectGraphNodeCardReadModel`       | query   | accepted | Canvas graph presentation     | `CanvasGraphPresentation`            |
| `ProjectCanvasRelationalTree`         | query   | accepted | Canvas semantic inspection    | `CanvasRelationalTreeProjection`     |
| `CreateCanvasAuthoringNode`           | command | accepted | Canvas workbench authoring    | `CanvasNodeAdmissionCommand`         |
| `CreateCanvasEdge`                    | command | accepted | Canvas workbench authoring    | `CanvasAuthoringGraph`               |
| `RemoveCanvasEdgeFromContext`         | command | accepted | Canvas graph lifecycle        | `CanvasEdgeRemovalChange`            |
| `ConfigureCanvasDbtNode`              | command | accepted | Canvas workbench authoring    | `DbtNodeAuthoringMetadata`           |
| `ConfigureCanvasDvtNode`              | command | accepted | Canvas workbench authoring    | `DvtNodeAuthoringMetadata`           |
| `SelectDbtModelOrigin`                | command | accepted | Canvas workbench authoring    | `DbtSourceRelationshipSelection`     |
| `ListProjectCanvases`                 | query   | accepted | Project canvas lifecycle      | `ProjectCanvasCatalog`               |
| `CreateProjectCanvas`                 | command | accepted | Project canvas lifecycle      | `ProjectCanvasLifecycle`             |
| `SelectProjectCanvas`                 | command | accepted | Project canvas lifecycle      | `ProjectCanvasSelection`             |
| `CloseProjectCanvasTab`               | command | accepted | Project Canvas navigation     | `ProjectCanvasTabs`                  |
| `RenameProjectCanvas`                 | command | accepted | Project canvas lifecycle      | `ProjectCanvasIdentity`              |
| `UpdateCanvasProperties`              | command | accepted | Project canvas lifecycle      | `ProjectCanvasProperties`            |
| `DeleteProjectCanvas`                 | command | accepted | Project canvas lifecycle      | `ProjectCanvasLifecycle`             |
| `ListProjectWorkspaceResources`       | query   | accepted | Project workspace explorer    | `ProjectWorkspaceResourceCatalog`    |
| `AttachProjectResourceToCanvasObject` | command | accepted | Canvas workbench authoring    | `CanvasResourceAttachmentPolicy`     |
| `GenerateDbtWorkspaceArtifacts`       | command | accepted | Project workspace I/O         | `DbtWorkspaceArtifactProjection`     |
| `BuildDbtPlannerGraphSource`          | query   | accepted | Canvas execution projection   | `DbtCanvasGraphSourceProjection`     |
| `RecordCanvasFowlerCanon`             | command | accepted | Canvas governance             | `CanvasFowlerCanon`                  |
| `ClassifyCanvasFowlerDisposition`     | query   | accepted | Canvas governance             | `CanvasFowlerDisposition`            |
| `ExportProjectSnapshot`               | query   | proposed | Project workspace I/O         | `ProjectSnapshot`                    |
| `ValidateProjectImport`               | query   | proposed | Project workspace I/O         | `ProjectSnapshotImportReadModel`     |
| `ImportProjectSnapshot`               | command | proposed | Project workspace I/O         | `ProjectSnapshotImport`              |

## Detailed Catalog

| Rail                                  | Intent                                                                                                                                                                       | Input value objects                                                                                                                               | Output                                                                                                                                                                                     | Application port                                                  | Adapter surface                                                                                                                                                                       | Scope and auth                                                                                                                                                                                                                                                                 | Negative tests                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ListShellNavigationItems`            | Return global shell destinations.                                                                                                                                            | enabled runtime capabilities, plugin view placements                                                                                              | `ShellNavigationReadModel`                                                                                                                                                                 | Shell runtime query port                                          | `getShellNavigationViews(...)`, `buildShellNavigationModel(...)`                                                                                                                      | plugin availability only; no tenant data                                                                                                                                                                                                                                       | workbench-tab placements cannot enter shell nav; disabled plugins omitted                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `ListCanvasWorkbenchLogEntries`       | Return route-local Canvas operational log entries for readiness, draft, plan/run, permission, and selection posture.                                                         | `CanvasDraftPresentationState`, `CanvasDraftAccessPosture`, `CanvasShellToolbar`, `CanvasShellPanels`, `CanvasShellGraph`                         | `CanvasWorkbenchLogEntriesReadModel`                                                                                                                                                       | Canvas workbench log query port                                   | `buildCanvasWorkbenchLogEntries(...)`, `CanvasWorkbenchLogPanel`                                                                                                                      | active Canvas route; no backend or protected-draft mutation                                                                                                                                                                                                                    | empty or duplicate messages are omitted; user-visible blocking states remain warning/error entries; log tab cannot become shell navigation or fake historical event storage                                                                                                                                                                                                                                                                                                                                                        |
| `SetOperationalDrawerTabVisibility`   | Hide one operational drawer tab or restore one hidden tab while preserving its contributed panel state.                                                                      | tab id, visibility intent, ordered contributed tabs                                                                                               | updated `OperationalDrawerTabVisibility` and deterministic active tab                                                                                                                      | operational drawer command port                                   | `useOperationalDrawerContributionStore`, `OperationalDrawerTabStrip`                                                                                                                  | route-local browser state; no graph, run, data, or contribution mutation                                                                                                                                                                                                       | unknown tabs are ignored; closing the active tab selects an adjacent visible tab; every tab may be hidden; selecting or restoring a hidden tab reveals it; closing never deletes panel state                                                                                                                                                                                                                                                                                                                                       |
| `RequestCanvasExecutionScope`         | Focus scope controls from read-only Canvas.                                                                                                                                  | `CanvasDraftAccessPosture`, shell scope controls                                                                                                  | focused scope control or no-op                                                                                                                                                             | Canvas route command seam                                         | `CanvasReadOnlyBannerView`, `focusWorkspaceScopeControls`                                                                                                                             | browser focus only; no graph/run mutation                                                                                                                                                                                                                                      | plan/run stay disabled; absent controls do nothing                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `RegisterPluginViewPlacement`         | Register one explicit visual placement for a plugin view.                                                                                                                    | `ViewPlacement`, plugin contribution metadata                                                                                                     | accepted static placement or registration error                                                                                                                                            | Plugin registry composition port                                  | static plugin contribution modules                                                                                                                                                    | plugin enabled/available state                                                                                                                                                                                                                                                 | missing placement, duplicate tab ID, duplicate route ID, and invalid scope fail closed                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `PersistCanvasLayout`                 | Persist route-local viewport, card coordinates, or Source Inspector list order.                                                                                              | layout key, node position map, viewport, Inspector node/list identities, hydration state                                                          | updated `CanvasLayoutProjection`                                                                                                                                                           | Canvas layout command port                                        | `useCanvasLayoutPersistence(...)`, `canvasInteractionStore`, Source Inspector panels                                                                                                  | route-local browser persistence, no backend draft write                                                                                                                                                                                                                        | pre-hydration coordinate writes queued; pending graph query blocks viewport persistence; stale React Flow arrays cannot overwrite dragged payload; Inspector order cannot mutate Source metadata or graph edges                                                                                                                                                                                                                                                                                                                    |
| `GetCanvasLayout`                     | Restore route-local layout projection.                                                                                                                                       | layout key, hydrated local store                                                                                                                  | `CanvasLayoutProjection`                                                                                                                                                                   | Canvas layout query port                                          | `canvasInteractionStore` hydration, `useCanvasViewportGraphModel(...)`, `useCanvasInspectorListOrder(...)`                                                                            | local browser persistence keyed by workspace                                                                                                                                                                                                                                   | protected draft reload cannot overwrite existing local positions; stale or duplicate Inspector identities are reconciled without mutating Source or graph truth                                                                                                                                                                                                                                                                                                                                                                    |
| `ConfigureCanvasViewportPreferences`  | Change Canvas background, grid visibility, grid size, grid color, snap-to-grid, impact-overlay visibility, and Explorer disclosure/width preferences.                        | `CanvasViewportPreferences` and Explorer layout value objects                                                                                     | updated visual preference state                                                                                                                                                            | Canvas viewport preference command port                           | `CanvasExplorer`, `CanvasExplorerViewMenu`, `CanvasSettingsDialog`, `WorkbenchPropertiesWindow`, `uiLayoutStore`, `canvasInteractionStore`, `CanvasViewport`, `useCanvasOverlayModel` | browser-local UI preference; Explorer layout is shared by Canvas and Model; no protected draft authority                                                                                                                                                                       | Settings Cancel, close, and Escape dispatch no changes; Explorer modes expanded/collapsed/closed and bounded percentage width persist through reload; legacy visibility migrates; invalid resize and unchanged transitions perform no writes; Explorer mount/disclosure never authors drafts or fits the graph; invalid colors normalize; hidden grid does not disable dragging or node creation; snap changes coordinates only; disabling Impact skips impact traversal and decoration without disabling runtime or cost overlays |
| `FocusCanvasGraphNode`                | Center one rendered Canvas node from an explicit minimap or graph-search navigation intent.                                                                                  | node id, current rendered-node projection, selection capability                                                                                   | one-node viewport reveal plus optional selection changes                                                                                                                                   | Canvas viewport node-focus command port                           | `canvasViewportNodeFocus.ts`, `useCanvasGraphSearchActivation.ts`, `CanvasViewport.tsx`, `CanvasViewportSurfaceView.tsx`                                                              | route-local presentation only; no graph, coordinate, layout, backend, or protected-draft mutation                                                                                                                                                                              | unknown or stale node ids produce no effects; read-only posture reveals without selection mutation; programmatic focus is not persisted as manual viewport movement; minimap background pan and zoom remain available                                                                                                                                                                                                                                                                                                              |
| `ResolveCanvasContextMenu`            | Return the app-owned contextual action read model for a Canvas background, edge, or node-shell gesture.                                                                      | `CanvasContextMenuTarget`, `CanvasNodeContextMenuTarget`, active authoring node catalog, effective graph mutation posture                         | `CanvasContextMenuModel` or `CanvasNodeContextMenuModel`                                                                                                                                   | Canvas interaction query seam                                     | `canvasInteractionCommandSurface.ts`, `CanvasViewport.tsx`, `canvasNodeContextMenuModel.ts`, `DbtNodeComponent.tsx`                                                                   | route-local presentation only; mutation actions are absent unless graph mutation is allowed; node inspection stays available                                                                                                                                                   | read-only posture returns inspect-only node actions and no mutating actions; pane target returns node creation only; edge target returns edge actions only; node target returns node actions only                                                                                                                                                                                                                                                                                                                                  |
| `ProjectGraphNodeCardReadModel`       | Project authorized canonical node identity and optional Source database identity into the graph card; opening or closing its disclosure changes presentation state only.     | authorized `CanonicalNode`, registered `GraphNodeCardStrategy`, disclosure state and focus target                                                 | `ProjectGraphNodeCardReadModel` with optional database identity disclosure                                                                                                                 | Graph node card projection query                                  | `buildGraphNodeCardReadModel`, `GraphNodeCardView`, registered graph-node card strategies                                                                                             | authorized Canvas graph projection under `graph-draft` or `dbt-project-files` authority; exposes database, current governed connection name, schema and database user already resolved on the node, never credentials or secrets; disclosure makes no catalog or provider call | missing or stale node closes the disclosure; non-Source or partial identity omits the control under either authority; credential references and secrets never render; unsupported provider keeps generic identity; Escape and outside activation close and return focus; read-only permits safe inspection without mutation                                                                                                                                                                                                        |
| `ProjectCanvasRelationalTree`         | Project the exact canonical relation-level structure of one DVT Transform for inspection without creating another semantic authority.                                        | authorized Transform `CanonicalNode`, canonical Substrait semantic document with DVT sidecar, connected dependency topology                       | immutable `CanvasRelationalTreeProjection` with stable semantic identities, deterministic structural locators, ordered operators, output summary, and participating/pending/missing inputs | Canvas relational-tree query port                                 | `projectCanvasRelationalTree(...)`; later consumed by the global relational workbench                                                                                                 | current authorized Canvas draft; read-only and local; never persists semantic bytes, visual selection, paths, or layout                                                                                                                                                        | invalid authority returns one explicit failure; pending topology never fabricates a relation child; missing topology remains explicit; unsupported valid relations remain bounded and inspectable; duplicate display names never resolve identity                                                                                                                                                                                                                                                                                  |
| `CreateCanvasAuthoringNode`           | Admit one governed authoring node kind into the Canvas draft graph, optionally at a caller-owned viewport position.                                                          | `NodeKindRegistration`, optional flow position                                                                                                    | admitted canonical node and updated draft/session projection                                                                                                                               | Canvas node authoring command seam                                | `canvasAuthoringNodeCommand.ts`, `useCanvasAuthoringNodeCreationHandlers.ts`                                                                                                          | graph edit permission plus active runtime admission                                                                                                                                                                                                                            | unavailable node kind, read-only posture, duplicate node id, and unsupported runtime catalog reject before draft or viewport effects                                                                                                                                                                                                                                                                                                                                                                                               |
| `CreateCanvasEdge`                    | Admit and create one compatible dependency when the user completes a node-to-node connection gesture; the gesture is the command intent and requires no second confirmation. | React Flow connection, visible canonical nodes and edges, plugin port compatibility policy                                                        | accepted edge transaction and updated draft/session projection                                                                                                                             | Canvas edge authoring command seam                                | `canvasConnectionAggregate.ts`, `canvasEdgeAdmissionTransaction.ts`, `useCanvasEdgeCommandRunner.ts`, `useCanvasEdgeAuthoringHandlers.ts`                                             | graph edit permission plus active plugin connection policy                                                                                                                                                                                                                     | missing endpoints, unsupported direction or node kinds, duplicate dependency, cycle, and read-only posture reject without creating an edge                                                                                                                                                                                                                                                                                                                                                                                         |
| `RemoveCanvasEdgeFromContext`         | Remove an editable edge selected by direct selection or an edge context-menu gesture through its existing semantic or graph edge-change lifecycle.                           | edge id and projected removal capability from the Canvas edge presentation                                                                        | semantic column command or `CanvasEdgeRemovalChange` consumed by `canvasGraphLifecycle.edge`                                                                                               | Canvas edge lifecycle command seam                                | `canvasInteractionCommandSurface.ts`, `CanvasViewport.tsx`, `CanvasDependencyEdge.tsx`, `useCanvasControllerReadModel.ts`, `useCanvasEdgeChangeHandlers.ts`                           | graph edit permission plus the edge's projected removal capability                                                                                                                                                                                                             | read-only posture and non-editable derived lineage cannot be deleted; unknown graph edge ids become lifecycle no-op through the existing React Flow edge-change path                                                                                                                                                                                                                                                                                                                                                               |
| `ConfigureCanvasDbtNode`              | Edit dbt export and round-trip metadata on the shared Source/Model profile without accepting projected SQL as model authority.                                               | selected `CanonicalNode`, `DbtNodeAuthoringMetadata`, connected-origin column catalog                                                             | updated Canvas draft node override                                                                                                                                                         | Inspector and shared card command seam                            | `CanvasInspectorAuthoringSection`, `DbtAuthoringFields`, `canvasDbtAuthoringModel`, `createDbtModelArtifactProjector`, graph-node column controls                                     | current Canvas draft and active runtime policy                                                                                                                                                                                                                                 | blank required fields, unsupported materialization, unknown or duplicate selected columns, projected-SQL writes, and read-only posture reject; core Canvas cannot invent plugin-specific model-definition rules                                                                                                                                                                                                                                                                                                                    |
| `ConfigureCanvasDvtNode`              | Edit stable DVT Source binding/presentation, canonical Transform Substrait operations, output inclusion/order/structure, and sink materialization metadata before preview.   | selected `CanonicalNode`, typed `DvtNodeAuthoringMetadata`, `CanvasColumnMappingSource`, `CanvasColumnMappingTarget`, and stable field identities | updated Canvas draft node override with one canonical semantic revision                                                                                                                    | Inspector and card authoring command seam                         | `CanvasInspectorAuthoringSection`, focused DVT authoring modules, canonical projection commands, graph-node column controls                                                           | current writable Canvas draft and active runtime policy                                                                                                                                                                                                                        | Source transforms, removed SQL/VTX1 authority, unknown or nested-only field targets, stale or read-only drafts, unsupported expressions/plan shapes, incompatible mappings, unsupported sink policy, and partial structured-output removal reject                                                                                                                                                                                                                                                                                  |
| `SelectDbtModelOrigin`                | Select the dbt source/model relation that feeds a model card.                                                                                                                | selected model node, visible dbt nodes, visible dbt edges                                                                                         | selected origin id or explicit blocker                                                                                                                                                     | Inspector authoring command seam                                  | `canvasDbtAuthoringModel`, `CanvasInspectorAuthoringSection`                                                                                                                          | visible connected dbt graph only; no database catalog authority                                                                                                                                                                                                                | missing or disconnected selected origin blocks generated artifacts and preview                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `ListProjectCanvases`                 | Return every worksheet/canvas stored in the current project draft.                                                                                                           | protected draft canvas workspaces, active canvas id, registered runtime kinds                                                                     | `ProjectCanvasCatalog` rows with active marker                                                                                                                                             | Canvas lifecycle query seam                                       | `canvasProjectCanvasLifecycle`, `canvasWorkspaceExplorerModel`, Explorer                                                                                                              | current project draft; read-only query                                                                                                                                                                                                                                         | missing draft returns empty catalog; duplicate ids reject; unknown active id rejects                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `CreateProjectCanvas`                 | Add a new worksheet without deleting or replacing the current one.                                                                                                           | selected runtime template, current active graph payload, draft revision                                                                           | saved draft with new active empty canvas                                                                                                                                                   | Canvas lifecycle command seam                                     | `executeCreateCanvasDocumentCommand`, `saveGraphDraft(...)`                                                                                                                           | graph edit permission plus protected draft write permission                                                                                                                                                                                                                    | read-only, stale revision, unavailable template, and duplicate generated id reject                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `SelectProjectCanvas`                 | Switch active worksheet while preserving the current active graph.                                                                                                           | target canvas id, current active graph payload, draft revision                                                                                    | saved draft with selected active canvas                                                                                                                                                    | Canvas lifecycle command seam                                     | `executeSelectCanvasDocumentCommand`, `saveGraphDraft(...)`                                                                                                                           | graph edit permission plus protected draft write permission                                                                                                                                                                                                                    | missing target id, duplicate canvases, stale revision, and read-only reject                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `CloseProjectCanvasTab`               | Hide a saved Canvas from the current tab strip after an explicit close.                                                                                                      | Visible Canvas identity, active Canvas and adjacent visible Canvas                                                                                | Updated presentation and attributed Shell operation notice                                                                                                                                 | Canvas document navigation seam                                   | `useCanvasDocumentTabs`, guarded `SelectProjectCanvas` when closing the active tab                                                                                                    | The current workspace catalogue owns identity. Only selecting the adjacent Canvas uses the existing draft write authorization.                                                                                                                                                 | Last tab, unavailable navigation and rejected changes retain the visible tab. Closing a tab preserves the saved document and its catalogue entry.                                                                                                                                                                                                                                                                                                                                                                                  |
| `RenameProjectCanvas`                 | Rename the active worksheet from the Inspector.                                                                                                                              | active canvas id, non-blank title, draft revision                                                                                                 | saved draft with updated active canvas title                                                                                                                                               | Canvas lifecycle command seam                                     | `executeUpdateCanvasDocumentCommand`, Inspector canvas properties                                                                                                                     | graph edit permission plus protected draft write permission                                                                                                                                                                                                                    | blank title, missing active canvas, stale revision, and read-only reject                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `UpdateCanvasProperties`              | Update explicit canvas metadata such as execution environment and permission.                                                                                                | active canvas id, property patch, draft revision                                                                                                  | saved draft with updated active canvas properties                                                                                                                                          | Canvas lifecycle command seam                                     | `executeUpdateCanvasDocumentCommand`, Inspector canvas properties, Plan/Run execution scope                                                                                           | graph edit permission plus protected draft write permission                                                                                                                                                                                                                    | invalid environment, unsupported permission, stale revision, read-only reject, and Plan/Run ignoring the active canvas environment                                                                                                                                                                                                                                                                                                                                                                                                 |
| `DeleteProjectCanvas`                 | Remove the active worksheet and activate a remaining worksheet.                                                                                                              | active canvas id, fallback selection policy, draft revision                                                                                       | saved draft without deleted canvas                                                                                                                                                         | Canvas lifecycle command seam                                     | `executeDeleteCanvasDocumentCommand`, Inspector canvas properties                                                                                                                     | graph edit permission plus protected draft write permission                                                                                                                                                                                                                    | deleting the last canvas, missing active id, stale revision, and read-only reject                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `ListProjectWorkspaceResources`       | Return existing project resources for the Canvas Workspace Explorer.                                                                                                         | project/workspace context, canvas catalog, canonical node metadata, connector capability summary                                                  | grouped `ProjectWorkspaceResourceCatalog` rows for canvases, graph nodes, and schemas                                                                                                      | Workspace resource query port                                     | `canvasWorkspaceExplorerModel`, `DbtExplorer`                                                                                                                                         | project scoped; read-only; connector-scoped capabilities                                                                                                                                                                                                                       | missing connector, unauthorized resource group, stale import, and unsupported resource kind cannot fabricate rows                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `AttachProjectResourceToCanvasObject` | Attach an existing project resource to a graph object or selected card.                                                                                                      | selected canvas object, schema resource reference, compatibility policy, draft revision                                                           | accepted attachment command or typed rejection                                                                                                                                             | Canvas draft command port                                         | `DbtExplorer`, `DbtNodeComponent`, `useCanvasNodeAuthoringHandlers`, graph drop target                                                                                                | graph edit permission plus compatible target kind                                                                                                                                                                                                                              | read-only draft, incompatible resource, stale draft, missing target, and missing resource reject                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `GenerateDbtWorkspaceArtifacts`       | Persist dbt project files by projecting the current graph definition into visible, read-only model SQL; generated SQL never becomes graph semantic authority.                | scoped plugin graph or full saved native model and reviewed PostgreSQL projection identity                                                        | saved `dbt_project.yml`, model SQL, and `schema.yml`                                                                                                                                       | `IPublishGraphDbtWorkspaceArtifactsCommand`, workspace file batch | `canvasDbtWorkspaceArtifacts` or protected native derivation on POST `/workspace/dbt/graph-artifacts/publications`                                                                    | current graph and file write authorization, file view for native publication, same scoped graph-draft authority                                                                                                                                                                | no model or missing connected origin rejects before plan preview; file write failure blocks preview; generated SQL must be visible but not editable in the plugin inspector; reject implicit SQL adoption, stale native plans, partial operations, unsafe templates and edited or foreign destinations                                                                                                                                                                                                                             |
| `BuildDbtPlannerGraphSource`          | Build the `planner-generic-v1` dbt graph source for plan preview from plugin-admitted executable dbt node kinds.                                                             | scoped dbt executable nodes and visible edges                                                                                                     | dbt `GenericGraphSourceV1` plus execution selection                                                                                                                                        | Canvas execution projection query                                 | `canvasDbtPlannerGraphSource`, `canvasPlanAction`                                                                                                                                     | current selected closure or workspace nodes                                                                                                                                                                                                                                    | source, macro, exposure, metric, and seed nodes cannot become executable plan steps; empty executable graph rejects; plugin-specific definition policy must not leak into generic Canvas logic                                                                                                                                                                                                                                                                                                                                     |
| `RecordCanvasFowlerCanon`             | Record the canonical disposition of a Canvas Fowler proposal or review.                                                                                                      | review/proposal reference, owning task, component owner, disposition                                                                              | accepted canon record or rejection reason                                                                                                                                                  | Canvas governance command port                                    | Planning DB task update, review status board, component guide                                                                                                                         | planning governance only; no runtime Canvas mutation                                                                                                                                                                                                                           | review prose cannot become an execution queue; duplicate task ownership rejected                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `ClassifyCanvasFowlerDisposition`     | Resolve the owner and proof expectation for a Canvas Fowler input.                                                                                                           | review/proposal reference, current component guide set                                                                                            | `CanvasFowlerDisposition` read model                                                                                                                                                       | Canvas governance query port                                      | Canvas Fowler canon component guide and semantic architecture test                                                                                                                    | planning governance only                                                                                                                                                                                                                                                       | missing owner, missing guide, and missing proof expectation fail semantic architecture tests                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `ExportProjectSnapshot`               | Serialize persisted Canvas draft into a versioned snapshot file.                                                                                                             | persisted `CanvasAuthoringDraftRecord`, workspace scope, export timestamp                                                                         | project snapshot file name and JSON payload                                                                                                                                                | Project snapshot query port                                       | `canvasProjectSnapshot.ts`, Canvas toolbar export action                                                                                                                              | current workspace scope; export reads persisted draft only                                                                                                                                                                                                                     | missing persisted draft, malformed snapshot construction, unsupported draft schema                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `ValidateProjectImport`               | Validate a snapshot before it can become draft authority.                                                                                                                    | uploaded file text or parsed unknown payload                                                                                                      | accepted snapshot read model or typed rejection reason                                                                                                                                     | Project snapshot validation query port                            | `canvasProjectSnapshot.ts`, Canvas toolbar import file action                                                                                                                         | current browser session only until import command is accepted                                                                                                                                                                                                                  | malformed JSON, unsupported format, version, invalid draft, canvas mismatch, missing project metadata                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `ImportProjectSnapshot`               | Import a validated snapshot into the workspace draft.                                                                                                                        | validated `ProjectSnapshot`, draft revision, idempotency key                                                                                      | protected draft save receipt or conflict posture                                                                                                                                           | Canvas project snapshot import command                            | `canvasProjectSnapshotImportCommand.ts`, `saveGraphDraft(...)`                                                                                                                        | current workspace scope and existing `SaveWorkspaceGraphDraft` auth                                                                                                                                                                                                            | invalid file does not save; stale revision conflicts; read-only draft rejects through existing save rail                                                                                                                                                                                                                                                                                                                                                                                                                           |

## Fowler / DDD Mapping

| Fowler signal                                                                                                     | Rail response                                                                                                                                                                           | Pattern applied                          |
| ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| Responsibility overload: transient route messages were scattered across banners, toolbar copy, and toasts.        | `ListCanvasWorkbenchLogEntries` projects the current route posture into one reviewable Canvas log tab without taking write authority.                                                   | Presentation Model and Read Model.       |
| Primitive obsession: one placement field represented several UI concepts.                                         | `RegisterPluginViewPlacement` uses `ViewPlacement` variants.                                                                                                                            | Replace Type Code with Value Object.     |
| Hidden authority: local layout could look like graph truth.                                                       | `PersistCanvasLayout` and `GetCanvasLayout` own projection only.                                                                                                                        | Policy Object and Projection.            |
| Boundary drift: browser context menus, node gestures, and edge gestures could own graph intent.                   | `ResolveCanvasContextMenu`, `CreateCanvasAuthoringNode`, `CreateCanvasEdge`, `RemoveCanvasEdgeFromContext`, and existing node commands keep contextual actions behind named seams.      | Presentation Model plus Command Gateway. |
| Duplicate state: an admitted connection gesture was copied into pending modal state before the graph command ran. | `CreateCanvasEdge` treats the completed compatible gesture as the command intent and mutates through one aggregate transaction, while rejections remain fail-closed.                    | Command Gateway plus Remove Middle Man.  |
| Hidden authority: files could silently become graph truth.                                                        | `ValidateProjectImport` rejects unsupported or incoherent snapshots first.                                                                                                              | Anti-corruption Layer.                   |
| Hidden authority: generated dbt code could live only in component memory or become an editable second model.      | `GenerateDbtWorkspaceArtifacts` writes plugin-generated model SQL through the workspace file command and exposes only a read-only projection; it never adopts SQL into graph authority. | Gateway and Projection.                  |
| Boundary drift: dbt config lived in passive plugin panels.                                                        | `ConfigureCanvasDbtNode` keeps supported dbt export metadata in route authoring while refusing generated-SQL writes and keeping model-definition policy plugin-owned.                   | DTO plus Command seam.                   |
| Boundary drift: Source could own Transform operations or DVT config could be absent until preview failed.         | `ConfigureCanvasDvtNode` keeps Source identity stable, admits operations only on Transform, and configures writable DVT metadata before projection.                                     | DTO plus Command seam.                   |
| Primitive obsession: dbt origin was an untyped edge assumption.                                                   | `SelectDbtModelOrigin` names the connected-origin policy.                                                                                                                               | Value Object and Policy Object.          |
| Hidden authority: a new Canvas replaced the current worksheet.                                                    | `CreateProjectCanvas` appends a worksheet and `DeleteProjectCanvas` is the only destructive lifecycle command.                                                                          | Aggregate lifecycle command.             |
| Primitive obsession: Canvas title was the only identity.                                                          | `ListProjectCanvases` exposes stable canvas ids and `RenameProjectCanvas` changes display title only.                                                                                   | Entity identity plus Value Object.       |
| Duplicate semantics: Explorer and Insert could both create node kinds.                                            | `ListProjectWorkspaceResources` keeps Explorer read-only over existing resources while `Insert` owns creation.                                                                          | Presentation Model plus Query split.     |
| Boundary drift: existing resources can be dragged into graph/cards.                                               | `AttachProjectResourceToCanvasObject` attaches schema resources to card metadata through one command seam.                                                                              | Policy Object plus Command seam.         |
| Responsibility overload: dbt sources/macros could become runtime steps or Canvas could own plugin semantics.      | `BuildDbtPlannerGraphSource` projects only executable dbt node kinds and keeps plugin-specific definition policy outside generic Canvas.                                                | Read Model Projection.                   |
| Primitive obsession: snapshot JSON could become an unversioned blob.                                              | `ExportProjectSnapshot` emits a versioned `ProjectSnapshot` value object.                                                                                                               | Replace Primitive with Object.           |
| Review-as-queue drift: Fowler reviews looked actionable after closure.                                            | `RecordCanvasFowlerCanon` and `ClassifyCanvasFowlerDisposition` name owner.                                                                                                             | Planning Aggregate plus Query Model.     |

<!-- markdownlint-enable MD060 -->

## JOIN Operand Authoring Boundary

Under `ConfigureCanvasDvtNode`, the simple JOIN form compares produced fields and
typed literals. Issue #3612 extends the same selected-JOIN command with a scalar
formula input: one function may reference fields from both input rows. Such a
calculation cannot generally move into a single upstream Transform, nor may it
move into a filter after an outer JOIN.

```text
Selected JoinRel + exact left/right field scope
  -> shared Transform formula editor and compiler
  -> boolean canonical expression
  -> existing selected-JOIN command, revision and provenance validation
  -> JoinRel.expression -> existing persistence and target SQL projection
```

Reuse the existing scalar compiler, capability catalogue and expression renderer;
do not revive the retired JOIN function-chain compiler or introduce a second
mutation path. Input names distinguish ports, including self-JOINs. The compiler
uses actual input ordinals, not the position of a filtered suggestion list.
Only canonical Substrait persists: reopening derives text from that expression.
Unknown imported expressions remain inspectable and must not be silently cleared
or rewritten when a form cannot represent them.

The result must be boolean and every function/type must be admitted for the
execution provider. Foreign, unmapped, ambiguous and stale references reject
atomically. Read-only, revision, authorization,
input identities, JOIN type, output selection and pending-edit guards remain.

Configured pending operations retain the execution connection admitted for their
exact input catalogue. Physical Reads carry `sourceRef`; Model Reads carry
`producerRef`, so a local inspector cannot derive its provider solely from the
physical Reads embedded in its document. Composition configuration and the
shared staged-analysis boundary use the same connection resolver. The boundary
passes the validated `ConnectionRef` into its revisioned analysis session for
JOIN, Transform and unary editors. Missing producers and mixed connections
produce an explicit unavailable state; opening an editor never invents a
provider, performs a provider request or writes semantic state.

Reporting pending form edits does not create a new analysis authority. The shared
analysis hook retains its published context when the document, session, accepted
revision, field-eligibility contents and error state are unchanged, even when the
graph query allocates equivalent sets. The pending editor must retain its typed
values, DOM identity and keyboard focus. Actual permission, connection, document
or error changes still publish through the existing session and invalidate stale
operand queries; the form cannot cache an older grant to preserve its contents.

The React boundary admits received documents and eligibility by value before
running session effects. An equivalent acknowledgement can arrive after a local
command has applied its change but before the parent publishes that result; it
must not feed the previous document back into the working session. Published
state retains its admitted input identity and revision explicitly. Memoization
preserves object identity but does not decide authority. Actual document,
connection or permission changes still invalidate obsolete work. Document
equality has one implementation shared by the session and this boundary; output
rows and focus recovery remain consumers.

The expanded #3612 request covers composable aggregate/window inputs and
existence predicates through the existing relational operators, not SQL text
embedded in the formula. An AggregateRel or window ProjectRel computes the
value upstream; the JOIN references its published field by input ordinal.
Neither form may be moved across the JOIN automatically: that would change
the rows counted or the window partition. Existing semi/anti JOINs implement
correlated existence/nonexistence and retain only their declared input side;
their mixed-input predicates use the same compiler.

```text
Source -> Aggregate / Window -> published L.field --+
Source ----------------------> published R.field --+-> JOIN scalar predicate
                                                       | ordinary JOIN: ON
                                                       | semi/anti: EXISTS / NOT EXISTS
```

General scalar subqueries, arbitrary correlated subqueries and new function
capabilities remain explicit open design work in #3612, not completed support.
They require cardinality, correlation scope, types and provider execution
evidence before admission. The current formula rejects SQL subqueries and
inline aggregate/window calls without mutation. No regex translation, raw SQL
escape hatch, inferred grouping or silent post-JOIN filter is permitted.

Proof covers both ports, nested arithmetic/boolean expressions, identical input
names, NULL behavior, nonboolean/unsupported rejection, cancel, save/reopen and
target SQL retaining the predicate in `ON`. This revises the field-only product
restriction from #3416 / #3422 without restoring its duplicate compiler (#3420).

### JOIN Type Presentation

Under `ProjectCanvasRelationalTree`, the card title derives from the canonical
JOIN type, never from the sidecar name. Issue #3615 removes misleading secondary
type codes from the shared card/Model-summary presentation:

```text
JoinRel.type -> existing operation catalog -> localized title
JOIN displayName exactly recognized by isCanvasJoinOperation -> no secondary row
other name/operator -> existing name presentation
```

The query does not rename, migrate or repair persisted bindings. Version 1 does
not distinguish a generated operation code from an intentional identical alias;
either remains unchanged in the document, but is not repeated as a JOIN card
subtitle. Names outside the exact existing catalog, generic `join`, null fallback
and Source names retain their existing behavior. Unknown semantic types remain
unsupported. No duplicated operation dictionary, fuzzy matching, effect-based
normalization or second semantic authority is introduced. Proof covers already
saved INNER/`left_join`, all eight codes, both locales, free names, unchanged
canonical data and actual type-change/Apply/reopen consumers.

### Calculated SELECT Fields

Issue #3613 exposes the existing calculated-field editor in editable `Output`.
Unlike `ON`, a SELECT expression may return any scalar type admitted by the
existing provider. `CanvasDerivedOutputSection` and
`applySelectedRelationDerivedOutput` remain the only formula authoring path;
move the Transform entry point, do not render two independently owned forms.
While adding or editing a calculated field, the shared section displays only its
alias, operand palette, formula and actions. It owns the output-list presentation
slot and hides that list for the lifetime of the form, retaining local selection
state. Cancel or accepted submission restores the list; rejected submission keeps
the form and typed input visible. No second editing-state flag is introduced in
the inspector composition. Schema-query readiness changes only the formula
affordances, never the list container: output commands must retain its DOM identity,
keyboard focus and local alias drafts while the schema is refreshed.

```text
JOIN Output -> shared formula + alias -> existing atomic derived-field command
  -> ProjectRel over the unchanged JOIN -> focus the new visible Transform
Transform Output -> same editor/command -> edit the existing projection
```

JOIN calculations consume published JOIN fields. They do not change its
predicate, inputs or selected output slots. A successful first calculation
creates an explicit downstream Transform; its selection changes only after the
document is accepted. Subsequent edits target that projection. No hidden JOIN
formula metadata, automatic provider extension or second compiler is permitted.
Cancel, stale input, duplicate alias and failed admission create no projection
and do not move selection. Read-only inspection never exposes authoring, and
pending formula/alias edits retain the existing outer Apply/navigation guards.

## Column Menu Lifecycle

The contextual menu primitive owns content presence, modality and focus cleanup.
Its presentation must not mirror that lifetime in a latch cleared by deferred
close autofocus: an older close cannot unmount a newly opened menu. A selected
function or alias transfers to the existing authoring surface after menu cleanup;
closing without selection performs no command. Pointer and keyboard entries keep
the same action owner. Neither entry may repair a leaked modal lock by rewriting
global pointer styles or disabling modal behavior.

### Canvas context-menu event ownership

Canvas Add discovery uses one literal case-insensitive catalog search predicate
for Main nodes and Model operations. IDs, actual labels and group keywords remain
searchable. Keyboard Enter chooses an admitted matching result; a fuzzy character
subsequence cannot introduce an unrelated operation. The policy remains internal
to `ResolveCanvasContextMenu` and contextual presentation, with no new command or
parallel operation catalog.

Issue [#3629](https://github.com/dunay2/dvt/issues/3629) refines the existing
`ResolveCanvasContextMenu` query and shared Radix trigger over the actual graph
viewport, including its frame and sibling overlays. Background targets open one
application menu. Nodes, edges and fields retain their specific menu owners;
controls do not become background command targets.

An accepted menu cancels the native browser default when its existing trigger
opens. Excluded controls and nested fields without menu identity cancel that
default without opening background actions or performing a mutation. Do not
blanket-call `preventDefault` in capture before Radix handles an accepted target,
intercept `document` globally, or add a second pane route for the same intent.

The shared shell text-selection boundary first admits an actual selected-text
context gesture through the accepted App Shell `ResolveShellTextSelectionMenu`,
`CopyShellTextSelection` and `LookupShellTextSelection` rails documented in
`../appshell/app-shell.md`. Only that accepted gesture is consumed before local
handlers. Selecting or double-clicking text opens no Add menu and cannot create
an instance. Monaco retains its own editor menu. Without a selected-text request,
the existing Canvas target owners receive the original event unchanged.

The shared `AppShellFrame` cancels any remaining native context-menu default in
the bubbling phase, after component-owned handlers. This presentation boundary
covers shell chrome, Elements, workbenches, inspector, drawer and their React
portals without creating another menu query or command. It does not stop
propagation, preempt Radix/Monaco, or intercept events outside the shell. Local
target admission remains responsible for preventing a child gesture from also
opening its parent menu; it is distinct from the shared browser fallback.

Evidence starts with the application menu closed and dispatches a real cancelable
context event. It asserts both the single rendered application menu and
`defaultPrevented`, including close and reopen; default cancellation alone does
not prove that the intended menu opened. Inspection and menu opening dispatch no
command until an admitted action is selected.

## Retired Rail Disposition

`ResolveLegacyCanvasRouteIntent` is retired by RED1.3. It previously translated
historical peer-workbench paths into a one-shot Canvas query parameter. No
supported caller or independent compatibility lifecycle remained, so its route
adapter, transport token, handler, and propagated request type were deleted
together. No replacement rail exists. Canonical Canvas navigation continues
through `ListShellNavigationItems`, `ResolveShellNavigationDisposition`, and
`RenderCanvasContextualGraphSurface`.

## Rail Flow

```mermaid
flowchart TD
  Plugin["Plugin contribution"]
  Placement["RegisterPluginViewPlacement"]
  ShellQuery["ListShellNavigationItems"]
  LogQuery["ListCanvasWorkbenchLogEntries"]
  LayoutQuery["GetCanvasLayout"]
  LayoutCommand["PersistCanvasLayout"]
  Prefs["ConfigureCanvasViewportPreferences"]
  ContextMenu["ResolveCanvasContextMenu"]
  NodeMenu["ResolveCanvasContextMenu<br>node target"]
  CreateNode["CreateCanvasAuthoringNode"]
  RemoveEdge["RemoveCanvasEdgeFromContext"]
  ConfigureDbt["ConfigureCanvasDbtNode"]
  DbtArtifact["createDbtModelArtifactProjector"]
  ColumnLineage["projectCanvasColumnLineage"]
  CanvasList["ListProjectCanvases"]
  CanvasCreate["CreateProjectCanvas"]
  CanvasSelect["SelectProjectCanvas"]
  CanvasRename["RenameProjectCanvas"]
  CanvasDelete["DeleteProjectCanvas"]
  ExportSnapshot["ExportProjectSnapshot"]
  ValidateImport["ValidateProjectImport"]
  ImportSnapshot["ImportProjectSnapshot"]
  Shell["ShellNavigationCompatibilitySurface"]
  Canvas["Canvas route"]
  Viewport["CanvasViewport"]
  File["Project snapshot file"]
  Cypress["Cypress"]

  Plugin --> Placement
  Placement --> ShellQuery
  ShellQuery --> Shell
  Canvas --> LogQuery
  LogQuery --> Canvas
  LayoutQuery --> Viewport
  LayoutCommand --> Viewport
  Prefs --> Viewport
  Viewport --> ContextMenu
  Canvas --> NodeMenu
  ContextMenu --> CreateNode
  ContextMenu --> RemoveEdge
  Canvas --> ConfigureDbt
  ConfigureDbt --> DbtArtifact
  DbtArtifact --> ColumnLineage
  ColumnLineage --> Canvas
  NodeMenu --> Canvas
  CreateNode --> Canvas
  RemoveEdge --> Canvas
  Canvas --> CanvasList
  CanvasCreate --> Canvas
  CanvasSelect --> Canvas
  CanvasRename --> Canvas
  CanvasDelete --> Canvas
  Canvas --> ExportSnapshot
  ExportSnapshot --> File
  File --> ValidateImport
  ValidateImport --> ImportSnapshot
  ImportSnapshot --> Canvas
```

## Producer Input And Published Output Boundary

### Cross-model dependency admission and explicit repair

Issue [#3628](https://github.com/dunay2/dvt/issues/3628) refines the existing
`ConfigureCanvasDvtNode` command, not graph persistence or provider execution.
Before committing an Output candidate, compare published stable FieldIds and
inspect the connected consumers' canonical producer references. Reject removal
of an identity required by a published field, row condition or retained hidden
expression. The rejection identifies the consumer and required fields; the
aggregate remains unchanged. Alias changes and reordering preserve identity.
Disconnected retained configuration is not an active dependency.

An already incomplete consumer retains its own semantic document. The existing
`ProjectCanvasRelationalTree` and `ProjectGraphNodeCardReadModel` queries may
inspect a structurally valid retained tree whose connected producer no longer
publishes referenced FieldIds. They mark the exact local Read fields denied;
this inspection is not successful producer resolution or execution admission.
Malformed authority, cycles and incompatible present types do not qualify.
Retaining an authored reference never resolves or grants access to a foreign
producer. Missing Input slots remain visible even on implicit edges.

The owning query classifies retained required producer references before normal
schema refresh: `not-needed`, `retained`, `disconnected` or `rejected`. A rejected recovery never
falls through as a healthy read. Missing required fields combined with an
incompatible still-published type cannot silently prune the consumer Output.
The connected publication catalog retains valid producer documents even when
stale explicit Input bindings make an Input unusable. Classification reuses
that catalog, and presentation reuses the resulting document and publication.
The read model exposes Input interaction posture explicitly; adapters do not
infer repair admission from Output, composition and slot symptoms or reparse
semantic authority. Normal healthy schema refresh, permissions and CAS remain
owned by their existing rails.

An absent producer node or exact dependency edge is `disconnected`, not an
invalid connected publication. The existing structural query preserves the
validated saved document, Read identities and unavailable producer references
so the workbench can reopen and edit them. It also retains current admitted
Inputs as candidates. A connected producer with an invalid publication still
rejects; missing fields of a valid connected producer retain the separate
same-producer field-repair posture described below. The shared publication
owner propagates unavailable Read rows through their consumers, including
constant projections and row-count aggregates, without denying independent
relations.

The existing authoring session admits incomplete structural graphs and retains
one exact provenance identity per canonical Read. A physical Read can obtain
editor provenance from a unique exact scoped `ConnectedSourceRef` match while
remaining disconnected; names, ordinals and schema similarity cannot establish
identity. Incomplete draft persistence preserves unavailable occurrences as
authoring state, without presenting them as available publications. Explicit
disconnect, connect and removal gestures use `ConfigureCanvasDvtNode` and the
existing Apply/CAS boundary. Opening, Cancel and reload do not rewrite producer
references. Preview and Run continue to require their real connected closure;
structural repairability grants no execution capability.

Recovery reuses the existing exact Input-slot mapping gesture and serialized
draft command. Only an unresolved slot may be explicitly rebound to a compatible
published field of the same producer. Validate its complete retained TypeSchema,
including nullability, and atomically update the canonical `producerRef` and
edge provenance. Preserve the consumer's Read, operation, field and Output
identities, expressions and semantic plan. Do not match names, restore removed
publication IDs or choose replacements automatically. An available consumed
slot still rejects rewiring. Partial repair remains incomplete; Preview and Run
stay unavailable until their real canonical admission succeeds.

Negative evidence covers required/hidden dependencies, unconsumed removals,
implicit and explicit unresolved slots, type/producer mismatch, duplicate
consumed slots, read-only/stale commands and atomic failure. Repair/save/reload
must retain consumer semantics and pass strict producer resolution; displaying
the retained tree alone is not completion evidence.

The Canvas model card has two read models, not two transformation editors.
`Input` receives bindings from connected producers. `Output` passively publishes
the fields defined by explicit operations inside the model. Connecting another
producer cannot select outputs, restore excluded fields, copy producer operations
or invent a JOIN/Transform.

The retired card scalar-function menu, operand dropdown form and direct function
callback adapter are removed, not repaired or re-enabled. Scalar formula editing
belongs to the existing semantic Transform editor. Its compiler and expression
projection own arithmetic/infix and function display; passive Model Output does
not build a second function catalog or formula preview.

```mermaid
flowchart LR
    Producer[Producer published output] --> Input[Consumer input bindings]
    Input --> Operations[Explicit operations inside the model]
    Operations --> Output[Passive consumer output]
    Output --> Next[Next consumer input]
```

Previously, external field gestures reused output selection and a single-source
projection writer. Retire that path; moving the same mutation behind an Input
label would retain the ownership error.

- `CreateCanvasEdge` admits producer dependencies; `ConfigureCanvasDvtNode`
  owns input bindings and explicit semantic edits in the Canvas authoring
  aggregate, through the existing draft command/CAS ports.
- `ProjectGraphNodeCardReadModel` projects Input-only target ports and
  Output-only source ports. Output has no selection, mapping, reorder or
  expression-authoring controls. Those operations stay in the semantic editor.
- `ProjectCanvasRelationalTree` consumes the same producer identities. Input
  availability does not imply participation in an executable relation.
- `SaveWorkspaceGraphDraft` preserves incomplete authoring; preview readiness
  remains distinct from draft persistence.

Relational inspection memoization follows the complete dependency closure, not
only direct incoming edges. Changes to a reachable producer's identity,
publication or input bindings invalidate its consumers. Canonical sidecar
producer references remain dependencies even when a connection is missing;
restoring a missing producer must invalidate the unavailable result. Traversal
is cycle-bounded and never repairs semantic authority. Unrelated branches and
layout-only changes do not invalidate the analysis. The cache is disposable:
its result must agree with a fresh `ProjectCanvasRelationalTree` analysis.

Adapters are the card transfer/connection handlers and semantic editor. Scope
is the active editable workspace draft and authorized direct dependencies.
Negative tests reject foreign producers, unavailable/excluded fields, Output
drop targets, read-only writes and stale commands. Regression tests prove second
producer admission, unchanged operations/outputs, stable identities and reload.

Input field wiring is identity/provenance on the existing dependency edge:
stable consumer input slot identity and published producer field identity. It
contains no expression, type system, selection flag or relational operation.
Whole-producer attachment and individual field mapping are distinct intents.
The existing graph draft persists these bindings; no second store or semantic
IR is introduced. Unconsumed producers remain pending until explicit semantic
composition. Missing producer fields remain unresolved, never matched by name.
The consumer Input card exposes removal of one binding through the same
`ConfigureCanvasDvtNode` command seam. Removal preserves the producer dependency
and consumer Output; a field consumed by a semantic operation is rejected until
that operation is edited or removed. Once an unconsumed binding is removed, the
producer output may be deselected when no other consumer requires it. The card
must not offer a fake local-only deletion.
Inside the Model, selecting a source occurrence opens its Output tab first.
That occurrence's admitted fields come from the external producer's publication,
never unexposed warehouse columns. Ordinary inclusion actions select its direct
contribution to final Model Output and leave Input bindings unchanged. An explicit
plus for a still-published physical Read field omitted from an existing dependency
edge stages additive Input recovery together with that occurrence's Output
inclusion. It reuses `bindCanvasInputField` inside `ConfigureCanvasDvtNode`, with
the target fixed to the owning Model and no replacement `inputId`. It does not
change the external producer, other occurrences' Output, predicates or complete
Read schema. Withdrawn, foreign, disconnected and non-forwarded fields do not
gain another permission path. Partial raw input composition still follows the
explicit Project prerequisite below.

This additive repair is offered for a canonical connected Read with an admitted
direct root Output contribution. Pending and retained staged Source inspectors
keep their existing Output preference/selection behavior; they do not acquire
Input repair from presentation mode alone.

The existing `onApplyNodeDraft` port accepts optional additive producer-field
identities for this Model transaction. Local recovery validates an unpublished
candidate through the existing binder, then derives normal field eligibility
from those accepted edges before executing the existing exact root Output
command. No UI whitelist relaxes canonical eligibility. Final Apply replays
binding and semantic validation against the latest workspace draft through the
existing asynchronous command/CAS wrapper and publishes one node-and-edge
aggregate. Two-argument generic Inspector calls retain their synchronous
contract. Input-only changes remain real changes even when the semantic node
reports `no_changes`; a wholly unchanged candidate retains that outcome.
Denied, stale, cancelled or rejected work publishes nothing and preserves the
local draft. Cancel discards staged Input and Output together; navigation waits
for accepted Apply. No public rail or protected persistence API is added.

Partial physical inputs require an explicit Transform before relational
composition. The selected Transform preserves the complete physical Read schema
and projects the mapped Input fields through the already admitted Project
operator. JOIN, CROSS and SET creation/append reject partial raw inputs until
that projection exists; they do not add hidden Projects. In particular, emitting
selected columns only after DISTINCT/INTERSECT/EXCEPT is not equivalent to
projecting each input first and must not be used as a shortcut. Negative tests
cover this prerequisite, unchanged physical schemas and producer identity.

### Staged operation connection boundary

Canonical edges use the same accessible connection action as staged edges:
contextual removal or Delete/Backspace disconnects only the selected Input.
The existing `ConfigureCanvasDvtNode` session projects the complete tree into
the existing incomplete-authoring graph, preserving identities and unrelated
pending cards. Disconnected operations retain their exact Substrait configuration
under the non-executable `configurationDocument` member; affected consumers have
no published fields or Preview. Exact reconnect restores configuration only when
the original Input identities and canonical contents match after composition-local
anchor normalization and unused consumer function declarations are excluded.
Field identities, schemas, aliases, provenance, and used function identities remain
part of the comparison. Different producers require
explicit reconfiguration. Apply/save/reopen cannot restore a removed edge from
the obsolete complete semantic document. The owning persistence contract defines
this distinction; the SVG layer only dispatches consumer identity and port.

Dropping a palette item stages one movable operation card in the discardable
editor session; it does not select an arbitrary relation and does not mutate the
canonical document. Every operation exposes the Input ports required by its
algebraic arity. Any known producer can connect directly to any compatible free
Input, in any order, provided that instance has no other consumer. A self-join
requires two distinct source instances with their own aliases, not one instance
wired to both ports. Left and right ports retain their algebraic meaning, but no
prior card selection or hidden gesture sequence assigns their producers. A
typed producer-to-Input connection supplies the exact relation target.
Configuration is completed in the selected-node editor within the Model Workbench before the existing
`ConfigureCanvasDvtNode` command admits the change.

Dropping a placed producer on the body of a staged JOIN uses the first free
Input in L-to-R order through the same admission. An accepted drop restores
the producer's pre-drag position. Rejected drops follow ordinary card movement.
This gesture preserves existing JOIN inputs and never adds another consumer.

A drop on a complete terminal JOIN stages another binary JOIN with the previous
result on the left and the new occurrence on the right. When the old terminal
feeds the Model Output, the draft moves that binding in the same graph update.
An intermediate consumer keeps its existing inputs. Conditions, output fields and
lineage flow through the existing configuration and Apply commands.

An accepted body drop folds the connected JOINs and their exclusive inputs into
a card in the current layout session. The compact view retains operand order and
occurrence identities. Stage controls select the existing condition editor and the
disclosure restores the original cards and edges. A producer with an external
dependency or another consumer remains visible in the graph.

UNION ALL and UNION DISTINCT use one SetRel with at least two ordered inputs,
not a chain of synthetic binary cards. The existing composition signature owns
repeated-input admission; JOIN retains exactly two inputs. Numbered input ports
and an append target project that policy, without implementing it in markup.
Removing an input above the minimum compacts only the ordered operand list;
at the minimum it leaves an explicit unbound port. Neither action deletes the
producer or changes other operand identities. Reopening uses the same graph
editing projection as disconnection, never a second UNION editor.

An explicit UNION topology edit retains the SetRel identity, output selection,
field identities and aliases while rebinding operand provenance by canonical
ordinal path. Schema compatibility and connection agreement are still validated
by the existing semantic owners. Retained configuration of other operators is
not automatically rewritten. Read-only, stale, occupied, cyclic, duplicate and
unavailable producers remain rejected. Cancel performs no semantic write.

```text
Signature cardinality -> admission -> existing canonical composition
                    \-> port read model -> passive template / CSS
Saved tree <-> existing authoring graph -> Apply / protected save
                                      -> revision-bound Preview
```

```mermaid
flowchart LR
  Palette[Admitted operation palette] -->|stage| Pending[Pending operation card]
  Producer[Producer relation output] -->|typed Input connection| Pending
  Pending -->|complete configuration| Command[ConfigureCanvasDvtNode]
  Command --> Canonical[Canonical Substrait tree]
  Canonical --> Projection[ProjectCanvasRelationalTree]
```

Pending cards, their incomplete connections and their positions are local
authoring presentation state. Cancel removes them without a semantic write.
After admission, pending lines are discarded and the tree is rendered only from
the canonical projection. Occupied-port replacement, cycles, incompatible
arity, producer fan-out and read-only mutation fail closed. The terminal Model
Output accepts one admitted producer, including a Source occurrence or a dbt
model reference, and remains a passive publication boundary. A complete direct
publication uses its existing consumer-owned canonical Read and producer
reference. It does not copy upstream operations or SQL, create a dependency on
another placement, or require a visible intermediate operation. Disconnecting
preserves both cards and frees the producer. This authoring admission change does
not rewrite saved drafts or alter outer Canvas dependency rules. The old
operation-drop behavior that mutated whichever relation happened to be selected
is retired rather than kept as a fallback.

The connection command counts canonical tree consumers, staged operation ports
and the terminal Output together; separate handlers must not admit a second
consumer. Negative tests cover fan-out across operations and Output, reuse of
one instance on both JOIN ports, unknown producers and occupied ports. Direct
source/model publication, disconnect/reconnect and two aliased instances remain
positive cases. Apply and reopening retain the canonical producer identity and
the protected Preview consumes that same publication.

Once Apply absorbs every pending source and operation into the canonical tree,
retire the completed authoring draft. A non-null terminal snapshot with no
pending cards is redundant: the canonical root alone owns Model Output. It must
not override a later root insertion on read, edit, save or reopen. Retain drafts
with pending cards and explicitly disconnected (`null`) Output; neither is a
completed snapshot. Regress a completed Transform followed by Filter insertion:
Transform feeds Filter only, and Filter feeds Model Output.

Retirement concerns terminal wiring, not layout. Preserve nonempty positions in
the existing authoring DTO without `outputRelationId`; absence follows the current
canonical root on restore. Explicit `null` remains a disconnected Output, and
pending sources or operations require explicit terminal intent. Operation Apply
and later inspector saves preserve card coordinates without creating semantics,
replaying a historical root or invoking Preview/Run.
Model card movement persists independently through the existing
`PersistCanvasLayout` / `GetCanvasLayout` rails. `CanvasModelLayoutSession`
adapts the existing relational session to `canvasInteractionStore` under a key
containing tenant, project, environment, Canvas and Model identity. It mounts
interactive layout only after local hydration and prefers any saved local record,
including an explicit empty map, over legacy authoring positions. Settled drag,
keyboard movement and Arrange persist complete coordinates; active drag, cancel,
hydration and scope replacement do not write. An absent-to-empty map is saved
once, and equivalent existing maps are no-ops. Missing scope cannot reuse another
workspace's layout. Semantic Cancel still discards semantic edits; layout-only
movement creates no semantic dirty state, protected draft write, SQL compilation
or Preview request. The existing layout command/query ports and
`CanvasLayoutProjection` remain the sole owner. The
[prospective scope and regression matrix](https://github.com/dunay2/dvt/issues/3747#issuecomment-6715600559)
require remount/reload retention, workspace/Model isolation, hydration and cancel
non-publication, empty-map precedence and no semantic effects.

Inspector visibility is presentation state, not the lifetime of that transaction.
Pending Source Output changes reuse `ConfigureCanvasDvtNode` and the existing
incomplete-authoring DTO; they do not use Model Input mapping. Per-occurrence
`initialOutputFieldIds` is validated against the complete Read and materialized
by the existing Output command only at terminal connection. Apply waits for an
atomic, revision-checked result. Presentation reuses the shared `Edit` frame and
inclusion toggle; view/edit transitions never issue a command by themselves.
Edit defaults to stable complete rows and offers the common explicit
`Solo seleccionados` presentation filter. Field toggles preserve row identity,
order, focus, scroll and card placement. An active Model draft does not imply
local Edit for another selected Source. The existing relation presentation
provider owns mode/filter; Apply/Cancel reset mode without resetting its tab.

The active inspector tab is also Model-local presentation state, keyed by relation
identity. Entering Edit, applying or cancelling a draft must not reset the selected
tab when the same relation remains selected. Inspection and authoring frames share
that state; selecting a different relation retains its appropriate default, and
explicit expression navigation may still open Properties. No tab state is written
into the semantic document or kept alive through an obsolete edit transaction.
Applying an operation preserves its open Properties panel and reconciles the
selection to the accepted canonical relation. Staged and applied inspectors use
the same visibility intent. Explicit Close remains closed; Cancel retains its
existing discard semantics, and rejected Apply does not discard the edit.
Keeping a panel open must not keep an obsolete draft active or issue another save.

Local relation navigation consumes one explicit decision at a time. Its pure
state machine owns only idle, awaiting-decision and resolving states; the current
session continues to own dirty state, Apply eligibility and command validation.
Replacing the destination invalidates the previous decision binding. Apply and
Discard consume their decision before invoking the existing transaction, so
duplicate or reentrant delivery cannot repeat effects. Rejected Apply preserves
the draft and allows a fresh decision. Model/selection changes, leaving the edit
lifetime and unmount invalidate obsolete decisions and their outcomes. Read-only
Apply is inert while Stay and local Discard remain available. Equivalent session
wrapper refreshes do not cancel a decision. These transitions neither execute
Preview nor change viewport, inspector visibility or tab ownership.

```mermaid
flowchart LR
  A[Source instance A] -->|one consumer| J[JOIN Input L]
  B[Source instance B] -->|one consumer| K[JOIN Input R]
  J --> O[JOIN operation output]
  K --> O
  O -->|one consumer| T[Passive model Output]
```

### Reconfigure a retained composition after replacing an input

When a pending JOIN retains configuration for different producers, exact
restoration remains unavailable. Properties must explain that the inputs changed
and offer an explicit reconfiguration action once every input is connected. That
action uses the existing typed composition builder with the current admitted
producers; it never retargets the retained predicate by name or ordinal.

Reconfiguration belongs to the existing discardable Model draft. The condition
editor opens against the new draft, while the saved configuration remains intact
until Apply through `ConfigureCanvasDvtNode` and `SaveWorkspaceGraphDraft`.
Cancel restores the saved state. Rejected, read-only, unavailable, incompatible
or stale attempts preserve the retained configuration and wiring. A failed
attempt must expose a reason rather than leave an inert button.

The responsibility boundaries for this flow are:

| Owner                                                                                                                                      | Responsibility and boundary                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| [`CanvasStagedOperationInspector`](../../../../../apps/web/src/app/views/canvas/CanvasStagedOperationInspector.tsx)                        | Present the recovery intent and rejection; dispatch the existing draft command.                                   |
| [`useCanvasStagedOperationConfiguration`](../../../../../apps/web/src/app/views/canvas/useCanvasStagedOperationConfiguration.ts)           | Resolve the current producer snapshot and coordinate the existing typed configuration builders.                   |
| [`createCanvasStagedOperationActions`](../../../../../apps/web/src/app/views/canvas/canvasStagedOperationActions.ts)                       | Admit and project a configuration into the current local draft, preserving producer identity and snapshot checks. |
| [`useCanvasRelationalAuthoringDraftHydration`](../../../../../apps/web/src/app/views/canvas/useCanvasRelationalAuthoringDraftHydration.ts) | Restore the persisted authoring state on entry and Cancel through one restoration function.                       |
| [`useCanvasRelationalTreeRemoval`](../../../../../apps/web/src/app/views/canvas/useCanvasRelationalTreeRemoval.ts)                         | Own removal consent and revision-bound admission for every source and operation removal surface.                  |
| [`useCanvasRelationalTreeAuthoringSession`](../../../../../apps/web/src/app/views/canvas/useCanvasRelationalTreeAuthoringSession.ts)       | Compose the edit lifetime and dispatch Apply through the existing protected persistence contract.                 |

```mermaid
flowchart LR
  subgraph M[ConfigureCanvasDvtNode edit lifetime]
    I[Staged operation inspector] -->|intent| C[Existing local updateConfiguration]
    B[Typed configuration builders] -->|candidate| C
    C --> D[Discardable Model draft]
    R[Shared removal owner] --> D
    D -->|Cancel| H[Draft hydration owner]
    H --> D
  end
  S[Saved authoring state] --> H
  D -->|Apply| P[SaveWorkspaceGraphDraft]
```

The [GH-3721 design rationale and before/after diagrams](https://github.com/dunay2/dvt/issues/3721)
are also reachable through the corresponding Planning DB designs' work-item reference.

## Exhaustiveness Rule

### Inspector and bounded preview presentation parity

For native Models, the outer Inspector Columns section and card Output consume
the same selected canonical output projection, including its order and types.
Available producer fields remain an Input/editor catalogue, not extra published
columns. Counts describe the fields actually listed. Empty, pending, unavailable
and unconfigured output never fall back to stale physical metadata. Sources keep
their existing physical-schema inspection; this is not a global catalogue filter.

Source and operation previews share the bounded grid presentation: search and
refresh in one toolbar, rows filling the available height, and identity, counts,
LIVE/provider/query-time facts in its footer. Accessible captions and bounded-read
disclosures remain; operation previews do not repeat them above the grid. Query
admission, limits, request identity, stale/error handling and revision fences are
unchanged. The noncompact Model data view retains its existing context header.

The simple JOIN condition editor exposes an explicit formula handoff beside its
save action. Only a valid, current simple draft may transfer. Compose its update
or append with every other canonical condition through the existing condition
helpers, then derive the full predicate formula through the shared decompiler.
Switching editors performs no semantic command. Keep the simple draft while the
formula is open; Cancel restores it, and only an accepted formula save clears it.
Invalid, stale, read-only, busy or unavailable-provider handoffs preserve both
draft and canonical predicate. Function admission and boolean ON validation stay
in the existing formula compiler and revision-bound command, with no second AST.

```text
Canonical native Output -> shared projection -> card and Inspector Columns
Protected sample -> existing grid toolbar / rows / provenance footer
Valid simple JOIN draft -> all clauses -> shared full-predicate formula
                       -> Cancel restores draft / accepted save clears draft
```

### Controlled Inspector edit evidence

Common metadata edits on an unsupported but valid canonical operation reuse the
existing Inspector configuration and protected draft save rails. Inspection
alone must not write or replace its stored semantic document.

The browser proof verifies the initial Name, ends the clear action, re-queries
the current input to verify it is empty, then types and re-queries to verify the
exact new Name before Apply. Persistence assertions still require that exact
name and the unchanged canonical semantic document. A previously observed PUT
does not establish the outcome of a later edit.

This observable sequence prevents a concatenated name from being misdiagnosed
as an absent save. It does not attribute the internal cause to hydration or
change product behavior. No direct DOM value injection, forced interaction,
fixed delay, timeout increase or weakened persistence assertion is permitted.
If an edit transition fails, diagnose it at that transition rather than retrying
the action until green.

Every externally observable Canvas workbench behavior must map to one rail in
this catalog before implementation. This includes route entries, toolbar
commands, plugin view placements, layout-preference controls, contextual graph
actions, and browser verification workflows.

Route paths, React components, plugin manifest fields, Cypress helper names,
and local store actions are implementation surfaces. They must not become
parallel command or query names for the same product intent.

Runtime rails and test-only rails must stay explicit:

- product behavior uses accepted runtime command/query rails;
- project snapshot file behavior uses the proposed Project workspace I/O rails
  until the format is proven and promoted;
- new backend persistence, adapter authority, protected draft behavior, or
  cross-context ownership requires a catalog update and an ADR check before
  implementation.

## Existing Connection And Inspection Entry Boundaries

The Connections action enters the existing Wizard with `manage-connections`;
source import enters it with `import-sources`. Both reuse the existing scoped
Warehouse connection catalog and `ListWarehouseConnections` query. Creation
remains `CreateWarehouseConnection`, owned by the Warehouse connection aggregate
and exposed through `IWarehouseSourceImportPort.createWarehouseConnection`.
The existing adapter, scope, authorization, validation and error contracts apply.
Management neither invokes `ImportWarehouseSources` nor places a canvas instance.
Negative proof covers retained import selections, late request completions,
creation errors, scope changes and the unchanged import continuation.

Normal card inspection for every role, including Source, requests
`InspectCanvasNode` with internal `general`/Overview. Explicit Columns, Code and
Inputs/Outputs requests retain their sections. The shared gesture arbiter inspects
the first click immediately and retains control/drag admission; a native double
click opens an eligible Model. No role-specific default, timer or parallel
command is admitted.

## Background Add Entry And Independent Model Admission

A complete double click on the owning graphical canvas background opens that
canvas's existing searchable Add menu at the pointer. Main Canvas delegates to
the existing `ResolveCanvasContextMenu` presenter and
`CreateCanvasAuthoringNode` command. Applied and pending Model viewports share
one scoped operation-menu request and the existing staging callbacks under
`ConfigureCanvasDvtNode`; only explicit Apply commits semantic changes.
`ProjectCanvasRelationalTree`, `RenderCanvasContextualGraphSurface` and
`SaveWorkspaceGraphDraft` retain their current ownership and authorization.

The shared background boundary rejects cards, edges, ports, controls, menus,
inspectors and nested foreign viewports. A single background click or pan does
not open Add. Main disables double-click zoom for this gesture. Model placement
uses the existing screen-to-local projection under pan/zoom. Toolbar, keyboard
and pointer entry share menu choices, availability, search and focus recovery.
Text Code views and immutable comparison views gain no graphical Add command.

Model editing permission is independent of the current Inspector target. The
existing graph command permission and selected Model placement admit its
authoring session; `applyNodeDraft` independently retains its exact target guard.
Unplaced and globally read-only Models remain read-only. A restorable pending
draft does not require an invented canonical output tree to expose authoring.

## Drift Rules

- Do not add a route, tab, toolbar command, Cypress workflow, or plugin view
  placement unless it maps to a rail in this catalog or updates this catalog
  first.
- Do not use route paths as command/query names.
- Do not put Canvas workbench tabs into fixed shell navigation.
- Do not persist Canvas layout or grid preferences into protected authoring
  draft state.
- Do not persist derived DVT column-lineage edges as another transform
  authority; `ConfigureCanvasDvtNode` owns the canonical Substrait document and
  later queries project edges from it.
- Do not persist derived dbt column-lineage edges as graph edges;
  `ConfigureCanvasDbtNode` owns the generated-model output selection and
  `createDbtModelArtifactProjector` plus `projectCanvasColumnLineage` project it.
- Do not add Cypress-only assertions that define product semantics without a
  named verification read model.
