---
title: Canvas Inspector Authoring Component
status: Active
owner: Frontend / Architecture
last_reviewed: 2026-11-29
planning_type: architecture
---

# Canvas Inspector Authoring Component

## Purpose

This component owns governed node-detail editing in the route-level Canvas Inspector. It
projects one local draft, validates it, and applies accepted changes through the existing
Canvas draft aggregate.

It does not make the passive plugin Inspector writable, persist React Flow presentation
state as semantic truth, or create a second transform authority.

## Governing Sources

- [Command/query rail governance](../../../command-query-rail-governance.md)
- [Workspace graph draft persistence v1](../../../../contracts/planner/workspace-graph-draft-persistence-v1.md)
- [Canvas Workbench command/query catalog](./canvas-workbench-command-query-catalog.md)
- [Graph Canvas Runtime Model](graph-frontend-architecture.md#section-graph-canvas-runtime-model)
- [Semantic Transformation](../../../system/subsystems/semantic-transformation/index.md)
- [VTX1 authoring authority hard cut](../../../../planning/proposals/mandatory/frontend-and-ux/vtx2-web-vtx1-authoring-hardcut-plan-20260903.md)

## Command Rail

| Attribute        | Canonical value                                                 |
| ---------------- | --------------------------------------------------------------- |
| Command          | `ConfigureCanvasDvtNode`                                        |
| Bounded context  | Web Graph Canvas Workbench                                      |
| DDD owner        | `DvtNodeAuthoringMetadata`                                      |
| Application seam | `useCanvasInspectorCommands`                                    |
| Adapter surface  | route-owned Inspector and graph-column controls                 |
| Authority        | `DvtTransformAuthoringAuthorityV1` canonical Substrait envelope |
| Mutation target  | `CanvasDraftSession.workingSet.upsertNode`                      |

There is no separate SQL command, visual-recipe command, column-mapping store, or React Flow
edge authority for this intent.

A shared `dvt:transform` with external dbt authority uses `ConfigureCanvasDbtNode` for supported
export and round-trip metadata, while its file-backed code follows the explicit workspace-file
write-back rails. A DVT-native Model uses `ConfigureCanvasDvtNode` and canonical Substrait
authority. Both use the same `dvt:transform` kind, product card, and Canvas node shell. The
authority metadata selects valid mutation commands; it does not create another Model kind.
Neither the Inspector draft nor graph metadata accepts generated SQL as an implicit authoring
authority.

## Public Contracts

| Contract                           | Responsibility                                     |
| ---------------------------------- | -------------------------------------------------- |
| `CanvasInspectorNodeDraft`         | local semantic editing DTO                         |
| `DvtNodeAuthoringMetadata`         | stable Source, canonical Transform, and sink union |
| `DvtTransformAuthoringAuthorityV1` | strict Substrait semantic-document envelope        |
| `CanvasColumnMappingSource`        | typed source field identity                        |
| `CanvasColumnMappingTarget`        | typed Transform output identity                    |
| `CanvasColumnMappingResult`        | applied draft or typed rejection                   |
| `CanvasColumnLineage`              | derived visible field handles and edges            |
| `DbtNodeAuthoringMetadata`         | external dbt round-trip metadata                   |
| `DbtModelArtifactProjection`       | generated read-only dbt SQL artifact               |

An empty Transform is explicitly `uninitialized`. Its first admitted authoring action creates
one canonical Substrait projection or composition. Removed SQL/VTX1 metadata fails closed.
An imported Source is a stable physical-origin boundary. It retains connection authority,
object identity, schema and provenance, but it cannot carry `FilterRel` or another operation that
changes the relation. Those operations require an explicit connected Transform.

## Invariants

- Inspector editability comes from `CanvasRuntimePolicy.commands`.
- Editable names, descriptions, tags, literals, and Source/Sink identifiers consume the
  contract-owned field budgets from workspace graph draft persistence; controls never invent or
  silently truncate them.
- Apply and column gestures mutate the same `CanvasDraftSession` authority.
- A DVT Transform has zero authority while uninitialized and exactly one canonical Substrait
  semantic document after its first accepted mutation.
- A connection-backed Source cannot own Transform operations. Legacy Source envelopes are
  normalized to their filter-free base relation without changing physical identity or provenance.
- Source cards never offer column reordering, functions, filters, calculated columns, or casts;
  those relation-changing operations start on a connected Model / Transform.
- External dbt Model mutations that cannot round-trip fail closed. They never trigger an implicit
  authority transition or discard dbt identity/configuration.
- Editable SQL, VTX1 recipes, SQL mirrors, and visual-to-SQL conversion are not supported
  authoring states.
- A dbt-compatible Model never adopts `metadata.sql` or `metadata.config.sql`; legacy values
  are stripped when supported metadata is applied and ignored by artifact projection.
- Column order, output inclusion, functions, aliases, descriptions, and multi-input
  composition are mutations of the canonical semantic document.
- React Flow field edges are derived lineage projections. Deleting a projected field edge
  invokes the mapping command; it does not persist an independent edge model.
- Automap accepts only one unique exact-name match with a known compatible type.
- Projection editing admits one connected source. Multi-input semantics use explicit
  Substrait join or set composition.
- Unsupported semantic shapes and incompatible functions fail closed.
- Visible copy is resolved by the Canvas copy catalog, not embedded in strategies or domain
  policies.
- Layout, disclosure, hover cards, and workbench position remain presentation state.
- Generic Canvas readiness does not acquire dbt- or DVT-specific definition rules.

## Focused Responsibilities

### Field associations on project cards

`RenderCanvasContextualGraphSurface` projects the current graph into React Flow.
Each field endpoint belongs to one node occurrence and one published field.
The projection resolves both ends against the expanded cards and the selected
input or output view. A hidden field, an ambiguous slot or a removed dependency
leaves the line out of the view. Only rows mounted and measured at both ends
receive edges. Expanding the remaining columns admits those edges, and folding
the list withdraws them. Reordering fields updates the anchor geometry.
Two occurrences of the same table can therefore expose the same column name
and retain distinct connections.

The visible port is centred on the same edge coordinate React Flow measures.
Its independent pointer target stays available when the glyph is hidden.
Connected ports are visible at rest. Hover, keyboard focus and starting a
connection reveal the relevant ports. Touch layouts retain visible targets.

### Standard Properties Entry And Section Copy

`InspectCanvasNode` retains the existing command boundary in Canvas interaction
presentation and the existing Inspector read model. Normal explicit Properties
gestures request the internal `general` section; specific requests such as `code`,
`columns`, and `inputs-outputs` retain their requested section. The interaction
store's existing request epoch distinguishes a new inspection request from a
background selection synchronization or an unrelated render.

After a Preview rejects a model's materialization, the repair action uses
`InspectCanvasNode` for the affected model and `SelectCanvasWorkbenchTab` to
bring its Canvas to the foreground. Once the notice closes, the Materialization
selector receives keyboard focus in Properties.

The card adapter follows this rule for every canonical role, including input
models with the Source property. A normal card click or keyboard activation must
not infer Columns from that role. Only an explicitly requested section overrides
Overview. The complete Source gesture and the role matrix exercise this adapter
boundary, while explicit-section and shared gesture-cancellation tests retain
their existing responsibility.
[All-card entry rationale](https://github.com/dunay2/dvt/issues/3765#issuecomment-6729714310).

The model workbench's Inputs / Outputs records use the connected endpoint ID
to request `FocusCanvasGraphNode` on a double click or keyboard activation.
The current Canvas viewport admits the rendered node, centers it and selects
it when selection is allowed. A single pointer click or an unavailable
endpoint leaves the graph unchanged.

A background double click belongs to the owning canvas's existing Add menu. It
does not inspect a node or open Model editing. Shared boundary admission excludes
cards, edges, ports, controls, inspectors and nested canvases; the existing node
gesture arbiter continues to separate normal Properties entry from node double
click. Main and applied/pending Model backgrounds share the rule while retaining
their current command owners and menu choices.

The standard `general` label is **Overview** in English and **Resumen** in Spanish.
The shared Canvas node-property copy and its default fallback own that label for
Sources and Models. `NodePropertiesTabs` presents the read model without a
Source-specific label override. Internal section IDs, plugin labels, authoring
commands, and semantic state do not change.

```mermaid
flowchart LR
  Normal[Normal Properties gesture] --> General[Explicit general preference]
  Specific[Explicit Code or other section] --> Preserve[Preserve requested preference]
  General --> Epoch[Existing interaction-store request epoch]
  Preserve --> Epoch
  Epoch --> Panel[Existing workbench request identity]
  Background[Background sync or same request] --> Retain[Retain manual selection]
  Panel --> Tabs[Passive property tabs]
  Retain --> Tabs
  Copy[Shared localized section copy] --> Model[Inspector read model]
  Model --> Tabs
```

An explicit normal Properties request reopens Overview even when the same node
previously displayed Code. A refresh of data for the same request does not reset
a manually chosen tab. Code inspection requests remain Code. No render-time
reset, second selection store, renamed section ID, or SQL controller change is
needed. Handler, read-model, Panel request-identity, architecture, and native
ready-Canvas tests cover these boundaries.

| Module                                      | One reason to change                               |
| ------------------------------------------- | -------------------------------------------------- |
| `canvasInspectorAuthoringModel.ts`          | Inspector draft projection and validation          |
| `canvasDvtAuthoringModel.ts`                | dispatch authoring by DVT node kind                |
| `canvasDvtSourceAuthoring.ts`               | source identity and connection authority           |
| `canvasDvtSourceSemanticAuthoring.ts`       | stable Source relation normalization               |
| `canvasDvtTransformAuthoring.ts`            | canonical Transform shape decode/encode            |
| `canvasDvtSinkAuthoring.ts`                 | sink materialization and write policy              |
| `canvasDvtTransformAuthoringAuthority.ts`   | strict authority envelope                          |
| `canvasColumnMappingModel.ts`               | typed mapping contracts and node-column reads      |
| `canvasColumnProjectionAuthority.ts`        | resolve editable projection for Canvas nodes       |
| `canvasDvtSubstraitProjectionInspection.ts` | map shared schema facts to the editable shape      |
| `canvasDvtSubstraitProjectionEdit.ts`       | apply a function to one output and its bindings    |
| `canvasDvtSubstraitProjectionOrder.ts`      | reorder emitted FieldIds and names together        |
| `canvasDvtSubstraitProjection.ts`           | resolve source and model occurrences in Canvas     |
| `canvasColumnMappingAuthoring.ts`           | one field mapping or removal                       |
| `canvasColumnAutomap.ts`                    | deterministic compatible automapping               |
| `canvasColumnOutputAuthoring.ts`            | output inclusion and order                         |
| `canvasColumnLineageProjection.ts`          | field-handle and lineage read model                |
| `canvasSelectedRelationFilter.ts`           | revisioned Transform FilterRel mutation            |
| `canvasFilterCapabilities.ts`               | typed comparison admission for reading and editing |
| `canvasFilterOperand.ts`                    | lossless literal and widening-cast thresholds      |
| `DvtAuthoringFields.tsx`                    | route DVT authoring to focused views               |

## Flow

The connected-field inspector reads types, nullability and ordered relations
from `@dvt/substrait-analysis` over the original Plan and sidecar, including
chained projections. The PostgreSQL catalog admits each scalar invocation.
Canvas translates the admitted shapes into its editing controls. Applying a
function or reordering an output edits the Plan and its FieldId bindings before
the graph command persists the candidate. The semantic document uses the
pinned binary codec from `@dvt/contracts/substrait`.

```mermaid
flowchart LR
  Source[Stable Source / ReadRel] --> Edge[Explicit edge]
  Edge --> Gesture[Transform Inspector or field gesture]
  Gesture --> Command[ConfigureCanvasDvtNode]
  Command --> Draft[CanvasInspectorNodeDraft]
  Draft --> Validate[Typed validation]
  Validate --> Session[CanvasDraftSession]
  Session --> Authority[DvtTransformAuthoringAuthorityV1]
  Authority --> Semantic[Canonical Transform document]
  Semantic --> Card[Transform card and field projection]
  Semantic --> Preview[Derived Preview / SQL]
```

### Typed comparison input

Keep the localized **Value** label independent of the comparison field.
Present the selected field's type beside it as a description of its input.
The association belongs to the mounted form. Replacing the field updates
the description without changing the accessible name or rebinding another
open form. Use the same input when inserting and editing a filter.
See [filter value accessibility](https://github.com/dunay2/dvt/issues/3263#issuecomment-7947683415).

### Grouping and measure selection

A single grouping set with one or more distinct direct input keys and one
reproducible COUNT(*) or SUM is editable. The form addresses the keys in
expression order and the measure after the last key. The output mapping
identifies the visible measure. Accepting an edit preserves the grouping
references, output identities and unaffected consumers. A missing key,
duplicate key or changed key count aborts the edit. The inspector explains
the restriction for other shapes and leaves the expressions inspectable.

Changing from COUNT(_) to SUM requires an explicit measure. Show the input
type and explain which operands have no PostgreSQL SUM binding. Do not select
the first numeric field. If no operand qualifies, keep COUNT(_) available
and explain why SUM is disabled. See [QA09](https://github.com/dunay2/dvt/issues/4135#issuecomment-7931933071).

### Ranking windows

A Project with a single admitted ROW_NUMBER, RANK or DENSE_RANK over
direct keys is a Window in the graph and in the inspector. Inspect the
catalogue identity and actual frame before offering edits. Both the
Properties and Output actions open one typed form for the selected relation.
Keep the function, ordering, null placement and partition bindings on reopen.
The generic formula action cannot represent a window. An unsupported shape
keeps its expression and a visible restriction. The command independently
checks the same window and input bindings before accepting any changes.

### Selection of the model output

The output card inspects the final relation. It selects the root of
`ProjectCanvasRelationalTree` through the same relation selection as an
operation card. The inspector owns the visible section. It cannot change
the identity used by Data independently. A disconnected or unapplied
output offers no executable sample from an earlier selection.

`PreviewCanvasTransformRows` runs only on an explicit request. When an
operation and its output share the same root identity, switching between
them preserves the sample. Moving from an internal relation to the output
withdraws the previous result, including refresh and in-flight responses.
Returning to an operation restores the operation inspector and does not
reuse the previous result. Preserve the edit decision for pending changes.
See [QA10 output selection](https://github.com/dunay2/dvt/issues/3824#issuecomment-7935091732).

### Inputs in the model inspector

The project Explorer lists Flows, sources and models. Flow rows expose
[project saves and Git history](../code-workbench-workspace-files-component.md#native-flow-model-and-project-versions-4378-4507).
The filter belongs to the project. The right side of the model workbench
contains the single Model inputs disclosure, a local filter and the
inspector for the active selection. Entering a model exposes its inputs.
The model background and the model title return to the model inspector.
Opening the green card continues to select the final relation. Editing,
connection gestures, menus and background panning take precedence over a
background click. Selecting an operation still exposes that operation.

ProjectCanvasRelationalTree supplies one row per producer. Its badge counts
distinct relation identities, including pending occurrences exactly once.
A producer that is available but has not been placed starts at zero.
Selecting an existing input inspects it. An explicit add or a drag requests
a fresh occurrence through ConfigureCanvasDvtNode in the existing editing
session. Pending form guards, permission checks, Apply and Cancel remain
authoritative. No layout or catalogue gesture writes the graph. Filtering
and collapsing either side leave the other side and the selection intact.
See the [QA10 model inspector](https://github.com/dunay2/dvt/issues/3824#issuecomment-7935091732).

### Short inspector frames

InspectCanvasNode keeps the same mounted header actions, primary tabs,
labelled output selector and editor as the inspector changes size. The
available panel dimensions govern compact spacing. At 640 × 450 with
the Explorer visible, the Code viewer retains at least 80 px of usable
height and displays the start of the actual document. At desktop sizes
from 1,024 × 720 the minimum is 160 px. Neither size permits horizontal
clipping of the panel controls.

### Inspecting model values and their origins

The **Output** tab owns one list of published fields for the current model
revision. It exposes a sample action and field lineage in inspection mode.
The **SQL** tab retains ProjectCanvasTransformSql for that same applied
model. A free worksheet remains an independent document.

PreviewCanvasTransformRows belongs to the current operation selection,
including the root when the model or its output is selected. The inspector
and the Data drawer share one request, result and refresh action. Asking
for rows in the inspector keeps the drawer in its current state. Opening
an existing result, changing tabs and inspecting a field do not issue a
query. A saved Read used as the model root requests its **model output**.
A source card retains its distinct source preview. Unapplied changes,
blocked inputs and missing authority prevent a model preview. Navigating
to another relation, document, revision or binding withdraws the previous
result from both surfaces, including late completions.

ProjectCanvasRelationalTree and InspectCanvasNode consume the output slot
schema from the current analysis session. Use the field dependency IDs
from Substrait analysis to identify the participating Read occurrences in
the displayed tree. Include the producer and column name. Repeated inputs
remain distinct even when their labels coincide. A field without value
dependencies and an unresolved dependency have different explanations.
Never infer dependencies from matching names, the SQL text or JOIN row
conditions. Mark the matching inputs while inspecting the field. Following
an origin uses the existing relation selection and camera. No highlighting
or sampling gesture edits the plan.

### Placement when changing a connection

The presentation owns the model camera and card coordinates. Removing an
edge preserves the positions of all surviving identities, including the
output. Reconnecting uses those positions until an explicit rearrangement.
When adding an input or operation, place only the new card at the closest
free edge of an occupied rectangle if the requested point is already taken.
Keep exact pointer coordinates for non-overlapping cards, including drops
inside the automatic layout margin. Retain existing measurements and anchors.
Dragging an existing card remains
a deliberate manual positioning gesture. Keyboard deletion targets the
focused edge even while its insertion button is visible.
When an inspector narrows the viewport, reveal the selected card, its
insertion point and the adjacent output together when they fit. Respect
the user's zoom. A reduced space still needs an accessible control to
insert an operation. In a manually panned view leave the camera still while
the selected card, link and terminal action remain reachable. From a card,
End brings keyboard focus to the model output and Home returns focus to the
first visible tree item in document order. Selection and sampling still
require an explicit action. Neither layout nor focus changes may write a new
semantic graph. See [QA10 geometry](https://github.com/dunay2/dvt/issues/3269#issuecomment-7935091291).

## Negative Behavior

The command rejects or fails closed for:

- removed SQL/VTX1 metadata;
- an unsupported DVT target or semantic shape;
- a Source attempting to retain or execute `FilterRel`;
- a source without a stage dependency;
- absent or ambiguous source fields;
- unknown or incompatible types during automap;
- functions outside the admitted provider capability profile;
- editing a complex expression as a simple passthrough;
- using one projection as a hidden multi-source composition;
- read-only runtime posture.

## Behavioral Evidence

- `canvasDvtTransformAuthoringAuthority.test.ts`
- `canvasColumnMappingAuthoring.test.ts`
- `canvasColumnLineageProjection.test.ts`
- `canvasColumnLineageProjection.occurrences.test.ts`
- `canvas-node-ports.cy.ts` and `canvas-column-lineage-mapping.cy.ts`
- `canvasSelectedRelationDerivedOutput.test.ts`
- `canvasAlgebraicComposition.test.ts`
- `canvasDvtSubstraitPilot.test.ts`
- `canvasFilterOperand.test.ts`
- `canvasSelectedRelationFilter.test.ts`
- `DvtAuthoringFields.test.tsx`
- `canvas-source-filter-authoring.cy.ts` (Source/Transform ownership boundary)
- `dvt-transform-authoring-authority.contract.test.ts`

The architecture absence guard proves retired modules and public names are not reintroduced;
behavior tests prove accepted/rejected mutations and their persisted semantic result.

## Drift To Watch

- restoring editable SQL or a visual recipe as Transform authority;
- exposing Transform operations on a Source or projecting them as Source card state;
- keeping a generated SQL mirror beside the semantic document;
- persisting presentation edges as mapping truth;
- guessing unknown or ambiguous automaps;
- embedding visible copy in policies or graph strategies;
- growing the dispatcher with source, Transform, or sink implementation detail;
- introducing a second command for the same authoring intent.

<a id="section-inspector-frontend-architecture"></a>

```yaml
title: Inspector
status: Active
owner: Frontend / Architecture
last_reviewed: 2026-04-03
tags:
  - frontend
  - architecture
  - inspector
```

<a id="section-inspector-frontend-architecture--inspector"></a>

## Inspector

<a id="section-inspector-frontend-architecture--purpose"></a>

### Purpose

The Inspector is the contextual detail surface of the DVT workbench.

Today it is primarily a selection-driven analysis panel for graph nodes. Over
time it should evolve into a broader entity-detail system, but the current
documentation must reflect the implementation that exists now.

<a id="section-inspector-frontend-architecture--current-implementation"></a>

### Current Implementation

Primary code anchors:

- [InspectorPanel.tsx](../../../../../apps/web/src/app/components/InspectorPanel.tsx)
- [registry.ts](../../../../../apps/web/src/app/plugins/registry.ts)
- [DbtNodeRenderer.tsx](../../../../../apps/web/src/app/plugins/dbt/DbtNodeRenderer.tsx)

Current mounting point:

- right-side panel in [CanvasShell.tsx](../../../../../apps/web/src/app/views/canvas/CanvasShell.tsx)

Current behavior:

- if no node is selected, it shows an explicit empty state;
- if a node is selected, it renders core node details first;
- plugin-registered inspector tabs are then shown for the selected node;
- today the strongest implementation is the dbt inspector contribution set.

<a id="section-inspector-frontend-architecture--relationship-to-the-workbench"></a>

### Relationship To The Workbench

```mermaid
flowchart LR
  Canvas["Canvas selection"] --> Inspector["InspectorPanel"]
  Inspector --> Plugins["Plugin-contributed tabs"]
  Inspector --> Run["Active run context"]
```

Canvas owns selection. Inspector owns contextual rendering. Plugin panels own
specialized detail sections.

<a id="section-inspector-frontend-architecture--ux-rules"></a>

### UX Rules

- empty state must be explicit and calm;
- hiding the Inspector must not clear graph selection;
- inspector content should remain readable even for large SQL or metadata
  payloads;
- plugin tabs should extend the Inspector without replacing shell-owned section
  framing.

<a id="section-inspector-frontend-architecture--mature-libraries-and-references"></a>

### Mature Libraries And References

- panel, tabs, and scroll primitives:
  [Radix Primitives](https://www.radix-ui.com/primitives)
- design-system composition:
  [shadcn/ui](https://ui.shadcn.com/)
- future code panes and diff views:
  [Monaco Editor](https://github.com/microsoft/monaco-editor)

<a id="section-inspector-frontend-architecture--current-constraints"></a>

### Current Constraints

- the current Inspector is node-centric, not yet a universal entity inspector;
- plugin tabs exist, but extension rules are still implicit in code rather than
  fully documented as contracts;
- editable flows are still weaker than read-heavy detail flows.

<a id="section-inspector-frontend-architecture--related-pages"></a>

### Related Pages

- [Graph Frontend Architecture](graph-frontend-architecture.md)
- [UX Implementation Guide](../style-guide.md#section-ux-implementation-guide)
- [Library And Open-Source Reference Stack](../style-guide.md#section-library-and-open-source-reference-stack)
