---
title: Canvas Layout Persistence Component
status: Active
owner: Frontend / Architecture
last_reviewed: 2026-11-08
planning_type: architecture
---

# Canvas Layout Persistence Component

## Purpose

This guide defines the local component that persists route-local Canvas layout
observations and presentation preferences: viewport position, node coordinates,
card metric visibility, Source Inspector list order, grid visibility, grid color, and snap-to-grid
behavior. It does not own authoritative graph draft state.

This distinction matters because Canvas has two truths:

- graph meaning and draft persistence belong to the protected authoring draft;
- viewport and card coordinates belong to route-local layout state.

## Governing Sources

- `AGENTS.md`
- `docs/planning/status/governance-document-rule-inventory.md`
- `docs/guides/ai-work-protocol.md`
- `docs/architecture/command-query-rail-governance.md`
- `docs/architecture/fowler-opportunity-planning-governance.md`
- `docs/architecture/components/web/graph/canvas-workbench-command-query-catalog.md`
- `docs/architecture/components/web/graph/canvas-layout-persistence-component.md`
- [Historical record](https://github.com/dunay2/dvt/blob/2df68680de46b9104282a58fd203a7eef551ca38/buzon/20260504-codex-fowler-canvas-workbench-tabs-and-layout-analysis-and-remediation.md)

## Owned Concern

Owned concern: persist route-local Canvas viewport, coordinate, and Inspector
list-order projection state without becoming protected draft authority.

Organize reserves the dimensions measured for each rendered card. A card
without a measurement uses the existing layout box. Fit continues to use the
current positions. Organize writes its settled positions through
`PersistCanvasLayout`, including for expanded cards, without writing the
protected draft.

The [layout command decision](https://github.com/dunay2/dvt/issues/3766#issuecomment-8081321495)
uses a named target for each card. Metric visibility and appearance share
the placement ID and layout key. A file reference also carries its placement
layout key. Removing an instance uses its placement ID and workspace key.
Inspector order uses the workspace key, node ID, list ID and ordered IDs.
Each command updates only the addressed layout. The persisted projection
retains the same keys and values.

Canonical local C&Q catalog:
`docs/architecture/components/web/graph/canvas-workbench-command-query-catalog.md`.

## Local Traceability

- C&Q catalog:
  `docs/architecture/components/web/graph/canvas-workbench-command-query-catalog.md`
- User stories:
  `docs/architecture/components/web/graph/canvas-layout-persistence-component.md`
- Fowler mailbox:
  [Historical record](https://github.com/dunay2/dvt/blob/2df68680de46b9104282a58fd203a7eef551ca38/buzon/20260504-codex-fowler-canvas-workbench-tabs-and-layout-analysis-and-remediation.md)

## Flow in the workbench

[Issue #4370](https://github.com/dunay2/dvt/issues/4370) uses **Flow** as
the user-facing name for the existing Canvas editor. Keep the route
`/canvas`, document titles, permissions, stored identities and the
`CreateProjectCanvas` and `SelectCanvasWorkbenchTab` contracts unchanged.

Only the original starter pair (ID `canvas`, title `Canvas`) gets a display
alias in the shell. Preserve the stored title and show other titles verbatim.

The former fourth zoom icon hid the card setting. Use the existing output
bar to show the editor name and a labelled compact-card toggle independently
of output readiness. The graph keeps its zoom, edges, selection and positions.
[Issue #4373](https://github.com/dunay2/dvt/issues/4373) makes the compact
unit a Model instance with its direct Sources. Hiding fields alone left one
card and a wire per Source. Use the existing canonical input index to resolve
ownership once, then let `RenderCanvasContextualGraphSurface` project one
group per visible Model. `ConfigureCanvasViewportPreferences` controls the
view per document, automatically below 70% or by manual override.

```mermaid
flowchart LR
  subgraph Expanded
    S[Source] --> A[Model A]
    S --> B[Model B]
    A --> B
  end
  subgraph Compact
    C[Model A · input A/S] --> D[Model B · input B/S]
  end
```

Each Model owns a separate input instance keyed by its placement ID and
its Source ID. Each can disclose columns independently, with inspection
delegated to the original Source. Use `projectWorkspaceNodeInstanceEdges`
for inherited inputs and explicit instance bindings, including when a
definition is absent from the visible subset. Never persist projected wires,
duplicate source definitions or rewrite the draft on a display change.

The previous projection suppressed all groups when impact or column
lineage was enabled. Keep the two view preferences, apply them again on
expansion and preserve the input instances in compact mode. Keep unrelated
and mixed-use Sources available. Only hide a source and its wires when
every dependency is represented. Search and filtering retain their focus
targets. Inspection must not dismantle the other Models' cards. Focus on an
embedded input follows its Source for impact, independently of Model selection.
When an input grows, reserve its measured rectangle and move overlapping
groups below it for display only. Use those same visible rectangles for
composition drop targets. Hidden Sources cannot receive drops. Collapsing
restores the saved layout.
An explicit expansion restores placements and connections even at or above
70%, including exclusive dbt Sources. The dbt input control can then fold
just the exclusive Sources without changing the density of the whole graph. Initial auto-fit
measures visible cards only. When expanding an automatically framed group,
recover clipped Sources only if there is no saved viewport or manual movement. Keep the Model
as the selection and plan target for harness authoring. Grouping neither
creates a new execution unit on the server nor changes the plan or permissions.

The output chooser must explain how to review the plan before selection.
`ObservePlanRunReadiness` supplies the eligible outputs and scope. Choosing a
result does not submit `PreviewPlan` or `StartRun`. Keep the output focus target
separate from the density control, including in a split pane.

## Named Flow views

The active camera and disclosure are session preferences. A user can also
save a named layout in the project. A Flow view contains only presentation
state, scoped to a Canvas document and workspace. Reusing the existing
workspace file history gives a revision per file without versioning the
graph again. Cloning the graph would fork the model authority.

```mermaid
flowchart LR
  Graph[Current Flow] --> Local[Automatic local preferences]
  Graph --> Save[Save named presentation]
  Save --> File[Workspace file with expected digest]
  File --> Git[Optional Git commit of that digest]
  File --> Read[Validate scope and layout]
  Git --> Read
  Read --> Select[SelectProjectCanvas]
  Select --> Apply[Apply to current placements and camera]
```

- **Capture** the document ID, workspace identity, camera, card positions,
  density, grid, palette and lineage layers. Exclude SQL, data, secrets,
  node definitions and relationships. Never write on navigation.
- **Recall** from Views below Models via `ListWorkspaceFiles` and
  `GetWorkspaceFileContent` or `GetWorkspaceFileHistory` and
  `GetWorkspaceFileVersionContent`. Reuse the guarded document switch.
  `ConfigureCanvasViewportPreferences` and `PersistCanvasLayout` apply
  geometry and preferences locally. Match placements by ID and leave new
  nodes alone. On a document change, the graph seeds positions before commit.
  Prior coordinates from a different Flow must not be interpreted as a later
  layout edit in the destination and overwrite an explicit recall.
  Reject other scopes, unknown documents, malformed revisions
  and obsolete asynchronous responses. Reading a Git revision never writes it.
- **Publish** through the [Workspace Files catalog](../code-workbench-workspace-files-component.md).
  The project copy and optional Git commit have independent receipts.
  Reject stale writes. Preserve the saved project copy when Git fails and
  allow the user to retry that revision.

## Returning to a Canvas

[Issue #4366](https://github.com/dunay2/dvt/issues/4366) uses `PersistCanvasLayout`
and `GetCanvasLayout` for the camera. The project layout used to share one
transform between documents. The camera now belongs to the active Canvas
within that workspace. Keep existing placement, freeze and list-order keys.
A legacy workspace-wide camera has no document identity and must not be
copied into each Canvas. The external dbt file view retains its own root key.

Restore the local zoom and translation together before painting the graph.
A new document without a valid camera can fit measured cards. A saved view
may intentionally clip cards. Opening menus, inspectors and split panes
must not refit that view. Remember settled navigation, including zoom
controls and explicit Fit. Ignore intermediate frames and block writes
until hydration and graph readiness. This changes neither permissions nor
the protected draft revision. The View menu reflects whether the Explorer
panel is expanded. Opening it from either the collapsed rail or the closed
state takes one action and preserves the search and graph.

[Issue #4368](https://github.com/dunay2/dvt/issues/4368) covers rapid tab
changes. While a tab selection is saving, the scoped strip remembers only
the last requested Canvas. It uses `SelectProjectCanvas` again only after
the previous selection succeeds and its new revision is available. Unrelated
saves, failures and workspace changes must never replay a selection.
Closing tabs and leaving an editor keep their existing guards.

## Card metric visibility

Source Properties provides an **Appearance** tab for each placed card. Rows and
Size are separate switches and start hidden. Tags, Columns, Qualified name,
Data types and Nullability preserve their default display. The color swatch
tints the card body and its measurements, with a gradient derived from the
same color across the header. The tint blends with the shared surfaces to
keep labels readable. A reset returns the placement to its defaults.
The diagram presents the existing Source facts, following the visibility
patterns in [DBeaver's diagram guide](https://dbeaver.com/docs/dbeaver/How-to-use-Diagrams/#control-visibility-and-appearance).

The layout key and placed id identify preferences. Preferences never initiate
a query or edit external metadata. The card honors the Source's existing
column access policy before rendering any label or connection. Accent colors
remain distinct from selection, provider, health and validation cues.

```mermaid
flowchart LR
  Before[Placement metric preference] --> Layout[Canvas layout projection]
  Appearance[Source Appearance controls] -->|PersistCanvasLayout| Layout
  Layout -->|GetCanvasLayout| Card[Placed Source presentation]
  Facts[Admitted Source facts] --> Card
```

Other card measurements are hidden on first use. In Properties, the Overview switch
shows or hides the operational rail on one placed card. The layout preference
can be selected for a Sink before a publication produces measurement evidence. It
survives reloads and is scoped by tenant, project, environment, adapter, Canvas,
project root and placement id. Two placements of the same model can therefore
display different details. The switch also works on read-only file projections.
It renders the existing measurement evidence without querying the warehouse or
saving the semantic model.

## Drag frame boundary

During an exterior card drag, the viewport owns transient geometry for every
moved selected card. Pointer frames update that local presentation; release
publishes the final geometry once through the existing settled layout callback.
Other node changes remain immediate. A Canvas/project scope change, external
node replacement or removal must not leak or revive a transient position.
The surface uses the existing catalogue scope identity to delimit that lifetime.
Moving cards never issues a protected graph save, compilation or execution.

Inside the relational editor, presentation updates must retain stable semantic
inputs. In particular, an absent staged-operation collection has one stable
empty identity. Pointer, coordinate and zoom changes alone must not invalidate
semantic decode/index/projection. Actual document, source, authorization or
staged-operation changes still invalidate the relevant projection; this is not
a cache that permits stale semantics.

```mermaid
flowchart LR
  Pointer[Pointer frames] --> Geometry[Viewport-local geometry]
  Geometry --> Render[Cards and edges]
  Release[Release] --> Settle[One existing settled layout callback]
  Stable[Unchanged semantic inputs] --> Reuse[Reuse semantic projection]
  Changed[Changed semantic facts] --> Project[Existing real projection]
```

The [exterior rationale](https://github.com/dunay2/dvt/issues/3951#issuecomment-7173316539)
and [interior rationale](https://github.com/dunay2/dvt/issues/3951#issuecomment-7173287650)
require real gesture and projection-call evidence. Tests use the real projector,
retain semantic invalidation and rendered data, and verify final scoped diagram
coordinates independently of pan/zoom. Preserve multiselection, immediate
non-drag changes and all persistence/permission guards. No debounce threshold,
new operation, store or semantic authority is introduced.

### Viewport projection lifetime

[GH-3766-ISOLATE-VIEWPORT-PROJECTION](https://github.com/dunay2/dvt/issues/3766#issuecomment-7999197646)
keeps renderer readiness within the viewport adapter. Subscribing the graph
controller to the whole React Flow instance previously fed initialization back
into the controlled node render after reopening and dragging a card.

```mermaid
flowchart LR
  Renderer[React Flow provider] --> Adapter[Viewport projection]
  Adapter -->|Live coordinate function| Gesture[Drop and context menu]
  Adapter -->|Maximum zoom threshold| Columns[Column disclosure]
  Gesture --> Admission[Existing layout command]
  Admission --> Cards[Rendered cards]
```

Each workbench provides one projection to both draft and dbt file consumers.
The function reads the current transform at the gesture, including the surface
offset. Initialization, ordinary pan and zoom, and card adoption leave the
projection identity stable. Crossing the maximum zoom threshold updates column
disclosure. Neither the placement command nor its authorization changes.

[GH-3763-DROP-AUTHORITY-AND-PLACEMENT](https://github.com/dunay2/dvt/issues/3763#issuecomment-7999443334)
routes both drop handlers through this projection. The renderer converts a
client point without snapping, then the adapter subtracts the one graph-space
anchor. The draft checks the catalogue identity or an explicit placement
payload. A dbt file reference requires its own document scope. Assigning a
schema updates the owning definition and its visible instances, independently
of pointer positioning. The user must have permission to change the draft
and the selected Flow must be confirmed before document navigation resumes.

## Viewport input policy

`SYS-WEB-CANVAS-VIEWPORT` owns the shared `canvasViewportInteraction` policy.
The empty Canvas shows the normal pointer; holding the left mouse button and
moving pans the viewport. Movable cards show the arrowless `crosshair` cursor
and retain their existing card-drag behavior. The viewport CSS Module owns these
cursor states; the old global card pointer rule is removed.

React Flow receives explicit pointer and keyboard options from this policy.
Space does not enable a second pan mode, and Shift does not enable a background
selection rectangle. Shift still adds cards to a selection. The interaction-mode
toggle is hidden so it cannot change these rules independently. Native Tab and
arrow-key accessibility, permission-gated deletion and settled layout callbacks
retain their existing owners.

The same module maps Enter, Ctrl/Cmd+F, Escape and ContextMenu/Shift+F10 to the
existing node, search, popup and menu intents. Text fields and embedded controls
retain their own input handling. Consumers own their state and actions; they do
not define competing key bindings. The
[prospective design and finite scope](https://github.com/dunay2/dvt/issues/3747#issuecomment-6563740702)
govern the change and its behavioral/browser evidence.
The [cursor clarification](https://github.com/dunay2/dvt/issues/3747#issuecomment-6564196807)
uses the native thin cross without adding a cursor asset.

The [Model viewport extension](https://github.com/dunay2/dvt/issues/3747#issuecomment-6564364345)
applies the same policy inside the relational editor. The existing relational
adapter consumes the shared pointer/control boundary and interaction CSS Module;
it keeps its own layout, pointer capture, local camera position and zoom.
The camera translates content independently of its extent, so background drag
also works when the complete diagram fits below 100% zoom. Pointer deltas, wheel
anchoring, explicit Fit and keyboard focus reveal use the same position owner;
native Canvas scrolling is clipped rather than retained as a second camera.
Card and drop positions are signed finite world coordinates. Pointer movement,
keyboard movement and both relational views use the same coordinate policy;
visible space left or above the origin must remain usable. Detail expansion is
an invertible offset, and explicit Fit measures the signed content origin and
extent through the existing session camera. Movement does not shift unrelated
cards or create semantic writes. Persistence uses the same admitted v1 position
contract, with non-finite values still rejected.
Nested viewports consume only their own gestures. Pointer property activation
does not reveal or recenter a card. The session retains camera and zoom across
inspection/editing; camera movement never changes card world coordinates.

When Generate Model changes the relational tree, layout reconciliation retains
the positions of matched cards and the model Output. The geometry places each
new connected card upstream of its downstream card with enough space for the
connection. Collision resolution uses the vertical axis to keep retained
positions intact. The layout and camera keep their existing owners.

`useCanvasRelationalTreeViewport` owns measured fit and zoom orchestration.
`useRelationalViewportCamera` adapts the existing session camera to content
translation, pan deltas and guarded keyboard-focus reveal. Pointer pan remains
in its input adapter. This split keeps one camera and the original viewport
size boundary; it adds no scroll owner, persistence path or keyboard mode.

```mermaid
flowchart LR
  Pointer[Background pointer delta] --> Camera[Local viewport camera]
  Wheel[Wheel anchor correction] --> Camera
  Fit[Explicit Fit] --> Camera
  Focus[Keyboard focus reveal] --> Camera
  Camera --> Projection[Content translation and zoom]
  Cards[Card world positions] --> Projection
```

The [signed-coordinate rationale and test matrix](https://github.com/dunay2/dvt/issues/3747#issuecomment-6662240499)
retire the old nonnegative gesture/drop floors and origin-dependent expansion
state. The camera adapter owns one screen-to-world conversion shared by source
and operation drops in both relational views.

Canvas viewports have no native scrollbars and pan directly from empty background
with the left button. Cards remain independently movable. The separate Hand mode,
middle-button pan, mode-dependent card disabling and local card cursor rules are
retired. Arrange, Fit, zoom, fields, ports and form controls retain their existing
owners. Inspector and result panels retain their own scrolling.

The [competition audit](https://github.com/dunay2/dvt/issues/3747#issuecomment-6564633401)
also covers synthetic and inactive consumers. The laboratory renderer consumes
the same pure input policy. Node shells delegate keyboard entry to the viewport;
they do not define a fallback Enter action. Repeated or modified activation keys
do not reopen cards. Connection ports keep local cursor feedback without forcing
a cursor across the pane or unrelated cards.

Shared target predicates identify text editing, local controls and owned
background. Context menus add their menu/popover exclusions, wheel zoom preserves
wheel-over-card behavior, and field drops retain their existing command admission.
These effects remain separate; only their equivalent target checks are shared.
The shared DOM boundary resolves `Element` from each node's own window, preserving
iframe/portal presentation while rejecting targets outside the owning surface.

Planning DB separates the existing relational local-layout implementation as
`SYS-CANVAS-RELATIONAL-VIEWPORT`, a child of the relational Workbench. It owns
pointer capture, local placement, fit, zoom and settled layout callbacks. The
parent owns graph/inspector composition and delegates semantic changes through
its existing command adapters. The zero-binding proposed tree-composition
responsibility is retired as a duplicate of the implemented composition concern.
The [ownership review](https://github.com/dunay2/dvt/issues/3747#issuecomment-6564854173)
records the concrete source boundary; it does not declare the feature implemented.

## Column disclosure at maximum zoom

The main Canvas projects card columns and column lineage through
`RenderCanvasContextualGraphSurface`. The viewport observes the configured
React Flow zoom limit. At that limit, eligible cards expand their column
preview while retaining each card's manual disclosure preference. A manual
close can suppress the preview until the viewport next reaches the limit.
Leaving maximum zoom removes the temporary expansion. This projection also
covers read-only graph presentation. The existing viewport and layout rails
retain their separate persistence responsibilities.

```mermaid
flowchart LR
  Camera[Viewport zoom limit] --> Preview[Effective column disclosure]
  Manual[Manual disclosure preference] --> Preview
  Preview --> Card[Column preview and visible lineage]
```

## Model editor layout persistence

The Model editor reuses `PersistCanvasLayout` and `GetCanvasLayout` through
`CanvasModelLayoutSession`, a presentation adapter around the existing
`RelationalLayoutSession` and `canvasInteractionStore`. Its key contains the
authorized tenant, project, environment, Canvas and Model identities. Shell
passes its existing workspace scope; changing any key dimension replaces the
Workbench session above its model and layout hooks before the new scope renders.
Resetting only the nested layout provider would leave prior in-memory positions
available as a legacy seed for a different workspace.

Interactive layout children mount only after `_hasHydrated`. The Model adapter
does not queue pre-hydration gestures. A local layout record, including an
explicit empty position map, takes precedence over legacy authoring-session
positions. Legacy positions seed entry only when no local record exists.
Restoring either source does not persist it as a new user action.

Settled drag, keyboard movement and Arrange publish the complete position map
through `setCanvasNodePositions`. The existing session callback remains for
Apply compatibility. Active drag frames, cancellation, hydration and scope
replacement publish nothing. An absent-to-empty position map creates a local
record once; subsequent equivalent writes are suppressed. Local coordinates
survive Model close/reopen and browser reload without semantic Apply.

Accepted card removal retains the displayed graph's compact coordinates before
the owning `ConfigureCanvasDvtNode` command replaces the tree with its editable
graph. The viewport captures automatic and manually positioned cards by stable
relation identity, including Output, and publishes through the existing layout
callback. The layout still derives detail offsets from card sizes. Canceling or
rejecting a removal proposal publishes nothing. Arrange clears the retained
coordinates through the same layout command.

### Layout across contextual SQL generation

Common canonical-document reconciliation transfers only coordinates already
present in the scoped position map. Missing entries remain automatic, including
Output. A saved visual edit must not turn the previous automatic arrangement
into fixed anchors. Existing accepted card-removal capture remains its explicit
policy; cancellation does not acquire that intention.

Generating a Model from its contextual SQL editor preserves the compact
coordinates of surviving inputs, operations and Output. A changed semantic digest
is not a layout reset. The Generate owner captures compact placement before
applying its proposal, then requests preservation explicitly after an accepted,
non-aborted command. Bind that one-shot intention to the existing workspace,
Canvas and Model layout key and the previous and confirmed target documents.
Use the session's existing exact document identity,
`jcsCanonicalize(document.sidecar)`, for both sides of that match. The sidecar
includes the plan SHA and authoring IDs: regenerating the same SQL can retain
the plan SHA while changing those IDs. Comparing the plan SHA alone cannot
identify the confirmed target document. No additional hash or registry is needed.
The local adapter reconciles that admitted transition by exact surviving
relation identity first, then by a unique
exact correspondence of canonical operation semantics and ordered input
provenance. Relation anchors and newly allocated local identities do not define
presentation equivalence. Source and producer contracts, expressions, types and
the plan environment remain part of the comparison. Labels, tree paths,
operation kinds or ordinal positions alone cannot establish correspondence.

Ambiguous, changed and unmatched operations are new cards. Place only those
cards in deterministic free space around the preserved rectangles, accounting
for card bounds and Output. Do not move surviving cards to make room or use
Generate as an implicit Arrange. Existing manual overlaps remain user-owned.
Explicit Arrange retains its current reset behavior.

While the matching SQL apply is in transit, defer common reconciliation. When
the confirmed target arrives, consume its matching intention once and reconcile
once. Rejection, abort, cancellation, a different document or a scope or Model
change cannot publish captured compact positions or attach them to a later
edit. The capture is local presentation data; it adds no semantic metadata,
store, query, session or save command. Ordinary reconciliation continues to
migrate explicit positions only.

The reconciliation changes local coordinates through `PersistCanvasLayout`;
it never rewrites relation IDs, semantic documents or protected save payloads.
Close/reopen and local-store rehydration must retain the resulting coordinates.
SQL validation, preview, concurrency denial and the single protected authoring
save retain their existing owners. Rejected or stale proposals publish no
replacement canonical tree and therefore perform no layout transition.

```mermaid
flowchart LR
  Ordinary[Ordinary accepted document] --> Manual[Transfer explicit positions only]
  Generate[Contextual Generate owner] --> Capture[Capture compact positions before apply]
  Capture --> Accepted[Accepted command and matching scoped target document]
  Accepted --> Intent[Consume preservation intention once]
  Intent --> Match[Exact identity or unique semantic correspondence]
  Match --> Fixed[Surviving cards and Output stay fixed]
  Intent --> New[Unmatched cards]
  Fixed --> Place[Place only new rectangles in free space]
  New --> Place
  Place --> Local[Existing local layout store]
  Manual --> Local
  Local --> Reopen[Close, reopen and rehydrate]
```

The [prospective rationale and finite Q scope](https://github.com/dunay2/dvt/issues/3951#issuecomment-7170568838)
govern the change. The real contextual SQL journey must check positions before
Generate, after its accepted save, after reopening and after reload. Negative
coverage retains changed or ambiguous SQL correspondence and explicit Arrange.
The [transition-intention correction](https://github.com/dunay2/dvt/issues/3951#issuecomment-7179666751)
separates that explicit Generate policy from ordinary automatic reflow. Its
negative coverage retains missing entries after all native cancellation reasons,
manual placement, rejected or aborted Generate, mismatched document or scope,
and repeated acknowledgement without another publication or protected save.
The [exact-document refinement](https://github.com/dunay2/dvt/issues/3951#issuecomment-7180245280)
also covers regenerated documents with the same plan SHA and different sidecar
IDs, and declares their actual controlled browser consumers in the existing
registry.

One pure Canvas-position value predicate serves store write suppression, outer
Canvas persistence, and relational layout restoration. Equivalent record or Map
coordinates are acknowledgements of the current placement; they do not reset
movement-owned extent or expansion. A genuinely changed restored position map
retains the existing reset behavior. The full Workbench owns scoped lifetime;
the persistence adapter does not add a second keyed lifetime boundary.

```mermaid
flowchart LR
  Scope[Workspace Canvas and Model identity] --> Query[GetCanvasLayout]
  Query --> Ready{Store hydrated?}
  Ready -->|no| Wait[Defer interactive mount]
  Ready -->|yes| Seed[Local record or legacy seed when absent]
  Seed --> Session[RelationalLayoutSession inside keyed Workbench]
  Session -->|settled movement| Persist[PersistCanvasLayout]
  Persist --> Store[Existing canvasInteractionStore]
```

The adapter owns no graph semantics, dirty detection, protected draft save,
Preview, SQL or compiler behavior. Semantic Cancel keeps its existing edit
discard behavior; it does not undo independently persisted presentation layout.
Existing card-gesture capability checks remain in force. Missing workspace
identity cannot borrow another workspace's layout or create a global storage key.
The [prospective rationale, scope and negative-test matrix](https://github.com/dunay2/dvt/issues/3747#issuecomment-6715600559)
govern this boundary repair.

## Public API

| API                                          | Owner                                 | Responsibility                                                                                 |
| -------------------------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `CanvasModelLayoutSession`                   | `CanvasModelLayoutSession.tsx`        | Restore and persist Model card coordinates under the hydrated workspace, Canvas and Model key. |
| `useCanvasLayoutPersistence(...)`            | `useCanvasLayoutPersistence.ts`       | Return node-position, node-drag, and viewport persistence handlers.                            |
| `handleNodePositionsSave`                    | `useCanvasLayoutPersistence.ts`       | Persist a complete node-position map for the active layout key.                                |
| `handleNodeDragStop`                         | `useCanvasLayoutPersistence.ts`       | Persist the final drag-stop event payload over stale React Flow arrays.                        |
| `handleViewportChange`                       | `useCanvasLayoutPersistence.ts`       | Persist viewport only after hydration and graph readiness.                                     |
| `shouldSeedCanvasLayoutFromRemoteDraft(...)` | `canvasDraftLayoutHydrationPolicy.ts` | Allow remote draft coordinates to seed local layout only when no local card positions exist.   |
| `useCanvasViewportGraphModel(...)`           | `useCanvasViewportGraphModel.ts`      | Project canonical graph nodes into live React Flow viewport nodes.                             |
| `CanvasViewport` callbacks                   | `CanvasViewport.tsx`                  | Forward governed React Flow gesture callbacks only.                                            |
| `setCanvasGridVisible(...)`                  | `uiLayoutStore.ts`                    | Persist whether the viewport grid is rendered.                                                 |
| `setCanvasGridColor(...)`                    | `uiLayoutStore.ts`                    | Persist the grid line color as a normalized hex color.                                         |
| `setCanvasSnapToGrid(...)`                   | `uiLayoutStore.ts`                    | Persist whether React Flow drag and auto-layout coordinates snap to the grid.                  |
| `ConfigureCanvasViewportPreferences`         | Canvas shell chrome command rail      | Apply grid and snap preferences without changing graph authority.                              |
| `useCanvasInspectorListOrder(...)`           | `useCanvasInspectorListOrder.ts`      | Reconcile and persist Source Inspector column and outgoing-relationship identity order.        |
| `useInspectorListReorder(...)`               | `useInspectorListReorder.ts`          | Apply the shared pointer and `Alt+Arrow` presentation-order gesture.                           |
| `setCanvasInspectorListOrder(...)`           | `canvasInteractionStore.ts`           | Persist one reconciled Inspector list order for a workspace and Source node.                   |

## Invariants

The relational editor uses the same settled-gesture boundary within its local
layout session. `useRelationalCardMovement` translates events;
`useRelationalCardPlacement` owns provisional coordinates, geometry and their
confirmation; `RelationalLayoutSession` composes viewport and disclosure state.
Pointer frames never invoke the position-publication callback. Release invokes
it once. Escape, pointer cancellation, lost capture and an abandoned view restore
the pre-drag position map, expansion frame and scroll extent without publishing.
Restoration must preserve missing entries: an automatic card must remain free
to reflow after a later graph change. Keyboard moves and explicit card placement
remain settled one-shot changes. None of these adapters writes graph semantics,
calls protected draft persistence, or starts Preview/data execution.

- Node-position persistence only runs after the route-local layout store has
  completed automatic hydration.
- Viewport persistence runs after layout hydration and after the graph query is
  no longer pending.
- Outer Canvas node-position observations captured before hydration are queued
  and flushed after hydration completes; they must not be dropped. The Model
  adapter instead defers interactive mounting until hydration completes.
- Drag-stop persistence trusts the `draggedNode` event payload over the stale
  viewport snapshot. React Flow supplies only the dragged selection in its final
  node-array payload; merge those final coordinates into the complete current
  viewport map so moving one selection preserves every other node position.
- Active drag frames are not layout durability boundaries and must not persist
  route-local node positions merely because the pointer moved.
- A settled observer frame following an active drag does not persist the drag a
  second time; `handleNodeDragStop` is the drag completion durability boundary.
- Settled coordinate changes that did not come from an active pointer drag may
  still persist through the viewport-model observer.
- Remote draft coordinates may seed route-local layout only when the active
  workspace layout has no locally persisted node positions.
- Bootstrap and reload must not overwrite operator-owned card positions after a
  browser refresh. The protected draft remains authoritative for graph meaning,
  but not for route-local card layout once the operator has persisted layout.
- The component must not import draft-authoring ports, API clients, or
  protected draft save functions.
- The controller must pass both `graphModel.nodes` and
  `store.persistedNodePositions`; layout persistence must not reconstruct graph
  truth itself.
- Grid preferences are workbench visual preferences. They must be persisted in
  `uiLayoutStore`, not in the protected draft and not in
  `canvasInteractionStore`.
- `CanvasViewport` may hide the React Flow background grid, but that must not
  disable node dragging, edge editing, or layout persistence.
- Snap-to-grid may adjust renderer coordinates produced by drag or auto-layout,
  but it must not modify canonical node identity, node kind, graph edges, or
  protected draft authority.
- Viewport edges connect only visible nodes present in the canonical projection.
  Unresolved draft endpoints remain in the authoring working set, but their edges
  do not render. Edge projection depends on semantic membership, not node position
  or dragging flags.
- Auto-layout must preserve React Flow node type, data, and gesture capability;
  layout is a coordinate projection, not a node replacement authority.
- Source Inspector order may persist only after local-store hydration, with an
  editable workspace scope. Pre-hydration gestures cannot overwrite saved order.
- Reconciliation removes stale and duplicate identities durably and appends new
  identities in canonical order.
- Reordering Inspector columns or outputs changes presentation only. It must not
  mutate Source metadata, column semantics, graph edges, or canonical input order.
- Pointer and keyboard reordering keep the moved row selected and focused, show
  the drop position, and announce the completed move.

## Command And Query Rails

Canonical local catalog:
`docs/architecture/components/web/graph/canvas-workbench-command-query-catalog.md`.

| Rail                                 | Type    | DDD owner                                | Application surface                                             | Negative coverage                                                       |
| ------------------------------------ | ------- | ---------------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `PersistCanvasLayout`                | command | `CanvasLayoutProjection` value object    | layout persistence hook, Inspector order hook and Source panels | pending query and pre-hydration persistence are blocked or queued       |
| `GetCanvasLayout`                    | query   | `CanvasLayoutProjection` value object    | store hydration and Inspector order reconciliation              | local layout is not overwritten; stale Inspector identities are removed |
| `ConfigureCanvasViewportPreferences` | command | `CanvasViewportPreferences` value object | `uiLayoutStore` and Canvas presentation surfaces                | hidden grid keeps node creation and drag enabled                        |

`ConfigureCanvasViewportPreferences` is intentionally local to the Web Graph
bounded frontend context. It changes operator presentation preferences only.
Any backend draft write, graph mutation, or workspace-wide settings API for the
same intent would be a new rail and must be planned separately before code is
added.

## Transitions

### Drag persistence

```mermaid
sequenceDiagram
  participant Operator
  participant Viewport as CanvasViewport
  participant Layout as useCanvasLayoutPersistence
  participant Store as canvasInteractionStore

  Operator->>Viewport: drag card from governed handle
  Viewport->>Viewport: update live React Flow geometry and required ephemeral interaction
  Note over Viewport,Layout: active drag frames do not persist layout
  Operator->>Viewport: release card
  Viewport->>Layout: onNodeDragStop(event, draggedNode, allNodes)
  Layout->>Layout: mergeDraggedNodePosition(current nodes + dragged selection, draggedNode)
  Layout->>Store: setCanvasNodePositions(layoutKey, final positions)
  Note over Layout,Store: settled observer does not write the same drag again
```

### Viewport preference command

```mermaid
flowchart LR
  Toolbar["CanvasToolbar / Canvas settings controls"] --> Command["ConfigureCanvasViewportPreferences"]
  Command --> Store["uiLayoutStore persisted visual preferences"]
  Store --> Viewport["CanvasViewport"]
  Viewport --> Background["React Flow Background visibility and color"]
  Viewport --> Snap["React Flow snapToGrid and snapGrid"]
  Snap --> Layout["auto-layout snapped coordinates when enabled"]
  Layout --> Projection["CanvasLayoutProjection"]
```

### Settled viewport observation

```mermaid
stateDiagram-v2
  [*] --> ObserveNodes
  ObserveNodes --> ActiveDrag: any node dragging=true
  ActiveDrag --> DragOwnedByStop: drag frame settles
  DragOwnedByStop --> ObserveNodes: observer records no duplicate persistence
  ObserveNodes --> SettledCandidate: positions changed without active drag
  SettledCandidate --> Noop: same as persistedNodePositions
  SettledCandidate --> Persist: changed and route can persist
  Persist --> Queued: hydration incomplete
  Queued --> Persist: hydration completes
  Persist --> ObserveNodes
```

### Remote draft layout seeding

```mermaid
flowchart LR
  RemoteDraft["Remote draft nodePositions"] --> Policy["canvasDraftLayoutHydrationPolicy"]
  LocalLayout["Local workspace layout store"] --> Policy
  Policy -->|local positions empty| Seed["seed canvasInteractionStore"]
  Policy -->|local positions present| Preserve["preserve operator layout"]
  Preserve --> Projection["viewport projection uses local positions first"]
  RemoteDraft --> Projection
```

### Source Inspector list order

The Source Inspector projects outgoing Canvas relationships in the **Outputs**
section. Each row identifies the connected node and the relation. The Source's
physical origin remains in its resource metadata. A single output is displayed
as a read-only row. Multiple outputs can be reordered in an editable, hydrated
layout through the existing Inspector ordering control.

```mermaid
stateDiagram-v2
  [*] --> CanonicalOrder
  CanonicalOrder --> AwaitHydration: layout store not hydrated
  AwaitHydration --> Reconcile: hydration completes
  CanonicalOrder --> Reconcile: persisted order exists
  Reconcile --> PersistCleanOrder: stale or duplicate identities found
  Reconcile --> Ready: order already clean
  PersistCleanOrder --> Ready
  Ready --> PersistMovedOrder: pointer drop or Alt+Arrow
  PersistMovedOrder --> Ready: keep moved row focused
```

## Consumers

Direct consumers:

- `useCanvasController.ts`
- `CanvasViewport.tsx`
- `useCanvasViewportGraphModel.ts`
- `canvasInteractionStore`
- `useCanvasInspectorListOrder.ts`
- `useInspectorListReorder.ts`
- `SourceColumnsPanel.tsx`
- `SourceInputsOutputsPanel.tsx`
- `CanvasNodeWorkbenchPanel.tsx`

Indirect consumers:

- Canvas browser operability flows
- route-level persistence tests
- selected-closure live proof scripts

## Fowler Reading

| Pattern                       | Local expression                              | Maturity rule                                                  |
| ----------------------------- | --------------------------------------------- | -------------------------------------------------------------- |
| Presentation Model            | viewport graph model                          | Keep renderer coordinates separate from graph semantics.       |
| Application Controller seam   | `useCanvasLayoutPersistence()`                | Coordinate layout effects without owning draft authority.      |
| Intention-Revealing Interface | `handleNodeDragStop` payload merge            | Name the stale snapshot hazard directly.                       |
| Policy Object                 | hydration and equality guards                 | Persist only when hydrated and materially changed.             |
| Value Object                  | `CanvasViewportPreferences`                   | Keep visual preferences separate from graph truth.             |
| Application Controller seam   | `CanvasToolbar` command callbacks             | Route visual commands without making toolbar own state.        |
| Presentation Model            | Source Inspector ordered identity lists       | Keep operator list order separate from Source and graph truth. |
| Policy Object                 | Inspector hydration and reconciliation guards | Persist only editable, hydrated, clean identity order.         |

## Negative Coverage

Primary tests:

- `apps/web/src/app/views/canvas/CanvasModelLayoutSession.test.tsx`
- `apps/web/cypress/e2e/canvas/canvas-relational-layout-persistence.cy.ts`
- `apps/web/src/app/views/canvas/relational-layout/RelationalCardCancellation.test.tsx`
- `apps/web/src/app/views/canvas/CanvasRelationalTreeLayout.architecture.test.ts`
- `apps/web/cypress/e2e/canvas/canvas-relational-card-cancellation.cy.ts`

- `apps/web/src/app/views/canvas/useCanvasController.persistence.test.tsx`
- `apps/web/src/app/views/canvas/useCanvasViewportGraphModel.layout.test.tsx`
- `apps/web/src/app/views/canvas/CanvasViewport.test.tsx`
- `apps/web/src/app/views/canvas/canvasDraftRecoveryBoundary.architecture.test.ts`
- `apps/web/src/app/components/inspector/useCanvasInspectorListOrder.test.ts`
- `apps/web/src/app/components/inspector/SourceColumnsPanel.test.tsx`
- `apps/web/src/app/components/inspector/SourceInputsOutputsPanel.test.tsx`
- `apps/web/src/app/stores/canvasInteractionStore.test.ts`
- `apps/web/cypress/e2e/canvas/canvas-source-inspector-order.cy.ts`

The tests cover automatic store hydration, pre-hydration node-position queueing,
pending-query viewport denial, stale drag-stop payload replacement, active drag
non-persistence, drag-stop-only drag completion persistence, non-drag settled
coordinate persistence, remote-draft hydration not overwriting local layout after
refresh/reload, grid preference persistence, grid background visibility/color,
snap-to-grid propagation, snapped auto-layout coordinates, and semantic boundary
rules. Source Inspector tests cover pointer and keyboard order, hydration denial,
durable stale-identity reconciliation, focus and selection continuity, visible
drop position, persisted reload, and absence of graph writes.

Model layout tests use the real relational session and existing store to prove
settled durability, remount restoration, delayed hydration, every scope-key
dimension, local precedence including an empty map, and absence of writes from
cancel or hydration. The browser journey moves a real Model card, closes and
reopens its editor, then reloads and verifies the same position without Apply or
a protected semantic save.

## Drift To Watch

- Do not persist layout by calling the protected draft authoring port.
- Do not infer graph meaning from stored coordinates.
- Do not allow React Flow's stale `allNodes` array to overwrite the event
  payload for the dragged card.
- Do not reintroduce route-local layout persistence on active drag frames; the
  settled drag-stop gesture is the durability boundary.
- Do not let the settled viewport observer duplicate a drag-stop layout write.
- Do not let protected draft bootstrap or reload overwrite a workspace layout
  that already contains local card positions.
- Do not re-enable drag gestures outside `CanvasViewport` permission policy.
- Do not store grid visibility, grid color, or snap preferences in protected
  graph drafts.
  They are explicitly not in protected graph drafts.
- Do not let auto-layout replace node data/type fields or reintroduce
  handle-only dragging.
- Do not treat Canvas grid visibility, grid color, or snap-to-grid as draft
  semantics; they are route-local presentation preferences until a governed
  slice says otherwise.
- Do not let auto-layout become an edit-permission toggle. Layout may project
  positions, but graph editability remains owned by Canvas interaction policy.

## Backlog Signals

The following sanitized proposals are tracked in
`docs/planning/proposals/web-frontend-operability-backlog-20260430.md` and must
not live as scratch files under `apps/**`:

- new Canvas nodes should be placed inside the visible viewport;
- auto-layout should not make nodes immovable after it runs;
- Canvas should expose governed grid visibility and grid color preferences;
- Canvas should support optional snap-to-grid for node creation and dragging.

Future implementation must add command/query rails before code changes. Likely
rails are `ResolveCanvasNodeInitialPosition`, `ApplyCanvasLayout`,
`SetCanvasGridPresentation`, and `SetCanvasSnapToGridPreference`, all owned by
Canvas route-local presentation rather than protected draft persistence.

<a id="section-canvas-layout-persistence-user-stories"></a>

## Canvas Layout Persistence User Stories

### Purpose

These stories define the route-local layout and viewport preference scenarios
for Canvas. They keep layout behavior separate from protected authoring draft
authority.

Use with:

- `docs/architecture/components/web/graph/canvas-workbench-command-query-catalog.md`
- `docs/architecture/components/web/graph/canvas-layout-persistence-component.md`
- [Historical record](https://github.com/dunay2/dvt/blob/2df68680de46b9104282a58fd203a7eef551ca38/buzon/20260504-codex-fowler-canvas-workbench-tabs-and-layout-analysis-and-remediation.md)

### User Stories

#### US-CANVAS-LAYOUT-001 - Viewport Persistence

As a Canvas user, I want pan and zoom state to persist after hydration so my
workbench returns to the same viewport without changing graph meaning.

Acceptance:

- viewport writes execute `PersistCanvasLayout`;
- viewport reads execute `GetCanvasLayout`;
- pending graph queries block viewport persistence.

#### US-CANVAS-LAYOUT-002 - Node Drag Persistence

As a Canvas user, I want dragged node positions to persist after drag frames and
drag stop events.

Acceptance:

- active drag frames do not persist positions;
- drag-stop trusts the dragged node event payload;
- stale React Flow `allNodes` snapshots cannot overwrite the dragged node.

#### US-CANVAS-LAYOUT-003 - Remote Draft Seeding

As a returning Canvas user, I want remote draft coordinates to seed local
layout only when no local layout exists.

Acceptance:

- `shouldSeedCanvasLayoutFromRemoteDraft(...)` returns true only for empty
  local positions;
- local operator-owned positions survive reload;
- protected draft coordinates remain graph bootstrap input, not local layout
  authority after user persistence.

#### US-CANVAS-LAYOUT-004 - Grid Visibility

As a Canvas user, I want to show or hide the grid without changing graph
authority or disabling gestures.

Acceptance:

- grid visibility executes `ConfigureCanvasViewportPreferences`;
- hidden grid keeps node dragging and edge editing available when permissions
  allow;
- hidden grid is not persisted into the protected draft.

#### US-CANVAS-LAYOUT-005 - Grid Color

As a Canvas user, I want to set the grid color from the Canvas toolbar so the
workbench remains readable with different backgrounds.

Acceptance:

- grid color executes `ConfigureCanvasViewportPreferences`;
- invalid colors normalize or fall back through the palette policy;
- grid color is a route-local visual preference.

#### US-CANVAS-LAYOUT-006 - Snap To Grid

As a Canvas user, I want optional snap-to-grid behavior for drag and layout
coordinates.

Acceptance:

- snap-to-grid executes `ConfigureCanvasViewportPreferences`;
- snapped coordinates affect renderer layout projection only;
- node identity, node kind, edges, and protected draft authority are unchanged.

#### US-CANVAS-LAYOUT-008 - Auto-Layout Keeps Dragging

As a Canvas user, I want auto-layout to reposition nodes without making them
immovable.

Acceptance:

- auto-layout is coordinate projection;
- React Flow node type and data survive the projection;
- node drag handles remain available when edit permissions allow.

#### US-CANVAS-LAYOUT-009 - Visible Initial Node Placement

As a Canvas user adding a new node, I want the new node to appear inside the
visible viewport.

Acceptance:

- this scenario is a tracked future rail unless implemented in the current
  slice;
- likely rail: `ResolveCanvasNodeInitialPosition`;
- the command must use viewport bounds without mutating graph meaning.

#### US-CANVAS-LAYOUT-010 - Source Inspector List Order

As a Canvas user, I want to reorder Source columns and outgoing relationships
so the Inspector keeps the presentation order I use to analyse the Source.

Acceptance:

- pointer drag and `Alt+ArrowUp/Down` execute `PersistCanvasLayout` only after
  local-store hydration and with edit permission;
- the order survives reload for the same workspace and Source;
- stale or duplicate identities are removed and new identities append in
  canonical order;
- the moved row remains selected and focused, and the drop position and result
  are perceivable;
- Source metadata, column semantics, graph edges, and input order do not change.

### Scenario Matrix

| Story                | Rail                                      | DDD owner                      | Primary proof                               | Negative proof                             |
| -------------------- | ----------------------------------------- | ------------------------------ | ------------------------------------------- | ------------------------------------------ |
| US-CANVAS-LAYOUT-001 | `PersistCanvasLayout`, `GetCanvasLayout`  | `CanvasLayoutProjection`       | `useCanvasController.persistence.test.tsx`  | pending query blocks viewport persistence  |
| US-CANVAS-LAYOUT-002 | `PersistCanvasLayout`                     | `CanvasLayoutProjection`       | `useCanvasController.persistence.test.tsx`  | stale `allNodes` cannot win                |
| US-CANVAS-LAYOUT-003 | `GetCanvasLayout`                         | `CanvasLayoutProjection`       | `canvasDraftLayoutHydrationPolicy` tests    | local positions are not overwritten        |
| US-CANVAS-LAYOUT-004 | `ConfigureCanvasViewportPreferences`      | `CanvasViewportPreferences`    | `CanvasViewport.test.tsx`                   | hidden grid keeps dragging enabled         |
| US-CANVAS-LAYOUT-005 | `ConfigureCanvasViewportPreferences`      | `CanvasViewportPreferences`    | toolbar/store tests                         | invalid colors normalize                   |
| US-CANVAS-LAYOUT-006 | `ConfigureCanvasViewportPreferences`      | `CanvasViewportPreferences`    | viewport/layout tests                       | snap does not mutate graph identity        |
| US-CANVAS-LAYOUT-007 | `ConfigureCanvasViewportPreferences`      | `CanvasViewportPreferences`    | store, route, toolbar tests                 | hidden guide keeps node creation available |
| US-CANVAS-LAYOUT-008 | `PersistCanvasLayout`                     | `CanvasLayoutProjection`       | `CanvasViewport.test.tsx`                   | auto-layout cannot strip node data/type    |
| US-CANVAS-LAYOUT-009 | future `ResolveCanvasNodeInitialPosition` | future initial-position policy | future Cypress/unit proof                   | node cannot spawn outside visible viewport |
| US-CANVAS-LAYOUT-010 | `PersistCanvasLayout`, `GetCanvasLayout`  | `CanvasLayoutProjection`       | Inspector panel, store and Chrome E2E tests | no Source metadata or graph-edge mutation  |

### TDD Traceability

- Existing persistence tests prove hydration, drag, viewport, and remote seeding
  behavior.
- This story document adds semantic coverage so future changes cannot hide
  layout preferences in protected draft semantics.
- A future implementation of `ResolveCanvasNodeInitialPosition` must start with
  a failing test for off-screen node creation.
- US-CANVAS-LAYOUT-010 starts with failing panel tests for pointer and keyboard
  order, then proves hydration, reconciliation, focus, persisted reload, and no
  graph write in unit, presentation, and visible Chrome coverage.

> Acceptance scope status: Active. Owner: Frontend / Architecture.
