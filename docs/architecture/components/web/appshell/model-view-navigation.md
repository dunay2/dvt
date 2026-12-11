---
title: Model View Navigation
status: Active
owner: Frontend / Architecture
last_reviewed: 2026-11-25
---

# Model View Navigation

## Ownership and reason to change

The existing Shell presentation family renders Model view shortcuts. The Model
workspace owns the selected Model, semantic transaction, SQL visibility and SQL
buffer. Shell receives only presentation posture and callbacks through the
existing Model tab contribution. It receives no semantic document, SQL text,
connection configuration or query client.

The initial gesture design is `GH-3944-MODEL-VIEW-NAVIGATION`, recorded under
[the governing issue](https://github.com/dunay2/dvt/issues/3944#issuecomment-6957606183).
The combined design is `GH-3944-MODEL-CATALOG-PRESENTATION`, admitted from this
component guide. It reuses `InspectCanvasNode` and `SelectCanvasWorkbenchTab`; SQL context,
compilation, row execution and Apply keep their existing ports and guards.

## Current state and decision

The previous pointer arbiter deferred inspection by 500 ms so a double-click
sequence could suppress inspection altogether. This made an ordinary inspection
wait even when the catalog had no double-click open action. The browser's native
sequence already distinguishes `click` and `dblclick`, but the first click occurs
before the browser knows whether another click will follow.

Inspect on the first admitted click immediately. A subsequent native `dblclick`
invokes a genuine Model-open callback once. Its first click may inspect. Sources
and catalog definitions without an open capability retain inspection and never
acquire a fallback creation or Code action. This supersedes the delayed,
mutually exclusive pointer policy in the previous catalog revision.

```mermaid
flowchart LR
  Gesture[Native gesture] --> Admission[Existing control and drag admission]
  Admission -->|First click| Inspect[InspectCanvasNode immediately]
  Admission -->|Double click| Open[Existing Model open]
  Rail[Model] --> Selected{Current eligible Model?}
  Activity[SQL activity] --> Worksheet[Independent SQL worksheet]
  Selected -->|Yes| Context[Resolve occurrence context]
  Selected -->|No| Saved{Valid remembered Model?}
  Saved -->|Yes| Context
  Saved -->|No| First{First eligible visible Model?}
  First -->|Yes| Context
  First -->|No| Empty{Confirmed empty and editable?}
  Empty -->|No| Browse[Canvas and project Explorer]
  Empty -->|Yes| Draft[First Model draft]
  Draft -->|Add source| Import[Existing Source import wizard]
  Import --> Draft
  Draft -->|Add to project| Admit[CreateCanvasAuthoringNode]
  Admit --> Tab
  Context --> Tab[Protected Model tab contribution]
  Tab --> Semantic[Retained semantic workspace]
  Tab -->|Open Model SQL| SQL[Retained logical SQL editor]
```

No timeout or document-wide pending-click listener is needed. Consumed drag
clicks, default-prevented gestures, secondary buttons and embedded controls remain
excluded. Native keyboard activation keeps the existing open/inspect capability.
Catalog drag/drop remains the only placement gesture; inspection creates no
instance and performs no semantic write.

Immediate inspection can cover a card near the right edge. One Canvas-scoped
capture adapter retains the first admitted card's DOM shell, capability and
Canvas identity. If the native second mousedown has `detail=2` and targets the
newly covering inspector, it prevents accidental field activation. Native
`dblclick` delegates once to the existing eligible Model-open callback. An
ordinary same-card double click retains its existing handler. New first clicks,
keyboard, context menus and drag clear the transient record. Changed Canvas,
disconnected or hidden cards cannot receive a late entry. Sources gain no open
fallback. The adapter owns only this native event handoff.

## Keyboard focus and the active surface

The Canvas viewport keeps its identity while a routed Model entry awaits
admission. The shell projects that pending state as an inactive surface and
suppresses Canvas-level actions until the intent settles. It restores the
existing Canvas on rejection and activates the retained Model on success.
The scope boundary still resets incompatible Model and query state.

Tab reaches visible graph controls and cards. Project Canvas uses React Flow
focus navigation; the relational workbench reveals the focused card with its
own camera. Both offer zoom and fit controls. The SQL worksheet binds
Ctrl/Cmd+Enter to its Monaco instance. In SQL and Code, Monaco owns editing
keys and its Tab navigation mode. A graph command applies within its viewport.

In a docked inspector, Escape first belongs to the focused control. When a
nested control handles it, the panel stays open. A fresh, unhandled Escape
closes one panel through its existing close command and returns focus to the
opener. Holding Escape must not cascade through panels.

React Flow documents focus-based graph navigation. DBeaver provides separate controls for
zooming, panning and rearranging the diagram. VS Code documents separate Tab
behavior for editing and moving focus.
[React Flow accessibility](https://reactflow.dev/learn/advanced-use/accessibility),
[DBeaver diagrams](https://dbeaver.com/docs/dbeaver/ER-Diagrams/),
[VS Code accessibility](https://code.visualstudio.com/docs/configure/accessibility/accessibility#_tab-navigation).

## Model view shortcuts

When Modelar opens a confirmed empty, editable catalogue, the initial Model
draft keeps its provisional name and imported source identities in the current browser tab. Its key includes
the authenticated principal, project workspace and Canvas. Navigating away
keeps that draft available, and it contributes zero entries to the project
catalogue. The Source import action uses the existing Canvas wizard and retains
the current draft's source receipts with column metadata from the canonical
catalogue. Adding the Model to the project admits the Model, source occurrences,
and validated dependencies together, then opens the accepted definition in the
semantic editor. Loading, unavailable, and
read-only catalogue states cannot start a first Model draft.

The semantic Explorer shares the project search and Model rows. Clicking an
eligible Model activates its existing tab or opens a new one through the
protected Model navigation command. The active Model is marked in the list.

Closing or replacing a Model tab and leaving through a shell route use the
same durable-draft decision. Applying publishes the private edit to the Canvas
draft. The continuation awaits the existing protected draft save for changes
that need persistence. A failed save keeps the current editor and the
destination decision available for retry. Changing the project Canvas from the
Explorer or the global menu takes the same decision when a Model is retained.
`SelectProjectCanvas` receives the current scoped draft after that save.

The semantic Model, its SQL editor, and Model navigation reuse one command
reservation and acknowledgement mechanism. The caller still owns what to do
with a receipt and when cancellation may release the reservation. The
semantic toolbar and leave dialog format Apply rejections from the same
source. The project and Model use one draft status presentation with their
existing styles and recovery affordances.

The Model toolbar shows **No changes** when a document opens. Local edits expose
the save action. **Saving** means the protected write is in flight, and **Saved**
means the server acknowledged this revision. Rechecking the same draft keeps
that confirmation. A failed write leaves the edits available for retry. Reopening
the Model loads the stored revision, including any unfinished JOIN.

```mermaid
flowchart LR
  Leave[Close, replace or leave Model] --> Apply[Apply private changes or retain current draft]
  Apply --> Save[Existing protected draft save]
  Save -->|Saved| Destination[Continue to requested destination]
  Save -->|Failed| Retry[Keep editor and retry decision]
  Destination -->|Change Canvas| Select[SelectProjectCanvas with current draft]
```

The SQL activity opens `/sql` for the authorized workspace. It works with an
empty Canvas and keeps the worksheet destination selected. The editor uses
the available area beside the collapsible Explorer. Choose a warehouse
connection in the toolbar. Drag a catalog object or an executable Model into
the editor to insert its SQL reference. A persisted Model with no published
SQL definition is identified as a draft in both Explorers. Canvas can open
that draft for editing.

Executing a query opens its results, timing and execution metadata. Execution
history can restore the query text. The files and Git control opens saved SQL
queries and the version history for the current file. **Convert to model**
requires choosing the active Canvas or a file-authoritative dbt project before
publication. The [worksheet design](https://github.com/dunay2/dvt/issues/3951#issuecomment-7147963052)
and [execution contract](../../api/sql-worksheet-component.md) describe these boundaries.

The Semantic view shortcut opens the Model workspace and reveals the project
Model list. From another route the Canvas workbench entry adapter resumes the
current eligible Model, the last accepted Model, or the first eligible visible
result in Explorer order. An empty or unavailable catalog keeps the Explorer
available. An eligible Model row activates its editor through guarded selection.
The contextual **Open Model SQL** action opens the retained logical SQL editor
inside that Model. The Model destination stays selected in both contextual
views. The Canvas navigation control exits Model browsing.

Accepting Model B updates an earlier inspection of A in the same scope.
Returning from another route therefore reopens B. A later explicit inspection
has priority on the next shortcut when the resource supports the chosen view.

The browser tab remembers one scoped Model identity across route changes and
reloads. Revalidate it against the current catalog at entry. An unavailable
preference, removed Model or scope mismatch follows the ordinary selection
order. Record only an accepted destination. A rejected replacement preserves
the prior Model. The governing decision is
[`GH-3969-MODEL-VIEW-DEFAULT-ENTRY`](https://github.com/dunay2/dvt/issues/3969#issuecomment-6985780529).

The catalog identity is the shared definition. Resolve a real existing instance
for its input context before entering the editor: reuse a matching current
session, use the sole instance, or ask the user to choose when several exist.
An unplaced Model remains its definition and retains its real incomplete-input
state. Never create an instance or silently choose the first of several contexts.
This distinction is required by the existing SQL query port and shared-definition
contract; display names do not determine identity.

The project Model list is the default Explorer presentation for every open
Model editor, including card double-click, the Semantic shortcut and an existing
Model tab. The shared search, result counts, Source facet and file-publication
adapter retain the same projection. The Model-local input palette stays available
through the Inputs control. It keeps its existing inspection and occurrence
actions for producers already admitted to the Model.

```mermaid
flowchart LR
  Entry[Rail, card or tab] --> Session[Selected Model session]
  Session --> Catalogue[Project Model list]
  Session --> Inputs[Model inputs]
  Catalogue -->|Select| Browse[Guarded Model navigation]
  Catalogue -->|Add working copy or drop| Compose[Existing composition command]
  Compose --> Draft[Private working definition and local Read]
```

Selecting a catalogue row creates nothing. Eligible rows expose the explicit
working-copy action and accept a drop inside the current editor, delegating to
the existing composition command under ADR-0070. Apply publishes the candidate
through the existing draft guard. Cancel discards it. File-only and unsupported
resources retain their established admission.

One presentation owner retains search, Models disclosure and expanded Model
details across the Canvas and Model views. Both surfaces consume the shared
Explorer's controlled presentation contract; placement and selection callbacks
remain with their existing owners. Workspace scope, Canvas and project-root
changes reset that presentation and reject obsolete callbacks. Keep only the
current scoped state, without a growing map of past projects. Opening a Model
or receiving its file projection must not clear the current filter.

Canvas documents open in the top workspace tab strip. The strip identifies them by
project scope and document ID. It projects all saved documents on entry, including
after a reload. Only an explicit `CloseProjectCanvasTab` hides a tab while the
strip is mounted. The Project menu lists saved documents and can reopen their
tabs. `CreateProjectCanvas` and `SelectProjectCanvas` retain the existing graph
and Model departure decision. Renaming a document updates its displayed title.

```mermaid
flowchart LR
  Draft[Saved project Canvas catalogue] --> Tabs[Workspace tabs]
  Close[Explicit tab close] --> Selection[Guarded selection when active]
  Selection --> Tabs
  Selection --> Log[Attributed session operations in Log]
  Create[Create or select Canvas] --> Log
```

The execution control opens the plan preview on request. When a preview is unavailable,
the existing Problems notice explains the reason and recovery. The lower drawer is for
requested results such as data samples.

`ListCanvasWorkbenchTabs` projects the open Model tabs in insertion order from
the current Canvas selection session. The tab identity is the authorized Model
context within the Canvas. Canvas and Code do not count against the limit of six
Model tabs. A seventh distinct Model leaves selection and tabs unchanged and
reports that a tab must be closed. An open Model is always selectable at capacity.
Switching workspace, environment, Canvas or project root discards the tab list.

```mermaid
flowchart LR
  Selection[Scoped Model selection] --> Tabs[ListCanvasWorkbenchTabs]
  Gesture[Open, select or close] --> Command[SelectCanvasWorkbenchTab]
  Command --> Admission{Current scope and capacity}
  Admission -->|Admitted| Guard[Existing Model leave decision when replacing or closing]
  Guard -->|Continue| Selection
  Admission -->|Capacity| Notice[Close a Model tab to continue]
```

`SelectCanvasWorkbenchTab` delegates protected replacement to the current Model
session. A visible Model owns the existing editor and its leave decision while
other open tabs retain identity and last view. Switching to Canvas or Code can
hide the current editor without replacing it. Closing an inactive tab removes
only that tab. Closing the current editor returns to Canvas if there is no
remaining Model and otherwise selects its nearest remaining neighbour when the
editor was visible. Draft refusal never adds or removes a tab.

A fresh Model session receives its initial view atomically. Selecting the same
session reuses its published view callback. Semantic view collapses the logical
SQL editor. The contextual Model SQL action expands it. Shell receives presentation mode and callbacks
only, without owning SQL text, semantic drafts or authorization.
Focused local alias text remains pending when focus moves to a declared
workbench navigation control. Navigation and hiding a retained surface cannot
accept that alias through blur. Ordinary field blur retains its existing
acceptance behavior; explicit Close still discards the local input.
Presentation switching retains the SQL buffer, current Model and lower data
results. It never implicitly compiles, executes, applies, saves or discards.
Expanding SQL may prepare the existing protected logical-input context. SQL
generation, validation, row execution and Model Apply remain explicit actions.

The shared tab list divides the available shell width among tabs, truncates
long labels with their full titles available, and scrolls horizontally beneath
the minimum usable width. Each Model tab has a distinct tab and panel identity.

The workspace tab family owns revealing the selected tab and observing its
available width. The shell identity supplies context without inspecting child
DOM. One native pointer activation invokes the selection callback once, including
when focus enters the selected tab. Keyboard focus and pointer reactivation of
an already focused tab retain their existing selection behavior. Control-click
and secondary pointer gestures do not acquire a selection action. This refinement
uses the existing rails under `GH-3951-WORKSPACE-TAB-ACTIVATION`.

## Physical responsibilities

| Surface                      | Responsibility                                                      |
| ---------------------------- | ------------------------------------------------------------------- |
| `useCanvasNodeActivation`    | Admit native card inspection and Model-open gestures                |
| `useCanvasNativeNodeEntry`   | Preserve a native pair when inspection covers its second target     |
| `CanvasNodeShell`            | Compose the admitted node gesture with its existing menu and ports  |
| `ShellModelViewNavigation`   | Render the two view controls from published posture                 |
| `LeftNavigationRail`         | Compose direct destinations and exclusive active presentation       |
| `useCanvasModelBrowser`      | Resolve shortcut entry against the current project catalog          |
| `useCanvasModelSelection`    | Admit Model session changes and retain an accepted selection        |
| `useCanvasModelWorkspaceTab` | Publish current Model navigation callbacks                          |
| `CanvasModelEditor`          | Own semantic/SQL presentation and delegate existing draft lifecycle |

These responsibilities extend existing families and ports. They create no new
domain aggregate, backend endpoint or persistence schema.

## Native ownership reconciliation

The follow-up source is this committed component guide, admitted locally as
`GH-3944-MODEL-CATALOG-PRESENTATION`. Keep metadata updates bounded to the existing
Shell presentation, Canvas shell chrome, viewport and relational workbench
families. Source bindings must enumerate the actual implemented symbols and
their behavioral proof. Retired timer declarations must be removed rather than
kept as nonexistent evidence. Existing command/query identities and authorities
remain unchanged.

The global command/query catalog also changes the content digest of its existing
11 local and 16 imported declarations. Reconcile only those provenance leaves
through `CatalogReconciliation`, retaining all manifests and rail identities.
Its native storage scope is `planning_query_store.feature_mechanization_local_rails`,
`planning_query_store.command_query_rails` and
`planning_query_store.feature_mechanization_local_operations`. Component and rail
writes use their existing revision and binding-hash
compare-and-swap operators. No Planning DB import, rebuild or product schema
change is part of this slice.

## Corners and validation

- Immediate pointer inspection is observable before advancing a fake clock.
- Native click/click/dblclick inspects once and opens an eligible Model once.
- Embedded controls, cancelled/default-prevented clicks and consumed drag clicks
  dispatch neither inspection nor open. Drag retains its existing payload.
- Catalog activation and double click never create an occurrence.
- Contextual Model actions require a current owner and reject obsolete callbacks.
  The SQL activity opens the worksheet with an empty Canvas or a selected Model.
- The Semantic shortcut opens the current or valid saved Model.
  With neither, the first eligible visible result opens. Route return and
  browser reload exercise restoration. A stale or foreign identity cannot
  select another workspace's Model. An ambiguous definition still prompts
  for its occurrence, and cancelled replacement retains the current draft.
  Empty, no-match, loading and error states follow the project catalog.
- One destination stays active in each route and contextual Model view. Keyboard and
  pointer invoke the same callbacks, with visible focus and accessible names.
- Filter text, result counts and detail disclosure survive Model entry and view
  switching; another workspace or Canvas cannot inherit them.
- Switching views retains the actual SQL buffer and data, with no implicit
  compilation, row query, Apply or save.
- The reported inspector layout shift requires rendered evidence before changing
  hidden-form retention. Closing must still discard local uncommitted inputs,
  reset edit mode, restore focus safely and prevent hidden query activity.

Use the existing card, catalog, Model navigation and SQL browser proofs. Keep
meaningful negative assertions and remove timer-specific assertions superseded by
the immediate native-event contract.
