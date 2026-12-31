---
title: Canvas Shell Component
status: Active
owner: Frontend / Architecture
last_reviewed: 2026-11-08
---

# Canvas Shell Component

## Purpose

Define the public component contract for the Canvas shell.

This component owns:

- three-panel workbench layout
- local chrome composition
- wiring of route-owned panels, viewport, and toolbar surfaces
- the semantic grouping of shell inputs by concern

It does not own draft truth, persistence, route posture derivation, or graph
mutation policy.

## Governing sources

- [Canvas Component Map And Modernization Review](graph-frontend-architecture.md#section-canvas-component-map-and-modernization-review)
- [Canvas Route Composition Component](graph-frontend-architecture.md#section-canvas-route-composition-component)
- [Canvas Route Presentation Component](graph-frontend-architecture.md#section-canvas-route-presentation-component)
- [Canvas Controller Current To Target Architecture](canvas-authoring-runtime-component.md#section-canvas-controller-current-to-target-architecture)
- [Graph Route Bootstrap Architecture](graph-frontend-architecture.md#section-graph-route-bootstrap-architecture)

## Reading rule

Read the component in this order:

1. `canvasShell.types.ts`
   grouped public API and concern boundaries
2. `canvasShellBuilder.types.ts`
   concern-scoped builder inputs for route-owned shell assembly
3. `canvasShellLayoutBuilder.tsx`, `canvasShellPanelsBuilder.ts`,
   `canvasShellGraphBuilder.ts`, `canvasShellToolbarBuilder.ts`,
   `canvasShellGraphCommandsBuilder.ts`, and
   `canvasShellChromeCommandsBuilder.ts`
   concern-owned subbuilders for the grouped shell contract
4. `canvasShellPropsBuilder.tsx`
   orchestrator over the shell subbuilders
5. `docs/architecture/components/web/graph/graph-frontend-architecture.md`
   route-level explanation of how the shell builder fits with publication and
   modal hosting
6. `Canvas.tsx`
   route composition that delegates shell contract construction
7. `CanvasShell.tsx`
   layout and chrome composition over the grouped contract;
   `useCanvasShellGraphPresentation.ts` owns card and inspector projection, while
   `canvasShellWorkbenchSurfaces.tsx` assembles the retained Code and Model surfaces
   from their existing session owners. The shell delegates these responsibilities
   without repeating projection policy or constructing a second Model editor.
8. `CanvasShell.test.tsx`
   behavior proofs for explorer, viewport, and import wiring

If a change introduces new top-level shell props directly in `Canvas.tsx`, the
component contract has likely regressed.

## Public API

The shell contract is public through these grouped objects:

- `CanvasShellLayout`
- `CanvasShellPanels`
- `CanvasShellGraph`
- `CanvasShellToolbar`
- `CanvasShellGraphCommands`
- `CanvasShellChromeCommands`
- `CanvasShellProps`
- `buildCanvasShellLayout(...)`
- `buildCanvasShellPanels(...)`
- `buildCanvasShellGraph(...)`
- `buildCanvasShellToolbar(...)`
- `buildCanvasShellGraphCommands(...)`
- `buildCanvasShellChromeCommands(...)`
- `buildCanvasShellProps(...)`

The canonical route builds one `CanvasShellProps` value and passes it to
`CanvasShell`.

`CanvasShellPanels.authoringNodeKinds` is the ready-canvas node creation
catalog exposed to the `Insert` surface. It must be derived from the active
`canvasDocument.kind` and its matching `CanvasKindRegistration.nodeKinds`.

## Contract rationale

Compose existing presentation owners directly. Forwarding their props or
returning a fixed size alone does not justify another private component or
resolver. Keep seams with their own state, policy or lifecycle; pass static
configuration to the existing Frame. Architecture tests guard ownership and
delegation, not the existence of props-only wrappers or constant resolvers.

The shell groups its inputs by responsibility:

<!-- markdownlint-capture -->
<!-- markdownlint-disable MD013 MD060 -->

| Group            | Owned concern                                              | Must not absorb                           |
| ---------------- | ---------------------------------------------------------- | ----------------------------------------- |
| `layout`         | shell frame, panel visibility, center-surface slotting     | graph truth or toolbar policy             |
| `panels`         | explorer and inspector context, permissions, focus handoff | viewport wiring or toolbar workflow logic |
| `graph`          | React Flow projection inputs                               | route mutation commands                   |
| `toolbar`        | route-visible toolbar posture and workflow state           | viewport event handlers                   |
| `graphCommands`  | viewport and import interaction callbacks                  | shell chrome toggles                      |
| `chromeCommands` | shell-local chrome and toolbar command handlers            | React Flow primitive callbacks            |

<!-- markdownlint-restore -->

## File responsibilities

<!-- markdownlint-capture -->
<!-- markdownlint-disable MD013 MD060 -->

| File                                  | Owned concern                                           | Public to other modules |
| ------------------------------------- | ------------------------------------------------------- | ----------------------- |
| `canvasShell.types.ts`                | grouped contract vocabulary                             | yes                     |
| `canvasShellBuilder.types.ts`         | concern-scoped input vocabulary for shell builder seams | local builder API       |
| `canvasShellLayoutBuilder.tsx`        | layout concern assembly                                 | local builder API       |
| `canvasShellPanelsBuilder.ts`         | panel concern assembly                                  | local builder API       |
| `canvasShellGraphBuilder.ts`          | graph concern assembly                                  | local builder API       |
| `canvasShellToolbarBuilder.ts`        | toolbar concern assembly                                | local builder API       |
| `canvasShellGraphCommandsBuilder.ts`  | viewport and import command assembly                    | local builder API       |
| `canvasShellChromeCommandsBuilder.ts` | shell chrome command assembly                           | local builder API       |
| `canvasShellPropsBuilder.tsx`         | route-owned shell contract orchestration                | yes                     |
| `useCanvasRoutePresentationSync.ts`   | route publication and bootstrap sync                    | adjacent route seam     |
| `CanvasModalHost.tsx`                 | route-owned modal hosting                               | adjacent route seam     |
| `Canvas.tsx`                          | route composition plus shell and modal handoff          | consumer only           |
| `CanvasShell.tsx`                     | three-panel shell layout and local chrome               | yes                     |
| `CanvasShell.test.tsx`                | runtime behavior proof for the shell contract           | test only               |

<!-- markdownlint-restore -->

## Current topology after hard cut

An admitted `StartRun` closes the plan dialog and navigates to the returned Run ID.
Opening the outgoing Flow's SQL drawer here would resize a graph being removed and
overwrite the user's layout. Only explicit drawer commands and operations that
render their result in the drawer, such as a data sample, may reveal it.

```mermaid
flowchart LR
  Receipt[StartRun receipt] --> Detail[Open Run by ID]
  Sample[Show data sample] --> Drawer[Reveal operational drawer]
```

```mermaid
flowchart LR
  Controller["useCanvasController"] --> Route["Canvas.tsx"]
  Route --> Builder["buildCanvasShellProps(...)"]
  Builder --> LayoutBuilder["buildCanvasShellLayout(...)"]
  Builder --> PanelsBuilder["buildCanvasShellPanels(...)"]
  Builder --> GraphBuilder["buildCanvasShellGraph(...)"]
  Builder --> ToolbarBuilder["buildCanvasShellToolbar(...)"]
  Builder --> GraphCmdsBuilder["buildCanvasShellGraphCommands(...)"]
  Builder --> ChromeCmdsBuilder["buildCanvasShellChromeCommands(...)"]
  LayoutBuilder --> Contract["CanvasShellProps"]
  PanelsBuilder --> Contract
  GraphBuilder --> Contract
  ToolbarBuilder --> Contract
  GraphCmdsBuilder --> Contract
  ChromeCmdsBuilder --> Contract

  Contract --> Layout["layout"]
  Contract --> Panels["panels"]
  Contract --> Graph["graph"]
  Contract --> Toolbar["toolbar"]
  Contract --> GraphCmds["graphCommands"]
  Contract --> ChromeCmds["chromeCommands"]

  Layout --> Shell["CanvasShell.tsx"]
  Panels --> Shell
  Graph --> Shell
  Toolbar --> Shell
  GraphCmds --> Shell
  ChromeCmds --> Shell

  Shell --> Explorer["DbtExplorer"]
  Shell --> Viewport["CanvasViewport"]
  Shell --> Inspector["InspectorPanel"]
  Shell --> Import["SourceImportWizard"]
  Shell --> ToolbarSurface["CanvasToolbar"]
```

Ready-canvas authoring adds this narrower semantic flow:

```mermaid
flowchart LR
  CanvasDoc["canvasDocument.kind"] --> PanelsBuilder["buildCanvasShellPanels"]
  Runtime["availableCanvasKinds"] --> PanelsBuilder
  Permissions["effective permissions"] --> PanelsBuilder
  PanelsBuilder --> NodeKinds["panels.authoringNodeKinds"]
  NodeKinds --> Shell["CanvasShell"]
  Shell --> Insert["CanvasToolbar Insert"]
  Insert --> Command["graphCommands.onCreateAuthoringNode"]
```

## Transitions

The shell does not own domain transitions. It owns only UI composition
transitions:

```mermaid
flowchart TD
  Route["Canvas.tsx builds shellProps"] --> Shell["CanvasShell"]
  Shell --> ExplorerVisible["explorer visible or hidden"]
  Shell --> InspectorVisible["inspector visible or hidden"]
  Shell --> CenterSurface["custom center surface or viewport"]
  Shell --> ImportWizard["import wizard open or closed"]
```

## Invariants

- `CanvasShell` consumes grouped concern objects, not a flat all-fields-at-top
  prop bag.
- `Canvas.tsx` is the only route-level composition site for `CanvasShell`.
- `Canvas.tsx` delegates shell contract assembly to `buildCanvasShellProps(...)`
  instead of building banner, center-surface, and command groups inline.
- shell subbuilders consume concern-scoped builder args, not the full
  route-composer bag.
- Toolbar posture must arrive through `toolbar`, not through locally inferred
  booleans inside `CanvasShell.tsx`.
- Viewport callbacks must arrive through `graphCommands`, not through mixed
  shell chrome command bags.
- Explorer and inspector visibility belong to `layout`; node and permission
  context belong to `panels`.
- Ready-canvas node creation choices belong to `panels.authoringNodeKinds` and
  must be resolved from the active canvas runtime registration.
- `CanvasShell.tsx` must keep ready-canvas creation on the `Insert` path through
  `graphCommands.onCreateAuthoringNode`; it must not mutate draft state.
- `CanvasShell.tsx` must not pass node-kind creation catalogs or creation
  commands to the Workspace Explorer.
- `CanvasShell.tsx` may compose local UI state such as import dialog openness,
  but it must not become a persistence or route-state authority.
- `CanvasShell.tsx` must keep sizing and rail composition behind named local
  seams rather than nested inline ternary logic or one broad render body.

## Consumers

- `Canvas.tsx`
- `CanvasShell.tsx`
- `CanvasShell.test.tsx`
- `canvasShellPanelsBuilder.test.ts`

## Fitness functions

The canonical checks for this component are:

- `Canvas.architecture.test.tsx`
- `CanvasShell.architecture.test.tsx`
- `canvasShellBuilder.types.architecture.test.ts`
- `canvasShellPropsBuilder.architecture.test.ts`
- `canvasShell.types.architecture.test.ts`
- `CanvasShell.test.tsx`
- `@dvt/web` typecheck

## Drift to watch

- if `Canvas.tsx` starts passing dozens of top-level props again, semantic
  grouping has regressed
- if `Canvas.tsx` starts rebuilding the shell contract inline, the builder seam
  has regressed
- if `canvasShellPropsBuilder.tsx` starts assembling `layout`, `panels`,
  `graph`, `toolbar`, or command groups inline again, subbuilder ownership has
  regressed
- if shell subbuilders start accepting the full route-composer args bag again,
  semantic builder ownership has regressed
- if `CanvasShell.tsx` starts deriving toolbar or route posture locally, shell
  composition has leaked into presentation policy
- if `CanvasShell.tsx` or `DbtExplorer.tsx` starts constructing a global node
  catalog, ready-canvas authoring has drifted away from runtime policy
- if `DbtExplorer.tsx` receives `authoringNodeKinds`, `nodeKinds`, or
  `onCreateAuthoringNode`, resource browsing and object creation have drifted
  back together
- if viewport and chrome callbacks mix again inside one command bag, command
  ownership has drifted backwards

<a id="section-canvas-workbench-screen-composition-component"></a>

## Canvas Workbench Screen Composition Component

### Owned Concern

This component owns the whole `/canvas` workbench screen composition at the
boundary between persistent shell chrome and Canvas route chrome. It decides
where global navigation, workspace context, Canvas commands, first-document
copy, and visual preferences are presented.

It does not own graph persistence, protected draft semantics, Admin route
behavior, Plugins route behavior, or backend contracts.

### Approved Menu Responsibility Contract

[The bounded menu cut](https://github.com/dunay2/dvt/issues/3622), approved under
issue #3296, replaces the older mixed `ShellMenu` placement. It does
not accept the entire Figma migration or introduce another application rail.
The later explicit [#3765 instruction](https://github.com/dunay2/dvt/issues/3765#issuecomment-6724940225)
replaces its Raven-dropdown placement with direct icons in the existing left
activity rail. The subsequent project consolidation removes File, moves dbt import
to Code. The header opens the granted workspace selector, Manage projects owns
creation, and View hosts Canvas snapshots. Raven remains noninteractive identity.

| Surface            | Owned concern                                                            | Existing authority                                                                                 |
| ------------------ | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Left shell rail    | Single Canvas entry, contextual Git, remaining destinations; About below | `ListShellNavigationItems`, `ConfigureCanvasViewportPreferences`, `GetCompiledApplicationMetadata` |
| Header context     | Active scope and selection of authorized destinations                    | `GetEffectiveWorkspaceContext`, `SelectWorkspaceScope`                                             |
| Code workspace     | Project file tree, open files and dbt import                             | Existing Code admission, workspace file queries and `ImportDbtProject`                             |
| View menu          | Explorer/drawer recovery, focus, language and Canvas snapshots           | Existing layout and snapshot commands, `ConfigureApplicationLanguage`                              |
| Execution controls | Existing explicit execution intent/readiness                             | Unchanged operational contribution                                                                 |

```mermaid
flowchart LR
  Rail[Direct left shell links] --> Routes[Existing Router navigation and pending-edit guard]
  Rail --> About[Existing About dialog and focus return]
  Rail --> Project[Manage projects]
  Project --> Scope[Granted scope port and read-only context]
  Project --> Contribution[Existing creation and snapshot commands]
  Code[Code workspace] --> Files[Existing file queries and dbt import]
  View[View] --> Layout[Existing layout and language preferences]
```

Each action has one menu owner. Controllers retain lifecycle and dispatch;
concern-specific templates own passive markup and shared chrome styles. No
generic menu framework, new store or second command catalog is introduced.
Menu opening does not execute data queries or change graph authoring state.

Focus follows the selected intent: closing Code returns to Canvas; canceling dbt
import returns to its Code action, with the durable Code rail as fallback after
an authority change. Project creation and granted-scope recovery return to Project. A menu closing to open
an editor/dialog must not steal the receiving surface's focus. Router navigation
must preserve the existing unapplied-edit guard.

Source import still registers only; dragging creates an instance. This contract
does not add Source double-click/Insert creation, change JOIN output, or expose
unimplemented Edit/Undo/Insert/Run/Help capabilities.

### Source Occurrence Output Selection

The applied Model inspector selects the occurrence's direct contribution to the
Model's root Output. It does not remove a Model Input binding. The governing
design is Planning DB `GH-2937-SOURCE-OUTPUT-SELECTION-V12`, with rationale and
Fowler matrix in [issue #2937](https://github.com/dunay2/dvt/issues/2937#issuecomment-6419771739).
The existing `ConfigureCanvasDvtNode` and `RenderCanvasContextualGraphSurface`
rails retain command and presentation ownership.

```mermaid
flowchart LR
  Read[Selected Read occurrence] --> Query[Canonical direct output slots]
  Root[Model root emit] --> Query
  Query --> View[Applied Source: included fields only]
  View --> Edit[Existing Edit opens the canonical draft]
  Edit --> Draft[Controlled included and excluded rows with shared inclusion button]
  Draft --> Command[Existing root Output command]
  Command --> Root
  Pending[Detached Read occurrence preference] --> Terminal[Connect terminal Output]
  Terminal --> Command
```

`CanvasSourceOccurrenceOutputs` is passive presentation. The applied selection
adapter reads the current session and delegates changes to
`changeSelectedRelationOutputs` through `useRelationCommand`. Direct forwarding
is resolved by canonical relation/field identity and emit mappings, including
nested JOINs and self-JOINs. Project expressions retain their own definition
identity, including expressions that only select an Input field. Only forwarded
Input slots belong to the Source inclusion control. Dependencies do not establish direct
forwarding; aggregate and SET outputs cannot be attributed independently to one
Source. Unavailable direct contributions remain visible with disabled controls.

Excluding a field changes only root Output selection. The physical Read, JOIN
predicate, calculation definitions, other occurrences and producer publication
remain intact. The applied view shows only included fields without editing
controls. The existing Edit action opens the Model draft; its Source inspector
shows included and excluded fields with the existing add/remove actions.
Apply persists the draft selection; Cancel restores the previously applied
document. The shared header action reads `Edit` in English and `Editar` in
Spanish. Entering edit mode issues no write command and shows all admitted
fields in stable order by default.
The `Selected fields only` filter (`Solo seleccionados` in Spanish) narrows the
list to included fields. Toggling a field preserves the filter, row order, focus,
scroll position and card coordinates. Selecting a connected Source in an active
Model draft leaves that Source in inspection mode until the user chooses Edit.

An explicit plus on a physical Read field still published by its connected
producer but omitted from the incoming Input binding stages additive recovery.
It uses the existing `bindCanvasInputField` command on an unpublished candidate,
derives ordinary graph eligibility from its accepted edges, and includes only
the selected occurrence's direct root Output contribution. No permission
whitelist, automatic producer repair, dependency creation or Input rewiring is
admitted. Ordinary Output toggles continue to leave Input bindings unchanged.
The complete physical Read, predicates, producers and sibling Output selections
remain intact; a producer-to-Model binding does not select other occurrences.

Additive Input repair is available on the canonical connected Read inspection.
Pending and retained staged Source inspectors keep ordinary Output selection;
their presentation mode does not grant this separate binding capability.

The existing Model Apply port carries optional additive Input identities with
the semantic node draft. Its existing serialized workspace command evaluates
both on the latest unpublished candidate and CAS-publishes one aggregate only
after permission, scope, publication and semantic validation accept. Failed or
stale Apply retains the local draft; Cancel discards Input and Output together.
No workspace mutation occurs before accepted Apply, and navigation awaits it.
The protected persistence envelope and public command rails remain unchanged.

```mermaid
flowchart LR
  Plus[Explicit recovery plus] --> Bind[Existing Input bind on unpublished candidate]
  Bind --> Eligibility[Graph eligibility from accepted edges]
  Eligibility --> Output[Existing exact occurrence root Output command]
  Output --> Local[Local Model graph snapshot]
  Local --> Apply[Existing Model Apply and latest validation]
  Apply --> CAS[One node and edge aggregate publication]
  Cancel[Model Cancel] --> Discard[Discard local Input and Output]
```

Existing command authority owns revision, permissions, rejection, rollback and
persistence. Detached Sources store optional `initialOutputFieldIds` on their
own incomplete-authoring occurrence. They never invoke the Model Input mapping
adapter. Absence uses the producer publication; an empty list selects nothing.
Creation and detached restoration normalize that default to local Read identities
before editing. An absent preference in a configured or retained operation stays
absent on restore: its saved canonical Output takes precedence. Absence after
successful consumption delegates to canonical Output ownership and cannot be
overwritten by an obsolete pending-field callback. A disconnected terminal does
not remove ownership from the configured operation's own Output inspector.
The physical Read remains complete, including keys needed by later JOINs.

Initialization waits for terminal Model Output connection, rather than narrowing
the first intermediate operation. The existing canonical Output query/command
materializes direct contributions in the terminal root. One graph-state snapshot
coordinates document replacement and consumption of reachable preferences;
obsolete or cancelled work cannot publish partially. Executable Apply is unavailable
while initialization is pending or rejected. A terminal operation without a semantic
document remains savable through the existing incomplete-authoring Apply; its
preferences persist and confer no executable authority. Shared SET/aggregate contributions reject
explicitly instead of silently losing intent. Unrelated pending Sources retain
their preferences. Once initialized, configured occurrences use the canonical
root adapter, including staged-root analysis and ancestor rebinding.
Both adapters use the same passive rows and Inspector inclusion control; CSS
consumes the existing semantic tokens without adding another style system.

The inline coordinator delegates Source/unary binding to
`CanvasRelationalTreeSelectedOperatorEditor` and the JOIN/CROSS/SET frame to
`CanvasRelationalTreeCompositionEditor`. The latter owns its property/output
pending channels; the coordinator combines them with the selected editor's
pending channel. Selecting another operation does not collapse these distinct
pending obligations into one flag.

### Properties Preserve The Graph Origin

[Issue #3742](https://github.com/dunay2/dvt/issues/3742) corrects the composition
under the existing `RenderCanvasContextualGraphSurface` query and the approved
`GH-3610-CANVAS-LEFT-EXPLORER` / `GH-3610-EXPLORER-VIEWPORT-BOUNDARY` designs.
Opening Properties must preserve the Explorer's width and the graph's screen
origin, node positions and established pan/zoom. Retaining the React Flow DOM
and transform alone is insufficient: a changing parent can move every card.

```mermaid
flowchart LR
  Before[Inspector beside Explorer] --> Shrink[Explorer width shrinks]
  Shrink --> Dock[Percentage source dock shrinks]
  Dock --> Move[Graph origin and cards move]
  After[Stable Explorer width] --> Retained[Existing retained surface]
  Retained --> Graph[Graph retains left origin]
  Retained --> Inspector[Properties occupies space at right]
```

`CanvasShellMainPanel` selects the inspector slot; `CanvasViewport` composes it
beside `CanvasViewportSurfaceView` through the existing Explorer children slot.
Explorer disclosure, resizing and retained-surface markup keep their current
owners. The shared inspector width token remains `min(28rem,45%)`, now bounded
by the retained graph surface so Properties leaves graph space available. Graph
controls and the minimap follow its visible right edge. Alternative center
surfaces retain their existing shell inspector slot; workspace tasks and
contextual workbenches keep their existing exclusion rules.

Closing Properties restores focus to the node's existing focusable `canvas-node-shell`
interaction owner, with the React Flow wrapper as a fallback for plugin nodes
without that shell. The existing user-focus guard and `preventScroll` remain.
Focusing the outer wrapper of a shell-backed node can invoke XYFlow's automatic
keyboard centering against pre-resize dimensions, moving the graph on close.
The fix changes the focus target, not the camera or frame timing.

No camera compensation, implicit fit, geometry store, draft write or data query
is introduced. The browser regression compares actual card rectangles, graph
origin and Explorer width across opening, replacing and closing Properties,
including after explicit zoom. Source-coordinate or JSDOM-only proofs do not
establish this visible invariant.

### Inspector Code Placement And Height

The current Inspector implementation has two ownership boundaries, recorded in
Planning DB rather than source-file metadata headers:

| Component                        | Owned concern                                                                                              | Delegated concerns                                                                 |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `SYS-WEB-CANVAS-NODE-WORKBENCH`  | Compose node sections, contributions, tab requests and the passive property read model                     | Draft edits/persistence, code projection and shared editor implementation          |
| `SYS-WEB-CANVAS-CODE-INSPECTION` | Present canonical output and request input-bound derived SQL through the existing graph projection adapter | Compiler semantics, graph edits, persistence, Run and shared Monaco implementation |

The module entrypoints are `CanvasNodeWorkbenchPanel.tsx` and
`DvtTransformCodeWorkbenchContent.tsx`. Their exact multi-file ownership,
function responsibilities and required-test evidence remain in Planning DB;
the shared Canvas folder is not a separate ownership claim for each module.

Both use `RenderCanvasContextualGraphSurface`. Inspecting code returns a read
model and updates local selection state; it does not write the draft, publish
artifacts or execute SQL. The node context-menu Properties action opens General
in the existing node workbench. Its header owns the existing Open semantic editor
navigation action for eligible semantic nodes, before Help and Close. One Pencil
icon uses the existing localized action name and tooltip; the same callback is
available across sections. General and Code do not repeat the action. The three
header controls reuse the shared 28 px Inspector icon-button token with no
additional gap. Mutations remain on the existing authoring command handlers;
moving the entrypoint introduces no second editor or navigation path.

The authorized SQL continuation is governed by the
[root-cause design](https://github.com/dunay2/dvt/issues/3765#issuecomment-6726292993)
and the [SQL inspection query contract](../../../../contracts/data-access-modes.md#transform-sql-inspection).
`ProjectCanvasTransformSql` supplies SQL for the selected native Model from the
same protected producer preparation used by row Preview. In particular, a
file-owned dbt producer requires its authorized compiled result, rather than its
schema signature alone. The shared PostgreSQL projector's rejection of a missing
external SQL publication must remain intact.

The existing overlay supplies one scoped code-query bundle to the passive Code
section. It carries the current Canvas identity and application query port;
the request identifies the Model and expected semantic digest. The API resolves
the persisted authorized graph, current file authority, native model result and
existing target projection. It returns SQL and exact draft/model provenance;
it neither reads database rows nor publishes a file. A native Model without an
owned workspace path must not display an upstream file as its own code.

```mermaid
flowchart LR
  Overlay[Existing inspector overlay owner] --> Bundle[Current Canvas and SQL query port]
  Bundle --> Selection[Open Model Code or select SQL]
  Selection --> Query[ProjectCanvasTransformSql]
  Query --> API[Shared protected producer preparation]
  API --> View[Read-only Monaco SQL with current provenance]
  Files[File-owned node reference] --> FileQuery[Existing GetWorkspaceFileContent]
  FileQuery --> FileView[Shared read-only file Code surface]
```

Opening Model Code with an authorized query bundle starts with readable SQL.
Substrait remains available in the output selector and is the initial view when
the bundle is absent. Derived SQL belongs to the exact transform, nodes and
edges references supplied to its query. A pending query is reused for repeated
selection of those inputs. Changed references invalidate the visible derived
result and show canonical output until SQL is explicitly requested again.
Failures remain visible and an explicit selection can retry. Older completions
cannot overwrite a newer request.

The ready SQL value is an authorized read snapshot, not a live file watcher.
The bundle carries Canvas/query/scope identity, without a file revision or
permission epoch. Opening project Code retains the Canvas subtree, so a file
update alone does not invalidate that snapshot. Selecting canonical output and
then SQL revalidates current file authority and permissions through the API.
The initial read belongs to the opened Code view. Returning to SQL explicitly
revalidates the protected projection.

Canonical JSON and ready SQL use one shared Monaco rendering path. One compact
row contains the accessible output selector using the shared Inspector form
typography and native-select styles. Document schema and digest prose are not
rendered as node chrome. Canonical document bytes and their internal digest
remain unchanged; a schema or hash inside the selected JSON is still actual
output and is not filtered. The output view owns its flex growth directly.
`DvtTransformCodeWorkbenchContent` returns the output view directly and adds no
DOM frame. The existing section contribution and output view distribute the
available height without another wrapper.

The former navigation row and technical caption competed with the code surface
for height. Keeping navigation in the Inspector header and one control row in
Code gives the editor the remaining space without another style system, fixed
editor height or resize state. The General-only action and its unused button
token are removed together; the header owns action placement while Sections
continues to compose section content.

```mermaid
flowchart LR
  Properties[Node Properties] --> General[Existing General section]
  Properties --> Header[Compact inspector header]
  Header --> Open[Existing semantic editor callback before Help and Close]
  Tokens[Shared 28 px icon controls] --> Header
  Code[Code inspection] --> Selector[Compact output selector]
  Code --> Editor[Shared read-only editor fills remaining height]
  Truth[Canonical document and digest] --> Projection[Existing input-bound projection]
  Projection --> Editor
```

The existing node-workbench section policy places General first and Code after
the other supported primary sections. Explicit tab requests remain authoritative;
the More action retains overflow sections. Source keeps its bounded Overview,
Columns and Inputs / Outputs order.

Canonical Transform output uses the available Inspector height through the
existing section, contribution and output flex columns. The output container
must allocate remaining height to the shared read-only Monaco surface. Editor
height is not a fixed pixel value and no JavaScript resize state is introduced.
Rendered acceptance checks actual code lines, remaining-height allocation,
containment and resizing. It reaches the semantic-editor action in the Inspector
header, verifies no duplicate in General or Code, accessible keyboard activation,
localized names and compact controls without overlap, and preserves the canonical
document, query lifecycle and non-mutating navigation. Source, dbt and a missing
callback retain the existing absence of this semantic action.

### Shared Inspector Form Typography

The node authoring section applies the compact Inspector form typography from
`inspectorVisualTokens`. Existing Input, Label, Textarea, native select and select
trigger slots share the same `text-xs` scale as the Inspector tabs. Plugin fields
and general name/tags/description fields inherit this one presentation boundary;
individual fields do not duplicate font-size overrides. Read-only property facts
use the same body scale in the Inspector and workbench variants. Global UI primitives,
title hierarchy, control heights, code-editor typography and mutation handlers
retain their existing owners.

General metadata and DVT authoring reuse the Inspector's shared field and group
spacing. The Inspector visual owner also defines the draft-action row layout;
the authoring composition controls its visibility and connects the shared Buttons
to the draft controller. Native selects inherit the form text color, matching Input rather than
forcing a separate palette. Destination-specific CSS owns only the schema/relation
layout and the technical target value. The Model destination connection selector
keeps its accessible name without repeating a visible Connection label under the
destination heading; explicit Sink fields retain their visible label.

The rendered acceptance compares computed label/control font sizes with the
General tab at two desktop widths, checks focus and form overflow, and retains
the protected Model save flow. A matching class string is not visual evidence.

### Native Source Overview And Provider Comments

Model cards and the Overview inspector share the compatible identity projection
`canvasModelIdentity`. The optional `metadata.modelIcon` preference belongs to the
model definition; instances inherit it through `definitionId`. Automatic stores
no override. A validated dbt file reference or the existing dbt compatibility
metadata admits dbt/SQL; native DVT Transform authoring admits Substrait; a validated
PostgreSQL source reference admits PostgreSQL/SQL; HTTP JSON acquisition admits API.
Unknown or incompatible saved preferences render the automatic identity. The
Inspector command rejects incompatible choices. No icon selection changes a
provider, grants a capability or rewrites SQL/Substrait authority.

Overview submits through `ConfigureCanvasDvtNode` and the existing Inspector draft
port. Common metadata-only edits preserve unchanged semantic drafts, so an icon
change cannot normalize or reconstruct a plan. The existing scoped
`SaveWorkspaceGraphDraft` rail persists definition metadata in
`workspace_graph_drafts.draft_json`; no new store, endpoint or migration is involved.
`ModelIdentityIcon` and its CSS module own the shared vector presentation using
application typography, spacing, surface and focus tokens. Provider/connection
facts and Source badges remain independent of the selected icon.

`ModelIdentitySelect` is the shared controlled selector for Overview and direct
card/header icon activation. The Inspector header uses its existing draft
controller; card actions resolve the current model inside the existing Inspector
command owner before applying a preference. Read-only icons remain passive.
The selector isolates pointer, click, double-click, keyboard and context-menu
events from Canvas gestures; keyboard dismissal restores focus to its trigger.

The overlapping-sets Join mark is admitted only when the canonical Substrait
relation index contains a join or cross relation. Names, tags, SQL text and input
counts cannot admit it. Invalid/missing semantics omit the choice; removing the
operation makes a saved Join preference render Automatic. The choice does not
change the semantic document or manufacture an analysis for a dbt file reference.

The narrow Source Overview uses full-width stacked source and DVT sections,
compact label/value facts, and activated inline editing. It retains readable
font sizes rather than splitting the panel into two narrow columns. Table
comments come only from the canonical imported `metadata.sourceComment` snapshot;
column comments come from validated `SourceObjectColumn.comment` facts. A compact
column-row indicator opens the existing detail containing the complete plain
text comment. Missing comments render as an em dash in detail. Long text wraps
without horizontal overflow. DVT descriptions remain independently authored.

Metadata presentation uses shared objects rather than CSS utility strings in the
Source Overview composition. `NodePropertyFacts` owns passive label/value markup;
`InspectorPropertyField` owns the label, content and optional edit action in an
inline or stacked field. Neither component reads a store or authorizes a change.
`InspectorMetadata.module.css` owns their layout and consumes the application's
spacing, radius, surface and typography tokens. Property tables reuse its fact
and value styles. The existing Inspector label/form typography remains shared.

```mermaid
flowchart LR
  Before[Overview owns repeated CSS and field markup] --> Drift[Inconsistent metadata presentation]
  Overview[Source Overview composition] --> Facts[Shared NodePropertyFacts]
  Overview --> Field[Passive InspectorPropertyField]
  Facts --> Styles[Inspector metadata CSS module]
  Field --> Styles
  Styles --> Tokens[Existing application tokens]
  Overview --> Draft[Existing draft controller and authoring command]
```

The extraction preserves read-only admission, accessible names, plain-text
comments, focus, Enter/blur commits and Escape cancellation. The field receives
an explicit edit action from its caller and never creates an editing state or
save command. Existing interaction tests exercise the real draft controller;
they do not duplicate its state machine or assert CSS source strings. Shared
property rendering and table regressions remain required. Rendered inspection
at narrow and normal panel widths is separate evidence, not implied by these
structural tests.

```mermaid
flowchart LR
    Provider[Authorized provider catalog] --> Snapshot[Import or rebind snapshot]
    Snapshot --> Overview[Compact Source facts and read-only table comment]
    Snapshot --> Detail[Column indicator and full detail comment]
    Authoring[Existing DVT authoring rail] --> Description[DVT description]
```

### Compact Header Reflow

The real workbench viewport proof exposed a regression at 640 x 450 CSS pixels:
the added File trigger reserved command width while the single-row header
compressed the Canvas/model identity below its tab and close-control widths.
The existing geometry assertion must remain intact; hiding labels, clipping
controls or forcing clicks would not correct the layout.

```mermaid
flowchart TD
  Current[Single row from 640px] --> Commands[Commands reserve their width]
  Commands --> Clipped[Context shrinks below tab and close-control widths]
  Coordinated[One shared 768px reflow boundary] --> Compact[Full-width context row and wrapping commands]
  Coordinated --> Wide[Retain the existing wide single-row layout]
```

The shell bar and its two cluster styles belong together in
`shell/ShellChrome.module.css`, exposed by the named `shell/chrome.ts` contract.
All three switch to the wide layout at the same 48rem breakpoint. Below it, the existing full-width groups wrap and the header takes
its natural height; the workbench's existing flex allocation retains the footer
and inspector inside the viewport. No new layout store, JavaScript resize
handler, command/query rail or permanent shell-height assumption is introduced.

The existing About view consumes `shell/ShellAbout.module.css`; workspace identity
and Project context consume `shell/ShellWorkspaceContext.module.css`. These focused
AppShell presentation modules preserve the existing declarations and their relative
rule order, while the named class contract delegates to the actual stylesheet owner.

| CSS viewport width | Header posture                                   | Required evidence                                      |
| ------------------ | ------------------------------------------------ | ------------------------------------------------------ |
| 390, 640, 767 px   | Full-width context and wrapping command rows     | Visible tabs/close controls; no command overflow       |
| 768, 960, 1366 px  | Existing single-row context and command clusters | Unchanged menu ownership, execution and focus behavior |

Unit evidence checks the shared class boundary, not simulated geometry. The
existing native browser viewport proof checks actual tab/close containment at
640 x 450, inspector/footer containment and absence of graph writes. Provider
menu evidence must wait for the existing startup overlay to disappear before
interacting with the shell or inspecting the route after a visit or reload;
a mounted trigger alone does not prove route
readiness. This is an observable precondition, not an arbitrary delay or a
forced-click workaround.

### Public API

| API                           | Kind                   | Responsibility                                                                                                  |
| ----------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| `ShellTopBar`                 | shell renderer         | Composes concern-owned menus and unchanged execution/connection controls.                                       |
| `LeftNavigationRail`          | shell presentation     | Presents direct links from the existing navigation model and the active route host.                             |
| `ShellAbout`                  | shell presentation     | Opens the existing compiled-metadata dialog and restores focus to its direct button.                            |
| `ShellWorkspaceScopeSelector` | shell presentation     | Confirms complete server-granted destinations through the existing selection port.                              |
| `ShellMenu`                   | shell controller       | Coordinates View preferences and hosts Canvas snapshot commands.                                                |
| `ShellViewMenuTemplate`       | passive presentation   | Presents existing View preference callbacks through Radix primitives.                                           |
| `CanvasShellMainPanel`        | Canvas route renderer  | Places Canvas tabs, route-local toolbar, banners, viewport, and center-surface states.                          |
| `CanvasToolbar`               | Canvas route renderer  | Renders graph/document commands only inside the Canvas workbench.                                               |
| `CanvasTemplatePresentation`  | presentation model     | Resolves route-visible first-canvas template title and description from a `CanvasKindRegistration` plus locale. |
| `CanvasPlaygroundHost`        | Canvas host controller | Builds `CreateCanvasDocumentCommand` from the selected template presentation.                                   |

### Invariants

- Canvas shares the narrow shell rail with other routes. One Canvas entry opens
  Elements idempotently when already on that route; Git follows separately,
  remaining global links below, and About at the bottom. No second Elements icon.
- Canvas graph/document editing commands remain route-local. The existing
  snapshot contribution is rendered in Project. Code owns file import.
  Neither is duplicated in the top bar.
- `ShellTopBar` shows concern-owned menu triggers, health and the unchanged
  execution controls; it does not import Canvas controller hooks.
- `Admin` and `Plugins` remain direct links from the existing navigation model.
  Explicit Focus mode retains its View recovery; there is no hidden logo menu.
- Canvas and Git are shell-owned entries across routes and retained surfaces.
  Shell presence suppresses standalone Explorer controls; no route activity
  portal or active-surface scope remains.
- The first-canvas state must not show disabled Plan, Run, Export, or Import
  controls before a canvas document exists.
- Identity details remain read-only. Granted scope selection reuses
  `SelectWorkspaceScope` in Project; menu presentation does not grant access.
- Visible first-canvas template title and description are resolved by a
  presentation model, not by leaking raw plugin registry strings directly into
  the route.
- The selected first-canvas command continues through `CreateCanvasDocumentCommand`;
  no parallel first-canvas rail is introduced.
- Shell copy and Canvas entry copy must not mix locale families on the same
  first viewport.

### Transitions

```mermaid
stateDiagram-v2
  [*] --> GlobalRoute
  GlobalRoute --> CanvasWorkbench: pathname starts /canvas
  CanvasWorkbench --> NeedsCanvas: no persisted canvas document
  NeedsCanvas --> CreatingCanvas: template selected
  CreatingCanvas --> EmptyCanvas: command persisted
  EmptyCanvas --> GraphReady: first node added
  GraphReady --> GlobalRoute: navigate to non-Canvas route

  CanvasWorkbench: top bar low-noise
  NeedsCanvas: no route command toolbar
  EmptyCanvas: route-local toolbar allowed
  GraphReady: route-local plan/run allowed
```

### Placing a card in an open Flow

Opening a document and placing a card are different camera intents. A saved Flow
restores its viewport or frames its contents once. On a local drop or creation,
the admission handler notifies the mounted viewport by card ID. The renderer
waits for that card's measured bounds, including the ports, and retains the
current camera whenever the card fits. This keeps the pointer positions for two
successive drops in the same coordinate system. When revealing a clipped card
would hide a neighbour that was fully visible, an automatic camera keeps those
cards together using the measured group and port margins. Keep the highest
scale that fits up to the current zoom. The larger padding on initial open
would collapse sources during wiring. A saved or user-controlled camera keeps its zoom where the
new card fits. The operation never brings distant, hidden branches into view.

```mermaid
flowchart LR
  Open[Open document] --> Restore[Restore or fit once]
  Place[Admitted placement] --> Measure[Measure this card]
  Measure --> Visible[Keep viewport if fully visible]
  Measure --> Clipped[Reveal clipped card]
  Gesture[Pan, zoom or switch document] --> Cancel[Discard pending reveal]
```

The document controller owns the only initial fit for Flow, its revision
preview and the dbt dependency graph. A second fit queued by the renderer on
an empty document would recenter the first drop. The explicit Fit control
remains available in all three surfaces.

This one-shot intent belongs to the mounted editor. A refused command, catalogue
refresh or filter cannot create it. The renderer does not write the draft,
replace saved positions or select a Run target.

### Shell And Route Flow

```mermaid
flowchart LR
  Router["React Router pathname"]
  Disposition["ResolveShellNavigationDisposition"]
  TopBar["ShellTopBar"]
  Rail["LeftNavigationRail and active contextual host"]
  About["ShellAbout"]
  Context["ShellWorkspaceScopeSelector"]
  ViewMenu["ShellMenu: View"]
  CanvasPanel["CanvasShellMainPanel"]
  Toolbar["CanvasToolbar"]
  Host["CanvasPlaygroundHost"]
  Template["CanvasTemplatePresentation"]

  Router --> Disposition
  Disposition --> TopBar
  Navigation["Existing runtime navigation model"] --> Rail
  Rail --> About
  TopBar --> Context
  TopBar --> ViewMenu
  Router --> CanvasPanel
  CanvasPanel --> Toolbar
  CanvasPanel --> Host
  Template --> Host
```

### Sequence

```mermaid
sequenceDiagram
  participant Operator
  participant Shell as ShellTopBar
  participant Menus as Concern-owned shell menus
  participant Canvas as CanvasShellMainPanel
  participant Host as CanvasPlaygroundHost
  participant Draft as Workspace graph draft

  Operator->>Shell: Open /canvas
  Shell->>Menus: Publish workspace tabs, View, execution and health
  Operator->>Operator: Global destinations remain directly visible in the left rail
  Shell-->>Operator: Show concern-owned triggers and unchanged execution/health controls
  Canvas->>Host: Render first-canvas state
  Host-->>Operator: Show localized template choices
  Operator->>Host: Select a template
  Host->>Draft: CreateCanvasDocumentCommand
  Draft-->>Canvas: Persisted canvas document
  Canvas-->>Operator: Render route-local toolbar and graph surface
```

### Consumers

| Consumer                              | Use                                                                 |
| ------------------------------------- | ------------------------------------------------------------------- |
| `RootShell`                           | Passes the existing navigation model to the direct left rail.       |
| `ShellTopBar`                         | Applies route-family context and command posture; logo is identity. |
| `LeftNavigationRail`                  | Presents direct links without bypassing pending-edit guards.        |
| `ShellAbout`                          | Presents compiled metadata and restores focus to its own trigger.   |
| `ShellWorkspaceScopeSelector`         | Presents the granted workspace choices in the header.               |
| `ShellMenu`                           | Coordinates View preferences and hosts Canvas snapshot commands.    |
| `CanvasShellMainPanel`                | Applies Canvas route-local command placement.                       |
| `CanvasPlaygroundHost`                | Resolves first-canvas template presentation and command title.      |
| `CanvasToolbar.architecture.test.tsx` | Guards route-local toolbar ownership.                               |
| `Root.shellChrome.test.tsx`           | Guards direct navigation, active state and retained shell context.  |

### Command And Query Rails

| Rail                                 | Type    | Owner                     | Use                                                                  |
| ------------------------------------ | ------- | ------------------------- | -------------------------------------------------------------------- |
| `ResolveShellNavigationDisposition`  | query   | Frontend shell            | Classifies the route family for shell context and command posture.   |
| `ListShellNavigationItems`           | query   | Frontend shell            | Supplies direct global route destinations without another catalogue. |
| `GetEffectiveWorkspaceContext`       | query   | Frontend shell            | Supplies read-only workspace and draft posture labels.               |
| `CreateCanvasDocumentCommand`        | command | Canvas document           | Persists the first canvas document after template selection.         |
| `RenderCanvasContextualGraphSurface` | query   | Canvas graph presentation | Proves screen composition without creating product behavior.         |

No backend command/query rail changes are introduced by this component.

### Shared Relationship Summaries

Generic Inputs/Outputs use the shared `NodePropertyTable` business summary rather
than stacked raw key/value fields: direction, related node name and relation on
one line, with optional connection context below. The `nodeId` cell and an
identity-only fallback name are not presented. Canonical IDs, row keys and custom
cell context remain available to their existing owners. No navigation or mutation
is invented. Planning DB `GH-3035-RELATIONSHIP-SUMMARY-V3` records the admitted
[rationale and tests](https://github.com/dunay2/dvt/issues/3035#issuecomment-6419090098).

### Logical Column Inspection Density

Generic Model/logical Columns use `NodePropertyTable` native disclosures and the
existing `inspectorPropertyClasses.records` tokens. The compact shared summary is
12px/16px with a minimum 28px row and a centred 12px chevron. Long values wrap,
business details remain complete and keyboard/focus behavior stays native. The
shared visibility policy keeps technical column references internal on both
Inspector surfaces; `GH-3035-HIDE-COLUMN-REFERENCE` records the
[admitted policy and tests](https://github.com/dunay2/dvt/issues/3035#issuecomment-6423409499).
Planning DB
design `GH-3035-LOGICAL-COLUMN-DENSITY` records the rationale in
[issue #3035](https://github.com/dunay2/dvt/issues/3035#issuecomment-6417091017).
This presentation change reuses `RenderCanvasContextualGraphSurface`; it does not
dispatch a graph command or change the separate physical Source scanner below.

### Native Model View Continuity

Changing a configured native Model's materialization updates storage disposition
and readiness without discarding unchanged field/code projections or sampled
rows. `ProjectGraphNodeCardReadModel` and `PreviewCanvasTransformRows` share the
current query-metadata projection: validated canonical authority, including its
sidecar, and declared column facts. Missing or invalid native authority and
non-native nodes retain their current metadata as invalidation inputs. Existing
source-publication, edge/binding, scope and request-currentness guards remain.

For [#3207](https://github.com/dunay2/dvt/issues/3207), compare effective
destinations in the current Flow with the acknowledged revision of that same
Flow. Resolve instance references with the shared PostgreSQL projection once
per saved node set. An instance can inherit a table or declare its own target
without copying the definition's metadata. A different unacknowledged target
keeps preview and start blocked until its own confirmation or explicit discard.

When an input changes on a Model that displayed a reconnect notice, the card
keeps that row in place and displays “Checking inputs” until the current
projection settles. Healthy cards keep their existing dimensions during this
check. Only the completed projection determines whether the Model needs input
repair and which outputs or SQL are available. [Issue #3759](https://github.com/dunay2/dvt/issues/3759)

The Readiness registrar replaces its drawer contribution while retaining the
active view's lifetime. It clears only its latest committed contribution on
actual unmount; the existing store identity guard protects a newer owner.
Selected tabs, table state and layout persist across storage-only changes.
Canonical/schema/binding changes still invalidate stale results. Planning DB
`GH-3035-MATERIALIZATION-VIEW-CONTINUITY` records the
[rationale, ownership and validation](https://github.com/dunay2/dvt/issues/3035#issuecomment-6424129479).

### Source Column Inspection Density

The existing contextual surface also presents `SourceColumnFacts` through passive
column rows and a drill-in detail. Rows retain a minimum 44 px target and two
readable lines, with reduced padding and a compact type cue. Detail height follows
its content: navigation appears directly after the facts rather than below an
artificial minimum-height area.

The detail names the column once and renders physical type, nullability and
constraint in one labelled definition list. A second summary does not repeat type
or nullability. Unknown nullability remains unknown, and long physical types and
column names remain fully readable in detail. The existing facts projection,
filtered navigation, focus restoration, transfer and local ordering own their
semantics; density changes do not issue provider requests or persist a draft.

### Model Authoring Target Admission

Properties and the relational Model editor consume independent admission
projections. The Inspector contract remains scoped to the inspected resource,
including read-only unplaced definitions. The relational authoring contract uses
the existing runtime graph permission; the shell intersects it with the selected
Model's actual flow placement, resolved through its existing `modelData` lookup.
Changing or closing the Inspector cannot disable an unrelated placed Model.
An unplaced Model opened through the existing pencil remains read-only.

```mermaid
flowchart LR
  InspectorTarget[Current Inspector target] --> InspectorAdmission[Inspector admission]
  InspectorAdmission --> Properties[Properties]
  Runtime[Existing graph command permission] --> Placement[Selected Model has a flow placement]
  Placement --> Editor[Existing Model authoring session]
  Editor --> Apply[Existing applyNodeDraft target guard]
```

A placed Model with a valid restored pending draft can remain editable before a
published canonical tree exists. Its saved sources, staged operations and output
identity remain authoritative. This correction does not manufacture a semantic
tree, repair data, relax mutation membership or add a second permission store.
[Target-independence rationale](https://github.com/dunay2/dvt/issues/3765#issuecomment-6730107356).

### Explicit Connection Management Entry

The project Connections action opens the existing Source Import Wizard through
an explicit `manage-connections` entry request. The same dialog/session owner
stores one current request. Management starts at Connections and exposes the
existing New connection form; selecting or creating a connection stays there.
Retained source-object selection, dbt binding prefill and canvas placement belong
only to the separate `import-sources` entry of that same Wizard.

```mermaid
flowchart LR
  Manage[Connections action] --> Request[Current typed entry request]
  Import[Import action with optional selection and placement] --> Request
  Request --> Intent{Existing Wizard entry intent}
  Intent -->|manage-connections| Connections[Connections and existing creation form]
  Intent -->|import-sources| ImportFlow[Existing source import workflow]
  Connections --> Port[Existing CreateWarehouseConnection port]
```

Current request identity and granted workspace scope govern asynchronous UI
completion. An older request cannot advance, notify or consume a dbt continuation
in a newer entry. Existing scoped cache receipt invalidation remains authoritative.
No new modal, permission flag, backend endpoint or query is introduced.
[Entry design](https://github.com/dunay2/dvt/issues/3765#issuecomment-6729712973).

### Source Catalogue Presentation

The existing `RenderCanvasContextualGraphSurface` query presents registered
model definitions through `CanvasGraphExplorer` and the shared
`CanvasExplorerList`. Models use a common icon and an independent Source badge, a minimum
44 px hit target, 4 px separation and the available schema/connection as display
context. Other explorer lists retain their existing presentation.

The catalogue projection excludes reference instances and preserves definition
identity and catalogue order. Its derived rows change with the catalogue,
independently from graph coordinates. The shared list prepares searchable text
when its items change; an empty search returns those items directly. These are
render-local projections, never a second source authority or a global cache.

Click and keyboard activation inspect the definition through `InspectCanvasNode`;
they never call instance admission or move the camera. Drag transfers only its
identity to the existing guarded drop command. A double click cancels the pending
single-click inspection through the shared gesture owner. Filtering, card styling and keyboard focus
must not place a node or write a draft. Missing display
metadata is omitted without inventing a connection or schema.

Inspection and placement admission are independent: current unplaced definitions
can open Properties, including read-only/unbound logical models, while unsupported
mutation remains read-only. The one scoped interaction target distinguishes an
actual canonical node ID from an actual dbt file binding/unique ID. File metadata
is resolved only in the existing right workbench boundary against the current
catalogue/Code root, not a target-selected root. Its graph context and file Code
contributions stay local to that panel; the main catalogue, semantic graph and
execution membership remain unchanged. Closing restores catalogue focus when
there is no placed card. No executable definition is constructed for inspection.
[Inspection boundary decision](https://github.com/dunay2/dvt/issues/3765#issuecomment-6729355692).

```mermaid
flowchart LR
  Catalogue[Authorized model catalogue] --> Projection[Definition rows]
  Projection --> Search[Shared local search]
  Search --> Card[Accessible compact card]
  Card --> Inspect[Existing inspect action]
  Card --> Drag[Existing identity drag]
  Graph[Graph geometry] --> Elements[Existing placed cards]
```

### Project Files In The Main Canvas Explorer

[Issue #3743](https://github.com/dunay2/dvt/issues/3743#issuecomment-6459144110)
extends the main Canvas activity rail with an optional `Git` file/folder slot.
The Model editor keeps its separate pending-draft navigation lifecycle.
`CanvasExplorer` retains rail, disclosure, keyboard, ES/EN copy and shared-style
ownership. Its Git action requests the existing project-Code opener. The file
tree belongs to the retained Code workspace, rather than the graph Explorer.
Sources and Elements preserve the graph, camera, disclosure and Properties'
stable origin; no second activity rail is introduced.

[Issue #3747](https://github.com/dunay2/dvt/issues/3747#issuecomment-6473478671)
places Code in the existing top workspace tab strip beside Canvas and any open
Model tab. Canvas, Code and Model are retained sibling surfaces on `/canvas`;
this does not add a `/code` route or another navigation framework. Git, the Code
tab request the same existing opener. File and the duplicate Explore Project entry
are retired; multiple canvases can be selected in Project using the existing callback. Code becomes active
only after admission succeeds. The existing DBT node-editor flush may reject
entry, preserving the prior tab. A later Canvas or Model selection wins over an
earlier pending Code activation.

The application work area has one file tree on the left, Code in the center and
the open file's metadata on the right. The graph and its node inspector remain
mounted, hidden and inert while Code is visible. Selecting the Canvas tab restores
the same graph rather than fitting or recreating it. Returning to Code restores
the same file tree, editor and buffer at their existing React parent. Import
remains the priority task layer without replacing the retained Code host. Model
authoring and file synchronization keep their existing owners.

Code capability and an open Code session are distinct. Git remains
available when Code is closed. The shell projects the Code tab and surface only
while the existing project-code owner supplies its panel; an unopened or closed
session has neither a tab nor an empty placeholder panel. Selecting Canvas or
Model retains an open Code session. The existing guarded close removes both tab
and panel only after its owner accepts the current close intent. Failed, pending
or superseded closes preserve the session. The explicit Git entry reopens it.

`CanvasShellMainSurface` resolves contextual-workbench placement once and uses
that result for both the contextual frame and the viewport gate for transient
node surfaces and global Delete. The gate also reflects the existing Code,
Model, import-task and inspector visibility. `CanvasShellViewport` forwards
this derived value; it does not reclassify workbench identities or own navigation
state.

The shell owns stable Canvas and Git entries outside retained panels. Git is
present whenever the existing navigation model includes Canvas, including other
routes and Model. `CanvasExplorer` does not portal controls; the single Canvas link opens Elements
using the existing layout `expand` event. If Code is selected it first invokes the
existing `codeTab.onCanvas` contribution, without closing its session. Model stays
selected and its Elements panel opens through the same shared preference. No
command registry or controller import is added. Standalone explorers retain
their local Elements control. Collapse remains in the panel header and returns
focus to Canvas; repeated Canvas activation never collapses or resets width.

`CanvasCodeRouteEntry` translates the finite cross-route history-state request
into the same `CanvasShell.openProjectCode` command. It waits for a real owner,
defers work across StrictMode replay, consumes the request at the identical URL
and dispatches only after observing its own Router replacement. Other history
state is preserved; blocked or stale consumption does not dispatch. On Canvas,
the shell invokes the published opener directly, preserving pending Model route
guards. Code authority, flush, current-intent and activation remain in their
existing owner. This transport is not a tab store, new command or file operation.

```mermaid
flowchart LR
  Shell[Stable shell rail] --> Git[Git action]
  Git -->|outside Canvas| Router[Finite Router state request]
  Router --> Entry[Canvas-owned consumption adapter]
  Entry --> Opener
  Git --> Opener[Existing project Code opener with optional path]
  CodeTab[Top Code tab] --> Opener
  Opener --> Admission{Existing opener admits entry?}
  Admission -->|yes| Code[Retained Code workspace tab]
  Admission -->|no| Prior[Current surface remains]
  Code --> Tree[One existing project file tree]
  Code --> Editor[Same retained CodeView]
  Code --> Metadata[Accepted open-file metadata]
  Return[Top Canvas tab] --> Graph[Same retained graph and camera]
```

Project files are available before the first Canvas. The existing Code owner uses
an admitted workspace-scope key for that empty-project case; existing Canvas and
authority ownership remains unchanged. Opening Code or import never creates a
Canvas implicitly. Missing workspace scope cannot open this empty-project session.
Code displays its dbt import action outside the file-tree loading/error/empty branches.
The server import receipt still determines the resulting authority and navigation.

`CanvasProjectFilesExplorer` is a narrow adapter over the existing file-tree
query. The rail requests a path and keeps no premature selected-file highlight;
CodeView owns flush, revision and accepted selection. The
[workspace-files contract](../code-workbench-workspace-files-component.md#canvas-project-files-entry--issue-3743)
owns tree scope, file authority and proof requirements. Git adds no VCS status,
stage, commit, push or branch command. Real project Git and native-model
publication remain separate pending work; filesystem browsing is not Git proof.
Placement reuses `SelectCanvasWorkbenchTab`, `ListCanvasWorkbenchTabs` and
`RenderCanvasContextualGraphSurface`; native ownership is not inferred from
ROOT fallback coverage or the output-code component's name.

### Drift To Prevent

- Reintroducing `shell-top-bar-canvas-controls`.
- Rendering `CanvasToolbar` through a global top-bar portal.
- Showing disabled Canvas route commands in the first-canvas state.
- Hiding Admin or Plugins when the Canvas rail is hidden.
- Rendering raw English plugin template copy inside a Spanish Canvas route.
- Replacing command/query rails with component-local ad hoc actions.

<a id="section-canvas-workbench-screen-composition-user-stories"></a>

### Canvas Workbench Screen Composition User Stories

#### Story Map

##### US-CANVAS-SCREEN-001: First Canvas Screen Uses A Low-Noise Shell

As an operator opening `/canvas` in an active workspace, I want the persistent
top bar to stay low-noise so that the first meaningful action is choosing or
working with a canvas, not reading disabled route commands.

Acceptance:

- Given `/canvas` has no persisted canvas document, then the global top bar does
  not show direct Plan, Run, Export or Import buttons, read-only workflow badges,
  or a Canvas toolbar portal.
- The first viewport shows the first-canvas decision inside the Canvas
  workbench body.
- Workspace context remains visible in the Canvas body or shell menu as
  read-only information.

##### US-CANVAS-SCREEN-002: Global Navigation Survives Hidden Rail Mode

As an operator on a Canvas workbench route, I want to reach `Admin` and
`Plugins` after the left rail is hidden so that no global destination is lost.

Acceptance:

- Given the Canvas rail is hidden, when I open the shell menu, then Canvas,
  Runs, Plugins, and Admin are visible in the first navigation group.
- Plugins and Admin links navigate to `/plugins` and `/admin`.
- No Canvas workbench tab replaces those global destinations.

##### US-CANVAS-SCREEN-003: Canvas Commands Keep Their Owning Surfaces

As an operator editing a canvas document, I want graph and execution commands in
the Canvas workbench so that global shell chrome remains stable.

Acceptance:

- Plan, Run, draft status and reload actions render in the Canvas route-local
  toolbar after a canvas document or graph-operable state exists.
- Snapshot Export and Import render in View through `CanvasWorkspaceMenuControls`.
  Canvas owns their commands and availability.
- `ShellTopBar` does not own Canvas command semantics.
- Canvas visual preferences remain in the shell `View` menu contribution.

##### US-CANVAS-SCREEN-004: First Canvas Template Copy Is Locale-Coherent

As an operator using a Spanish browser locale, I want first-canvas choices to
use Spanish visible copy so that the screen does not mix route Spanish with
English plugin labels.

Acceptance:

- With locale `es-*`, first-canvas template titles and descriptions render in
  Spanish for built-in `dbt` and `transformation` templates.
- The adapter label is localized.
- The command still goes through `CreateCanvasDocumentCommand`; no new create
  rail is added.

##### US-CANVAS-SCREEN-005: Workspace Context Is Read Only On The Entry Screen

As an operator, I want the current tenant, project, environment, and adapter to
be clear without turning the first Canvas screen into a project selector.

Acceptance:

- The first-canvas card shows tenant, project, environment, and adapter as
  text.
- The shell menu exposes the same context as read-only details.
- No combobox or selector appears in the Canvas top bar or first-canvas card.

#### Scenario Matrix

| Scenario                     | Expected Shell      | Expected Canvas Body                          | Expected Menu                     |
| ---------------------------- | ------------------- | --------------------------------------------- | --------------------------------- |
| `/canvas` needs first canvas | Brand, health, menu | First-canvas template card, no route toolbar  | Navigation plus workspace context |
| `/canvas` empty typed canvas | Brand, health, menu | Route-local toolbar plus empty graph action   | Navigation plus view controls     |
| `/canvas` ready graph        | Brand, health, menu | Route-local toolbar plus graph viewport       | Navigation plus view controls     |
| `/canvas` read-only          | Brand, health, menu | Read-only banner and local inspection surface | Navigation plus view controls     |
| `/plugins`                   | Global rail allowed | Plugins route                                 | Menu remains supplemental         |
| `/admin`                     | Global rail allowed | Admin route                                   | Menu remains supplemental         |

#### Negative Stories

- The first-canvas screen must not show a disabled Run button in the global top
  bar.
- The shell menu must not hide Admin and Plugins below route-local controls.
- The first-canvas card must not call `dbt` or `Transformation` project types.
- The template component must not construct `CreateCanvasDocumentCommand`
  directly.
- The top bar must not own Canvas route command semantics.

> Acceptance scope status: Active. Owner: Frontend / Shell / Canvas.
>
> Section status: Active. Owner: Frontend / Shell / Canvas. Colocation does not merge component responsibilities.

### Shared Explorer panels

[GH-3763-SOURCES-BELOW-CONNECTIONS](https://github.com/dunay2/dvt/issues/3763#issuecomment-7996295834)
assigns each section to one panel. Previously the project panel also listed
imported sources and, in a worksheet, database objects. The connections panel
could only reveal a connection. With the new ownership, the same source
definition is discoverable in one place across Flow, Model and SQL.

```mermaid
flowchart TD
  Select[SelectWorkbenchExplorer] --> Project[Project]
  Select --> Data[Connections and sources]
  Project --> Flows
  Project --> Models
  Data --> Connections[ListWarehouseConnections]
  Data --> Sources[Imported project sources]
  Data --> Objects[Worksheet database objects]
  Catalogue[ListProjectWorkspaceResources] --> Sources
  Catalogue --> Models
  Sources --> Inspect[Inspect, drag or insert a SQL reference]
```

Connections, imported sources and database objects are siblings. Closing one
section, losing connection access or opening another connection cannot hide an
authorized project definition. The source and project filters retain distinct
values within the same catalogue scope. A newly registered source reveals its
own section and leaves the project query intact. Only the active surface may
consume that request. A manual panel change never selects a card, changes a
run target, or replaces an editor. The model inspector owns input occurrences.
An embedded catalogue without a panel chooser shows its sections inline with
one search.

## Audited Explorer Presentation Ownership

Planning DB design `GH-3765-AUDITED-EXPLORER-OWNER-SEPARATION` records the
[bounded audit decision](https://github.com/dunay2/dvt/issues/3765#issuecomment-6753033944).
The retained dock, reusable catalogue sections and model rows previously shared
one template file, and public contracts depended on its JSX navigation metadata.
The dock also mapped two navigation actions to render its one Elements body.
Separate these existing responsibilities without creating another registry,
context, factory, compatibility barrel or command/query rail.

```mermaid
flowchart LR
  Before[Combined dock and catalogue template] --> Dock[Retained dock and navigation]
  Before --> Catalog[Section and model catalogue templates]
  Types[Pure explorer contracts] --> Dock
  Types --> Catalog
  Layout[Existing CanvasExplorerState] --> Dock
  Dock --> Stable[Stable graph and Elements DOM slots]
  Catalog --> Inspect[Existing InspectCanvasNode]
  Catalog --> Place[Existing drag placement]
```

`SYS-WEB-CANVAS-VIEWPORT` retains
`RESP-WEB-VIEWPORT-EXPLORER-DISCLOSURE` and
`RESP-WEB-VIEWPORT-LOCAL-LAYOUT`; `SYS-WEB-PROJECT-ELEMENTS-EXPLORER`
retains `RESP-WEB-PROJECT-ELEMENTS-NAVIGATION`. Layout preferences reuse
`ConfigureCanvasViewportPreferences` and its `CanvasViewportPreferences`
object; graph-position persistence remains the separate `CanvasLayoutProjection`
concern. The [rail clarification](https://github.com/dunay2/dvt/issues/3765#issuecomment-6753231602)
records that existing authority without adding another command.
`CanvasExplorer.types.ts`
owns type-only explorer contracts; `CanvasExplorer.templates.tsx` owns retained
docking and the two meaningful standalone Elements/Git actions;
`CanvasExplorerCatalog.templates.tsx` owns section and model-list presentation.
All consume the existing CSS module and semantic tokens. The one Elements body
is explicit; Connections and Models remain meaningful business sections even
when their current collection has one item.

The graph and catalogue retain their DOM identity when the panel changes.
Search and disclosure state survive, and hidden controls stay out of the
focus order. Existing owners handle inspection and placement independently
of metadata disclosure. The UI layout store ignores retired
`leftNavCollapsed` state through its allowlisted hydration rather than retaining
a migration or alias. Rejected Inspector close keeps focus and reports current
localized copy through the existing Canvas copy contract. Tests assert these
observable invariants and dependency/style boundaries without fixing incidental
template helper names or CSS selector spellings.
