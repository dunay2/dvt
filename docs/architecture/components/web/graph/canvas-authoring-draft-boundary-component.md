---
title: Canvas Authoring Draft Boundary Component
status: Active
owner: Frontend / Architecture
last_reviewed: 2026-10-27
planning_type: architecture
task_id: TF-E2-A
---

## Inserting a unary operation at Output (#3269)

[GH-3269](https://github.com/dunay2/dvt/issues/3269#issuecomment-7932841289)
covers the occupied Output connection. ProjectCanvasRelationalTree supplies the
producer, the selected port and its typed schema. ConfigureCanvasDvtNode owns
the edit. SaveWorkspaceGraphDraft remains the only persistence boundary.

Opening the menu, changing the requested operation or editing a parameter
leaves Output connected to the previous producer. Use the existing staging
analysis boundary and the selected unary command to build a configured
operation in isolation. Recheck the input revision, current output, connection
port and draft identity before applying a single local substitution. Undo
restores the complete previous topology. Cancel, Escape, missing inputs or a
stale producer leave the previous topology intact. An aggregate or ranking
window changes the shape of the result. Limit such insertions to Output until
a downstream consumer can explicitly validate the new shape.

The [edge insertion gesture](https://github.com/dunay2/dvt/issues/3269#issuecomment-7933413587)
exposes one action on hover and keyboard focus at the midpoint of each editable
connection. The action and context menu share the same producer and port. Use
the measured region of the active editor for keyboard reveal, including a
horizontal edge with a zero-height SVG path. Render no creation control on
a read-only edge.

For an internal connection in the canonical tree, configure Filter, Sort,
Fetch or a passthrough Transform through the selected-relation transaction
against the full draft. Check that the original consumer and opposite ports
survive. When configured operations consume the canonical root, edit their
complete document and project the validated result back to both the root and
its configured consumers atomically. Reject an inconsistent chain. For example,
after adding Aggregate and Window to a saved Join, inserting a Filter on its
left input must retain the Filter through Apply and reopen. A staged connection
must validate against its producer and retain the existing consumer
configuration for rebinding. Transform exposes its
input columns through the existing projection editor. No input data query,
graph write or implicit fitting belongs to this gesture.

The dependency check covers the resolved source of each instance, source
occurrences and producer references in incomplete authoring, and connected
sources addressed by physical identity in the saved plan. A retained input
edge of an unplaced definition stays in the semantic graph. Validate that
edge against the saved or locally retained configuration. Compare the
remaining visible connections to the working set by endpoint identity.
A hidden edge cannot substitute for a missing visible connection.

```mermaid
flowchart LR
  A[Occupied output] --> B[Scoped producer analysis]
  B --> C[Unary operation form]
  C -->|Cancel| A
  C -->|Done| D[Validate revision and connected result]
  D -->|Rejected| A
  D -->|Admitted| E[Replace private output once]
  E -->|Undo| A
  E -->|Apply| F[Save accepted draft]
```

# Canvas Authoring Draft Boundary Component

## Purpose

Canvas persists `WorkspaceGraphAuthoringDraft` through the existing protected
read/save port. `CanvasAuthoringDraftReadModel` preserves its revision,
capability, audit and semantic graph; `CanvasDraftRepository` confirms save
receipts against the canonical remote revision. Renderer projections remain
disposable and are not the save payload.

Planning DB owns the current component/file/responsibility associations. In the
save/readiness slice, persistence scheduling, Preview coordination and execution
readiness have separate owners. The Canvas controller composes them; the API
continues to own protected publication admission. Saving a disposition and
executing it are distinct operations.

The root `dependency-cruiser` configuration enforces the affected import
directions through the existing `arch:deps` gate, including type-only imports:
readiness projections do not depend on command implementations or transports;
autosave does not depend on Preview/Run coordination; execution coordination does
not depend on route composition. The API publication policy does not depend on
UI, infrastructure or composition roots, and contracts do not import applications.
Readiness presentation may consume passive diagnostic translation; its evaluation
cannot import copy, locale or presentation modules. Commands may consume the
readiness query and ports; the route composes these owners.

```mermaid
flowchart TD
  Route[Route composition] --> Save[Draft persistence]
  Route --> Commands[Preview and Run commands]
  Route --> Readiness[Readiness query]
  Commands --> Readiness
  Commands --> Ports[Existing execution ports]
  Save --> Repository[Draft repository]
  Policy[API publication policy] --> Vocabulary[Contract rejection vocabulary]
  Route --> Presentation[Readiness presentation]
  Presentation --> Readiness
  Presentation --> Translation[Passive diagnostic translation]
  Translation --> Vocabulary
```

The current Planning DB definitions name each responsibility's concrete reason
to change and the concerns it delegates. Preview/Run coordination references both
existing command rails; readiness remains on `ObservePlanRunReadiness`. These
records describe current code and do not introduce additional product commands.

## Owned Concern

### Persistence And Execution Readiness

Selecting a native model disposition updates the existing authoring aggregate and
uses `SaveWorkspaceGraphDraft`. Saving `view`, `table` or `ephemeral` does not
assert that the current execution profile admits it or that its destination is
complete. Preview/Run rejection must not be presented as failure to save.

Run readiness preserves the reason supplied by its owner: actual permission
denial, pending draft persistence, unavailable/recovering draft, and Preview
validity are distinct blockers. The operational drawer renders each blocker's
message, not the same global summary for every row. A Preview rejection belongs
to the exact draft signature that produced it and expires when that identity
changes, including when no PlanRef was accepted.

### Reviewing PostgreSQL outputs in Flow

[Decision for #4357](https://github.com/dunay2/dvt/issues/4357#issuecomment-7994428457).
The output bar, card command and Problems use one execution selection.
A card reviews a single output. When several outputs are available the
picker stages the roots and publication limit locally. The initial setting
is one at a time. Reducing the set to one output restores that setting.
Cancelling preserves the current selection and plan. Confirming replaces
the selection once. Workspace
mode can infer a root only when exactly one output is admissible.

```mermaid
flowchart LR
  Choices[Eligible terminals] --> Pick[Explicit roots and publication limit]
  Pick --> Scope[Union of selected closures]
  Scope --> Readiness[ObservePlanRunReadiness]
  Scope --> Preview[PreviewPlan upstream]
  Preview --> Confirmed[Physical tables and verified step limits]
  Confirmed --> Start[StartRun with admitted steps]
```

The [dependent closure proof](https://github.com/dunay2/dvt/issues/4357#issuecomment-8095889631)
uses two island tables created only for the selected test in a disposable
PostgreSQL database. The protected worksheet service proposes the island
models first. A first Run publishes their tables so the consolidated query
can bind actual, typed relations. A second Run reviews all three outputs
and their dependencies at a limit of two. The total must start
after both island publications complete. After reloading the Run, each
receipt opens the corresponding table under its exact token. Gran Canaria
must return three rows worth 90, Tenerife three worth 120 and the combined
result six worth 210. Reopen the first Run and compare both original tokens
against its own plan. The proof records the revision, plan fingerprint,
publication identities, row counts, SQL digests and ordered step events.

Only complete selections within the contract limit reach PreviewPlan.
Use a stable root order and count each shared dependency once. A change to
any selected branch or the publication limit invalidates the plan. The
review displays the limit and checks each stored step before Run. The
reviewed steps also show their predecessors from the server plan. The
[Flow decision](https://github.com/dunay2/dvt/issues/4357#issuecomment-8095343348)
requires explicit selection of producers for managed inputs. Activating an unrelated model
blocks execution until review. Inspection never substitutes a different
destination. Show configured destinations until a current plan confirms the
physical tables. StartRun uses the steps from that plan. The browser has
no authority to compile the protected graph or publish a subset.

When a materialization rejection identifies only its cause, the presentation
can attribute it to a specific terminal only for a single selected root.
For a set of roots, keep the rejection at plan level. The original code and
cause remain available in the Preview dialog. Expire the rejection with its
draft signature.

Autosave scheduling follows semantic draft identity and revision. Equivalent
projection objects from unrelated renders must not postpone an authorized save
indefinitely. Genuine edits restart the bounded debounce; a sent save still
acknowledges only its own snapshot, and failed/scope-changed/unmounted attempts
retain the existing guarded recovery behavior.

### Confirmed Save Coordination

The [reviewed correction for GH-3734](https://github.com/dunay2/dvt/issues/3734#issuecomment-6432205126)
requires autosave and the pre-submit Preview flush to share one actual save
execution and its confirmed repository receipt. React's rendered saving state
does not establish whether a request is in flight or which revision it confirmed.
Persistence owns execution and receipt lifetime; Preview submission consumes the
receipt. Other explicit save commands retain their existing owners.

```mermaid
flowchart LR
  Autosave --> Save[Shared protected save execution]
  Preview[Preview submission] --> Save
  Save --> Repository[Existing draft repository and CAS port]
  Repository --> Receipt[Confirmed revision and graph]
  Receipt --> Preview
```

An equivalent concurrent consumer must join the current operation, then use its
confirmed graph even if React has not committed the new revision. A subsequent
edit may save against that successful confirmed revision. Conflict, failed
confirmation, changed permission or generation must prevent Preview; none grants
permission to retry or rebase a conflict. Waiting retains the existing five-second
bound with one completion deadline and no polling owner. Scope invalidation wakes
waiters as stale and must not claim to abort a dispatched server request.

The correction also requires one pure attempt-reference constructor for the real
hook and its test fixtures, a clean generic save-executor rename without a legacy
forwarding wrapper, and explicit rejection of an unknown saving operation.
Implementation and execution evidence belong to GH-3734; this section records
the governing requirements rather than claiming its acceptance is complete.

Owned concern: keep Canvas authoring commands, protected draft reads, protected
draft writes, and React Flow projections aligned with the
`WorkspaceGraphAuthoringDraft` aggregate.

This component does not own:

- protected API authorization;
- HTTP route parsing;
- compare-and-swap storage;
- planner compile semantics;
- preview or run admission;
- standalone layout persistence beyond projecting authoring node positions from
  the aggregate into the renderer.

## DDD Assessment

The target design is DDD-aligned only when the following ownership split is
preserved:

| Concern                 | DDD owner                                             | Rule                                                                          |
| ----------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------- |
| Editable graph truth    | `WorkspaceGraphAuthoringDraft` aggregate              | The aggregate is the only save payload.                                       |
| Mutation language       | `WorkspaceGraphAuthoringCommand` command value object | UI commands produce aggregate commands before save.                           |
| Protected read envelope | `WorkspaceGraphDraftReadResponse` read model          | Capability, audit, format, revision, and record remain boundary facts.        |
| Protected save receipt  | `WorkspaceGraphDraftSaveResponse` command receipt     | Saved, conflict, denied, schema, and idempotency outcomes stay typed.         |
| Canvas route state      | `CanvasAuthoringDraftReadModel` read model            | Canvas keeps authoring draft and metadata together under Canvas-owned names.  |
| Renderer projection     | `CanvasViewportGraphModel` projection                 | React Flow nodes and edges are derived and disposable.                        |
| Compile projection      | `ExecutableSubgraph` read model                       | Preview/run derives compile input only from an explicit executable selection. |

Canvas-owned state uses `CanvasAuthoringDraftRecord` and
`CanvasAuthoringDraftReadModel`. The former route-local projection DTO names are
not current architecture; protected contract and port names still use
`WorkspaceGraphDraft` intentionally.

## Governing Sources

- `AGENTS.md`
- `docs/planning/status/governance-document-rule-inventory.md`
- `docs/architecture/command-query-rail-governance.md`
- `docs/architecture/fowler-opportunity-planning-governance.md`
- [Workspace graph draft persistence v1](../../../../contracts/planner/workspace-graph-draft-persistence-v1.md)
- [Workspace authoring draft aggregate](../../planner/workspace-authoring-draft-aggregate.md)
- [Canonical API architecture authority](../../api/index.md)
- [TF-E2-A authoring draft hard cut implementation plan](../../../../planning/proposals/mandatory/frontend-and-ux/tf-e2-a-authoring-draft-hard-cut-implementation-plan-20260503.md)

## Public API

| API                                                       | Owner                | Behavior                                                                                                                   |
| --------------------------------------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `IWorkspaceGraphDraftAuthoringPort.readGraphDraft()`      | web composition port | Reads the protected draft envelope and preserves boundary-native outcomes.                                                 |
| `IWorkspaceGraphDraftAuthoringPort.saveGraphDraft(input)` | web composition port | Saves `WorkspaceGraphAuthoringDraft` with revision and idempotency key.                                                    |
| `CanvasAuthoringDraftRecord`                              | this component       | Canvas-owned record containing revision, saved time, and `WorkspaceGraphAuthoringDraft`.                                   |
| `CanvasAuthoringDraftReadModel`                           | this component       | Route-facing read model that keeps authoring draft, semantic graph, capability, audit, format, and revision data together. |
| `SaveCanvasDraftInput`                                    | draft repository     | Saves the aggregate with revision and idempotency identity.                                                                |
| `CanvasDraftRepository`                                   | draft persistence    | Reads protected state and confirms saved/conflicting remote revisions.                                                     |

## Invariants

When default field selection is unavailable for the proposed terminal of a
Model, Apply can still retain the staged sources, operations and requested
terminal in the existing relational authoring draft. It preserves the last
accepted semantic output. Only a terminal with initialized output fields is
eligible for semantic publication, SQL generation and execution.

### Source definitions and explicit instances

The Elements catalogue uses the existing `CreateCanvasNode` ingress for both
registered definitions and newly discovered file models. Both drag MIME types
negotiate `copy`: a canonical file-model source publishes `effectAllowed=copy`,
so the receiver must not request `move`. Click and drop reach the same guarded
admission; a drag flag or callback alone is not acceptance evidence.

```mermaid
flowchart LR
  Discovery[File model discovery] --> Copy[Copy-compatible drag]
  Registered[Registered definition] --> Copy
  Copy --> Admission[Existing CreateCanvasNode]
  Admission --> Instance[Independent instance and shared definition]
  Instance --> Reload[Persist, move and reload]
```

The model row retains its authoritative workspace file path before and after
registration. Acceptance must show a final card with its own instance identity,
the same definition reference after reload, movement of that card, and no
automatic edge, SQL copy or new project file.

A registered reusable Model definition remains projectable without a placed card
when its identity is present in the local catalogue or confirmed draft record.
Removing an ordinary occurrence updates visible `nodeIds` and persists that
change while retaining the definition for future instances. The explicit empty
draft deletion below is a different, bounded intent. An unregistered hidden model
still blocks projectability; registration does not admit a model to execution.

A registered input owns source configuration. Each explicit catalogue drop
creates a fresh input identity referencing it via `sourceDefinitionId`. The
instance persists no metadata or path override. The shared contracts resolver
supplies current configuration to Canvas and protected preview projections.
Missing, self, chained and incompatible references fail closed. Removing one
instance retains its source definition and siblings. Existing placed definitions
remain valid without migration. These semantics remain on `CreateCanvasNode`
and `SaveWorkspaceGraphDraft`, with existing permission and concurrency gates.

#### Confirmed project object removal

A card action and a project action convey different intent. Removing a card
uses the placement rules above. The project explorer now collects consent for
a specific saved definition, including an unplaced or empty draft. The
confirmation names the kind, object, owning Flow and number of incoming
connections that will be removed. It names the effect on generated warehouse
source declarations. Physical tables, connections, hand-authored dbt files,
project files and Git history have independent owners.

`RemoveCanvasNode` evaluates the selected definition on the writable,
synchronized `CanvasDraftSession`. Never infer disposal authority from an
empty SQL string, the active card, a filtered list or a display label. Resolve
the saved identity, native authority and exact project revision. Refuse an
instance, a file-owned model, an ambiguous definition, unresolved authority,
unsubmitted work or a changed principal, scope or revision. Block removal for
remaining instances, outgoing edges, semantic producer references or another
Flow's use. Show a consumer name when known. Incoming edges belong to the
consumer being removed. Preserve every producer and unrelated edge.

```mermaid
flowchart LR
  Tree[Explorer selection] --> Consent[Confirm named scope and impact]
  Consent --> Guard[Recheck revision, authority and uses]
  Guard --> Session[Project removal in the same CanvasDraftSession]
  Session --> Save[SaveWorkspaceGraphDraft]
  Save -->|Acknowledged| Replace[Update active document and selection]
  Save -->|Denied or conflicted| Preserve[Keep definitions and expose recovery]
```

Project the change through the existing definition exclusion, working set
and guarded save. Publish the result after acknowledgement. The action
shares owner, revision, receipt and operation history checks with Flow
removal. Closing a tab is still navigation. A rejected or cancelled request
must preserve the catalogue, all sibling documents and the user's edits.
The browser proof covers a protected source, a model with incoming edges,
explicit cancellation, confirmation and reload.

#### Explicit empty Model draft deletion

`RemoveCanvasNode` and `SaveWorkspaceGraphDraft` also carry the intentional
removal of one eligible empty Model draft, from its last placed card or an
accessible Explorer action when it has no card. This reuses the current
authoring session and protected save; it introduces no parallel write endpoint.

Emptiness is structural: native `pluginId=dvt`, `kind=dvt:transform` and
`role=transform`, no definition reference or path, and metadata containing only
display `typeLabel` and optionally empty `config`. Any `transformAuthoring`,
relational or SQL draft, binding, semantic or other authoring metadata preserves
the definition. Missing SQL alone is never a deletion criterion. Unknown identity
or metadata cannot be treated as evidence of emptiness. Nonempty business
descriptions, non-seed business tags and runtime metric facts also preserve the
definition. A stale or ineligible selection must report a localized rejection
and retain the item.

The command revalidates the current session and writable posture before mutation.
Other placements, relevant edges, producer references from other Substrait plans
or uses in another Canvas prevent definition removal. It targets only the
explicitly selected identity in the owning workspace/Canvas; every other empty
draft, configured Model, reusable definition and sibling Canvas remains intact.
No startup, hydration or catalogue scan purges drafts merely because they have no
SQL.

Pending `removedDefinitionIds` belong to the existing `CanvasDraftSession`.
Projection, catalogue counts, resolver inputs and the complete save payload use
the same selected-ID exclusion. No separate hidden-item store or independently
filtered Explorer list represents deletion. The confirmed baseline and revision
remain unchanged until the existing save receipt acknowledges the snapshot.

```mermaid
flowchart LR
  Intent[Explicit card or Explorer deletion] --> Guard[Current structural and reference checks]
  Guard --> Session[Same CanvasDraftSession intent]
  Session --> Projection[Catalogue, counter and resolver projection]
  Session --> Payload[Complete canonical draft without the selected definition]
  Payload --> Save[Existing guarded SaveWorkspaceGraphDraft]
  Save --> Receipt[Matching confirmed snapshot]
  Receipt --> Reload[Existing read and rehydration keep the definition absent]
```

Rapid deletions compose through the current session command owner, never a stale
rendered session. A confirmed save retires only the intents represented by that
snapshot; newer pending edits remain. Failure, conflict, denial or changed
scope/generation cannot claim persisted deletion, silently rebase the command or
apply an old intent to another session. Existing guarded recovery remains in
force. After successful save and reload, Explorer items and their counter derive
from the same confirmed aggregate and the selected empty definition stays absent.

The mounted session journey must exercise the real deletion command through its
save payload and rehydration, preserving another empty draft, a configured Model
and a sibling Canvas. It must not fabricate an independent filtered read list.
The prospective Q-only design and evidence are tracked in
[GH-3951](https://github.com/dunay2/dvt/issues/3951#issuecomment-7170273958);
this requirement does not assert acceptance of an earlier candidate.

Placement identities use the shared `@dvt/crypto` UUID primitive, not the
secure-context-only browser `crypto.randomUUID` API. The primitive requires
cryptographically secure entropy and fails explicitly when it is unavailable;
there is no timestamp or pseudo-random fallback. The existing injected identity
seam remains available for deterministic tests.

```mermaid
flowchart LR
  Definition[Source configuration] -->|drop| Instance[Independent placement]
  Instance -->|sourceDefinitionId| Definition
  Definition --> Resolver[Shared source resolver]
  Instance --> Resolver
  Resolver --> Consumers[Canvas and protected preview]
```

- `WorkspaceGraphAuthoringDraft` is the only protected save payload.
- `apps/web/src/app/ports/workspace.ts` must not export
  `WorkspaceGraphDraft`, `WorkspaceGraphDraftRecord`,
  `SaveWorkspaceGraphDraftInput`, or `SaveWorkspaceGraphDraftResult`.
- `apps/web/src/app/services/workspace/workspaceService.ts` must not re-export
  route-local draft types that were removed from the generic workspace port.
- Route-local types must not be named `WorkspaceGraphDraft`.
- Canvas save, cache, session, and working-set modules must not import
  projected draft records from the generic workspace port.
- compile-ready Substrait plans must not appear in Canvas draft persistence
  modules.
- Read success preserves capability, audit, format metadata, revision, and the
  authoring aggregate.
- Read denial, format error, unsupported schema version, idempotency mismatch,
  conflict, and not-found remain typed outcomes.
- A draft save must lock every Canvas identity in the aggregate and reject the
  complete save when any Canvas is already bound to file-backed authority.
- File-authority binding and graph-draft persistence use the same scoped
  transaction lock identity. A preflight read is advisory only; both write
  paths revalidate ownership inside their transaction.
- Zero nodes, one node, disconnected graphs, and partially connected graphs
  are valid authoring states.
- Compile validity is evaluated only after explicit preview/run selection.
- React Flow nodes and edges are projections; they are not aggregate truth and
  cannot be used as save payloads.
- Layout can project from authoring positions, but it cannot replace protected
  graph truth.

### Equivalent saved draft representations

The existing draft structural signature compares graph meaning after applying
the established native kind normalization. A saved `dvt:transform` and its
rehydrated `transform` representation are equivalent under that policy. An
omitted Canvas collection and an explicit mirror of the same active Canvas are
equivalent only when their graph and active Canvas identity agree. Preserve
sibling canvases and every real semantic, metadata or position change in the
comparison. Normalization must not discard edits or alter the saved payload.

```mermaid
flowchart LR
  Read[Authoritative saved draft] --> Normalize[Kind and equivalent active mirror]
  Normalize --> Compare[Existing baseline structural signature]
  Compare --> Same[Unchanged graph: no redundant save]
  Compare --> Changed[Real change: existing guarded save]
```

The [bounded rationale](https://github.com/dunay2/dvt/issues/3951#issuecomment-7172158910)
requires a real reopen to avoid a second save while sibling Canvas and actual
graph edits remain distinguishable. This is baseline equivalence within
`SaveWorkspaceGraphDraft`, with its existing authorization and revision guards.

### Authority-aware Model composition

Composition classifies the actual definition's authority before admitting a
gesture. A native warehouse Source may retain a descriptive YAML path together
with its validated `connectedSourceRef` and current published columns. That path
alone does not make the definition file-authoritative. Native working-copy
preparation keeps fresh local identities and shared canonical resource and
dependency references, while excluding path, copied SQL, runtime evidence and
durable destinations. The original definition remains unchanged.

An already connected physical Source has one admitted incoming dependency and
may supply zero, one or several local Reads. Adding it from the Model Explorer
reuses that exact current Input through the existing occurrence command; it does
not create another working definition or exterior edge. Each Read receives its
own opaque relation and field identities and a distinct local alias, allowing
self-joins without changing the Source. The action identifies this intent as
adding an instance rather than a working copy.

The local alias remains the occurrence title. When it differs from the canonical
physical table name, presentation may show that actual qualified name as a
separate description. Read it from the physical Read's named-table identity;
never turn a dbt reference, an opaque source-object ID or a local alias into a
physical table. Input and Output column sets belong under a localized Columns
heading and retain complete accessible labels.

Resolve the canonical physical reference and current publication independently
from the number of existing Reads. Ambiguous duplicate dependencies, unavailable
or stale bindings, denied editing and foreign scopes reject without mutation.
Keep the duplicate-physical-edge guard for actual working-copy admission. Cancel
discards only the new local occurrences; Apply and reopen retain their identities
and aliases through the existing Model draft and protected save.

```mermaid
flowchart LR
  Catalogue[Model Explorer action or scoped drop] --> Input[One current admitted physical Input]
  Input --> Reads[Independent local Read identities and aliases]
  Reads --> Session[Existing discardable Model session]
  Session --> Cancel[Cancel preserves original Source and previous Reads]
  Session --> Apply[Apply uses existing guarded save]
  Apply --> Reopen[One dependency and stable multiple occurrences]
```

The [bounded occurrence rationale](https://github.com/dunay2/dvt/issues/3951#issuecomment-7175369225)
separates this existing Input reuse from independent working-copy creation. It
adds no command, permission, cache or semantic authority.

A file-owned dbt Model keeps its actual file-model reference and publication.
Adding it as an input to a native Model uses the existing published producer
reference; it does not copy SQL or file authority into a native working copy.
Presentation must identify use of a reference and must not report it as an
independent copy. Independent copying of a file-owned Model still requires a
real new file or an admitted conversion, as described by the proposed ADR-0070.
This bounded reference composition does not rewrite that restriction.

For a file-only dbt definition discovered through the existing authenticated
project query, the Browser shares one actual discovery snapshot with Explorer
and the Model workbench. Staging does not register a definition or save. Apply
re-reads that same query and validates binding, revision, analysis, field
contract, connection, permission and cancellation before admitting the verified
reference and its instance/dependency to the private candidate. Cancel leaves
no definition or save. The [discovery rationale](https://github.com/dunay2/dvt/issues/3951#issuecomment-7172358517)
does not introduce a second query pipeline or copy SQL/file authority.

Definitions can be selected from the canonical catalogue without an existing
placed card. Resolve that exact definition and its current publication; do not
replace an unavailable reference with a guessed physical table, SQL text or
fabricated signature. Native editable receiver, scope, field/provenance,
connection, duplicate-resource and cycle checks remain mandatory. A source's
shape cannot silently change the destination or create a second project drop.

The existing Model transaction stages the accepted native copy or referenced
input. Cancel, stale source/receiver, denied authorization, validation failure
and CAS conflict leave no orphan definition or partial edge. Apply publishes
the admitted candidate through the existing protected save only once.

```mermaid
flowchart TD
  Definition[Actual catalogue definition] --> Authority{Canonical authority}
  Authority --> Native[Native Source or Model]
  Authority --> File[File-owned dbt Model]
  Native --> Copy[Validate publication and prepare native copy]
  File --> Reference[Use existing published producer reference]
  Copy --> Session[Existing receiver Model transaction]
  Reference --> Session
  Session --> Apply[Dependency guards and one protected save]
  Session --> Cancel[Discard with no orphan or partial edge]
```

The [prospective rationale and scope](https://github.com/dunay2/dvt/issues/3951#issuecomment-7171704979)
require the existing integrated Model-composition and browser journeys to cover
unplaced definitions of both shapes, correct publication after save/reload,
unchanged original authority and cancellation. Unsupported, stale, cross-scope,
duplicate-resource and cyclic candidates remain negative cases.

## Command And Query Rails

| Rail                                  | Type    | Bounded context             | DDD owner                                     | Application port                                     | Negative tests                                                                                                                                    |
| ------------------------------------- | ------- | --------------------------- | --------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GetWorkspaceGraphDraft`              | query   | Workspace authoring         | `WorkspaceGraphDraftReadResponse` read model  | `IWorkspaceGraphDraftAuthoringPort.readGraphDraft()` | unauthenticated, forbidden, not found, format error, unsupported schema                                                                           |
| `SaveWorkspaceGraphDraft`             | command | Workspace authoring         | `WorkspaceGraphAuthoringDraft` aggregate      | `SaveWorkspaceGraphDraftUseCase.execute()`           | rate limited, read-only, forbidden, stale revision, idempotency mismatch, unsupported schema, file-authority conflict, concurrent authority claim |
| `ApplyWorkspaceGraphAuthoringCommand` | command | Canvas authoring            | `WorkspaceGraphAuthoringCommand` value object | Canvas authoring application service                 | duplicate node id, missing node ref, invalid edge ref, non-writable posture                                                                       |
| `ProjectCanvasAuthoringViewportGraph` | query   | Canvas presentation         | `CanvasViewportGraphModel` projection         | Canvas viewport mapper                               | projection cannot mutate draft, missing semantic node fails closed                                                                                |
| `ProjectSelectedExecutableSubgraph`   | query   | Planner execution selection | `ExecutableSubgraph` read model               | planner preview/run boundary                         | loose unselected nodes do not block selected executable closure                                                                                   |

No implementation for `TF-E2-A` may add a UI action, service method, route
helper, Cypress workflow, or architecture test outside these rails without
updating this component and the implementation plan first.

Node duplication remains an `add_node` operation under
`ApplyWorkspaceGraphAuthoringCommand`, gated by writable draft posture. When the
node carries a canonical Substrait document, the copied semantic objects receive
fresh RelationIds and FieldIds through the shared contracts allocator. Every
internal relation, source-field and parent-field reference is remapped together.
The semantic plan and physical provenance remain equivalent; the original node
and its identities remain unchanged. Negative tests retain missing-source,
read-only and duplicate-node admission rejection through the same aggregate.

## Current Boundary

```mermaid
flowchart LR
  Read[GetWorkspaceGraphDraft] --> Model[CanvasAuthoringDraftReadModel]
  Model --> Aggregate[WorkspaceGraphAuthoringDraft]
  Commands[WorkspaceGraphAuthoringCommand] --> Aggregate
  Aggregate --> Save[SaveWorkspaceGraphDraft]
  Aggregate --> Viewport[React Flow projection]
  Save --> Flush[Exact acknowledged draft]
  Flush --> Preview[PreviewPlan coordinator]
  Permission[Actual Run permission] --> Admission[Typed Run admission]
  Save --> Barrier[Saving or unavailable barrier]
  Barrier --> Admission
  Preview --> Attempt[Outcome and attempted draft signature]
  Attempt --> Readiness[ObservePlanRunReadiness]
  Admission --> Readiness
  Readiness --> Presentation[Shared blocker messages and labels]
```

The Preview application command owns validation and the pre-submit flush. Its
React adapter handles cache invalidation, feedback and modal presentation. The
attempt stores outcome and draft signature together; editing expires its visible
diagnostic synchronously without discarding the stale-plan identity guard.

### Preview Receipts Preserve Confirmed Effects

`CanvasPlanActionResult` carries readonly `writtenArtifactPaths` for both success
and failure. Only paths acknowledged by the existing atomic graph-derived dbt
publication command enter that receipt. Later compilation rejection, compilation
exceptions or Preview exceptions do not erase those effects or imply rollback.
Failures before publication acknowledgement carry an empty effect list; planned
paths and unknown outcomes are not reported as confirmed writes.

The Preview command owns the per-attempt effect accumulator and receipt. Its
existing React adapter invalidates the affected workspace file tree, artifacts
and exact file-content keys before presenting either success or failure. A failed
attempt retains its failure message and cannot install a successful Preview,
open its success modal or start Run merely because publication succeeded. This
uses the existing `PreviewPlan` command and compilation/query ports; it does not
introduce a parallel command, compensating deletion or cross-service transaction.

### Preview Strategy Capabilities

`CanvasPlanExecution` reuses the registered strategy discriminator. Only
`planner_generic_preview` requires the workspace-file query, artifact publication
command and model compilation query. Protected DVT and authoritative project-file
Preview retain their existing strategy shape without those adapters. Unavailable
and null strategies retain their existing fail-closed result.

The React handler binds these capabilities at its composition boundary and passes
one execution value to the existing command. Shared permission, draft flush,
selection and confirmed-effect receipt handling stay in `PreviewPlan`. The command
consumes only `previewPlan` from the plan port and the two session methods it uses;
it does not require plan import or session subscription capabilities.

### Readiness Evaluation And Presentation

`ObservePlanRunReadiness` evaluates identity and blockers without an application
language or copy lookup. It owns one persisted-record/identity evaluation and
returns either an admitted plan/PlanRef target or blocked reasons without a
target. Actual permission, draft barriers, execution capability and current
Preview/graph evidence are its inputs. Future-only backpressure and degraded
adapter slots are not current readiness facts and must not be exposed without a
real governed producer.

Current blockers are `plan_integrity`, `capability_mismatch`,
`authorization_denied`, `draft_saving` and `draft_unavailable`. The first reason
from current admission/capability takes precedence; cause-specific graph and
Preview evidence remains available for each affected problem row.

`evaluateCanvasExecutionGraph` resolves the existing strategy fallback and graph
projection once for the exact graph, selection and workspace identity. The React
boundary memoizes those graph facts; plan, language and modal changes do not
recompute them. The admitted protected or dbt projection owns execution eligibility
and the successful semantic draft signature. An absent or rejected projection, or
missing graph authority, has no usable signature (`null`), so a previously
attempted Preview becomes stale.
Readiness retains the current projection failure without a second structural
validator, fallback signature algorithm or unused validation presentation DTO.
Preview reevaluates after draft flush
because it may receive a genuinely changed authoritative snapshot.

For a graph-authored dbt Preview, the existing workspace-artifact projection owns
the content identity: source table/schema, projected columns and materialization
are included through the exact SQL/YAML artifacts in the existing execution-intent
signature. The projection returns those same artifacts and model selectors to the
Preview command; publication does not render them again. Artifact projection
failure leaves no executable graph identity. File-authoritative dbt Preview passes
an explicit absent artifact set because its existing revision/provenance owns
content identity; protected DVT keeps its own projection identity.

The dbt plugin's import-free `normalizeDbtIdentifier` policy in
`plugins/dbt/dbtIdentifier.ts` owns identifier spelling for authoring metadata,
model artifacts, planner selectors, test artifacts and Code file scope. It trims
optional input, separates camel-case boundaries, replaces runs outside ASCII
letters/digits with underscores, removes boundary underscores and lowercases.
An empty normalized value returns the caller's fallback unchanged. Each consumer
imports the policy directly; neither a second normalizer nor a Canvas re-export
owns this behavior. The DVT normalizer currently produces the same spelling but
belongs to PostgreSQL/native authoring and retains its own reason to change;
template naming follows a different policy. Those domains are not generalized
by this extraction. This pure calculation performs no workspace read or write.

`createDbtModelArtifactProjector` owns one synchronous graph evaluation. The
workspace artifact builder creates it once for the selected models and reuses
completed canonical model artifacts when projecting their dependents. Reuse is
private to that evaluation and keyed by the canonical node object; no result
survives into a later graph snapshot. Only successful projections are retained.
Cycle checks and rejected projections keep their current ancestry and diagnostics.
An Inspector authoring override or a model object outside the snapshot starts an
isolated evaluation, so neither a previous canonical success nor an earlier edit
can hide a cycle or change the canonical result. All consumers use this factory;
there is no second one-shot
projection API. The graph, metadata and generated artifact remain the authorities;
memoization introduces no independent admission rule.

```mermaid
flowchart LR
  Workspace["Workspace artifacts"] --> Evaluation["Evaluation: nodes + edges"]
  Evaluation --> Query["Project requested model"]
  Query --> Complete{"Completed canonical artifact?"}
  Complete -->|yes| Reuse["Reuse complete artifact"]
  Complete -->|no| Project["Project with current ancestry"]
  Project -->|success| Memo["Evaluation-local results"]
  Project -->|failure| Reject["Original rejection; no memo"]
  Override["Inspector authoring override"] --> Isolated["Independent evaluation"]
  Isolated --> Project
```

`deriveCanvasExecutionState` associates current Preview evidence with that graph
identity and delegates readiness to the shared policy. `StartRun` reevaluates the
current readiness query when invoked and consumes only its admitted target. It
does not trust a cached toolbar boolean or choose messages/modal recovery. The
existing protected backend continues to validate scope and authorization.

`canvasReadinessPresentation` maps those facts to the existing readiness consumer
DTO, shared blocker labels/messages, localized diagnostics and typed Run
rejections. Projection failures have named causes; original lower-level
diagnostic strings remain unparsed evidence. The hook composes policy and
presentation explicitly. The presenter cannot change Preview/Run decisions or
mutate the evaluation. Dependency-cruiser forbids the graph, projection and
evaluation modules from importing presentation, copy or locale dependencies,
including type-only imports; the Run command also remains separate from copy and
presentation. The presenter remains separated from commands and transports.

The operational registrar preserves the complete readiness DTO, including
diagnostic, and observes semantic diagnostic changes in its memoization keys.
Consumers use `planRunReadiness.summary` as the single summary source. The
standalone readiness panel has no product consumer and is retired together with
its test, source bindings and obsolete documentary claims.

```mermaid
flowchart LR
  Inputs[Graph / selection / workspace] --> Graph[One graph evaluation]
  Graph --> Policy[ObservePlanRunReadiness]
  Current[Current admission / plan / Preview] --> Policy
  Policy --> Target[Admitted target or typed blocked reasons]
  Target --> Presentation[Readiness presentation]
  Presentation --> Drawer[Complete diagnostic-preserving Operations DTO]
  Run[Run intent] --> Reevaluate[Reevaluate current readiness]
  Graph --> Reevaluate
  Current --> Reevaluate
  Reevaluate --> Command[Submit admitted target through StartRun]
```

## Transitions

```mermaid
stateDiagram-v2
  [*] --> NoRecord
  NoRecord --> EmptyAuthoringDraft: create_canvas
  EmptyAuthoringDraft --> AuthoringDraft: add_node
  AuthoringDraft --> AuthoringDraft: update_node / move_node
  AuthoringDraft --> AuthoringDraft: connect_nodes / disconnect_nodes
  AuthoringDraft --> SaveAttempt: save revision + idempotency key
  SaveAttempt --> Saved: saved
  SaveAttempt --> Conflict: stale revision
  SaveAttempt --> Denied: read_only or forbidden
  SaveAttempt --> Rejected: unsupported schema or idempotency mismatch
  AuthoringDraft --> PreviewSelection: user requests preview/run
  PreviewSelection --> CompileReady: selected executable subgraph is valid
  PreviewSelection --> CompileRejected: selected closure is not executable
```

## Consumers

- `apps/web/src/app/ports/workspaceGraphDraftAuthoring.ts`
- `apps/web/src/app/services/workspace/workspaceGraphDraftAuthoring.api.ts`
- `apps/web/src/app/services/workspace/workspaceGraphDraftAuthoring.mock.ts`
- `apps/web/src/app/views/canvas/canvasActiveGraphStrategy.test.ts`
- `apps/web/src/app/views/canvas/canvasAuthoringGraphProjection.ts`
- `apps/web/src/app/views/canvas/canvasAuthoringProjection.architecture.test.ts`
- `apps/web/src/app/views/canvas/canvasCenterSurface.types.ts`
- `apps/web/src/app/views/canvas/canvasCreateCanvasDocumentCommand.test.ts`
- `apps/web/src/app/views/canvas/canvasCreateCanvasDocumentCommandPolicy.ts`
- `apps/web/src/app/views/canvas/canvasCreateCanvasDocumentSaveResult.ts`
- `apps/web/src/app/views/canvas/canvasDraftAuthoringComponent.architecture.test.ts`
- `apps/web/src/app/views/canvas/canvasDraftSaveExecution.ts`
- `apps/web/src/app/views/canvas/canvasDraftAutosaveScheduling.ts`
- `apps/web/src/app/views/canvas/canvasDraftLifecycleSnapshot.ts`
- `apps/web/src/app/views/canvas/canvasDraftLocalNodeCatalog.ts`
- `apps/web/src/app/views/canvas/canvasDraftReadModel.ts`
- `apps/web/src/app/views/canvas/canvasDraftRepository.ts`
- `apps/web/src/app/views/canvas/canvasDraftAuthoring.ts`
- `apps/web/src/app/views/canvas/canvasDraftQueryCache.ts`
- `apps/web/src/app/views/canvas/canvasDraftSession.ts`
- `apps/web/src/app/views/canvas/canvasDraftSession.types.ts`
- `apps/web/src/app/views/canvas/canvasDraftSessionBaseline.ts`
- `apps/web/src/app/views/canvas/canvasDraftSessionMachine.ts`
- `apps/web/src/app/views/canvas/canvasDraftStructuralSignature.ts`
- `apps/web/src/app/views/canvas/canvasDraftSessionWorkingSet.ts`
- `apps/web/src/app/views/canvas/canvasHostCycleState.ts`
- `apps/web/src/app/views/canvas/useCanvasController.ts`
- `apps/web/src/app/views/canvas/useCanvasAuthoringProjection.architecture.test.ts`
- `apps/web/src/app/views/canvas/useCanvasAuthoringProjection.ts`
- `apps/web/src/app/views/canvas/useCanvasDraftAutosave.ts`
- `apps/web/src/app/views/canvas/useCanvasDraftBaseline.ts`
- `apps/web/src/app/views/canvas/useCanvasDraftBootstrapSync.ts`
- `apps/web/src/app/views/canvas/useCanvasDraftBootstrapping.ts`
- `apps/web/src/app/views/canvas/useCanvasDraftCanonicalReconcile.ts`
- `apps/web/src/app/views/canvas/useCanvasDraftInitialBootstrap.ts`
- `apps/web/src/app/views/canvas/useCanvasDraftLifecycle.ts`
- `apps/web/src/app/views/canvas/useCanvasDraftMissingRemoteSync.ts`
- `apps/web/src/app/views/canvas/useCanvasDraftPersistence.ts`
- `apps/web/src/app/views/canvas/useCanvasDraftRecoveryActions.ts`
- `apps/web/src/app/views/canvas/useCanvasDraftReloadHydration.ts`
- `apps/web/src/app/views/canvas/useCanvasExecutionActions.ts`
- `apps/web/src/app/views/canvas/canvasDraftRecoveryBoundary.architecture.test.ts`

## Architecture Guard Requirements

The implementation must add or update a semantic architecture test that proves:

- `apps/web/src/app/ports/workspace.ts` no longer exports route-local draft
  types;
- `apps/web/src/app/services/workspace/workspaceService.ts` no longer
  re-exports route-local draft types;
- active Canvas draft save inputs do not import `WorkspaceGraphDraft` from
  `apps/web/src/app/ports/workspace.ts`;
- Canvas route modules do not import `WorkspaceGraphDraft` or
  `WorkspaceGraphDraftRecord` from
  `apps/web/src/app/ports/workspace.ts`;
- `canvasDraftRepository.ts` saves `WorkspaceGraphAuthoringDraft` directly;
- `canvasDraftAuthoring.ts` does not compile or validate execution plans;
- DVT compile projection consumes the canonical Substrait authority;
- the component guide, Planning DB architecture record, and GitHub issue all
  name the same command/query rails without duplicating task lifecycle.

## Extension Rules

- Add authoring fields to
  `packages/@dvt/contracts/src/contracts/planner/WorkspaceGraphAuthoringDraft.v1.ts`
  before adding route-local fields.
- Keep transport-only outcomes in the authoring port.
- Keep UI projections in Canvas presentation modules under Canvas-owned names.
- Keep compile projection at the canonical Substrait boundary.
- Delete route-local draft types instead of adding compatibility aliases.
- Do not add compatibility paths accepting compile artifacts,
  `WorkspaceGraphDraft`, projected records, React Flow nodes, or canonical graph
  side channels as protected draft save payload.

<a id="section-canvas-draft-session-component"></a>

## Canvas Draft Session Component

### Purpose

Define the local component model for Canvas draft-session state in `apps/web`.

This page is intentionally narrower than the broader Canvas architecture reviews.
It explains:

- what `canvasDraftSession` is
- which files make up the component
- how the files relate to each other
- which API is public to the rest of the Canvas slice
- which invariants and transitions the component owns

### Governing Sources

- [Canvas Controller Current To Target Architecture](canvas-authoring-runtime-component.md#section-canvas-controller-current-to-target-architecture)
- [Canvas Component Map And Modernization Review](graph-frontend-architecture.md#section-canvas-component-map-and-modernization-review)
- [Graph Sequences And State Machines](graph-frontend-architecture.md#section-graph-sequences-and-state-machines)
- [canvasDraftSession.ts](../../../../../../apps/web/src/app/views/canvas/canvasDraftSession.ts)
- [canvasDraftSession.types.ts](../../../../../../apps/web/src/app/views/canvas/canvasDraftSession.types.ts)
- [canvasDraftSessionMachine.ts](../../../../../../apps/web/src/app/views/canvas/canvasDraftSessionMachine.ts)
- [canvasDraftSessionBaseline.ts](../../../../../../apps/web/src/app/views/canvas/canvasDraftSessionBaseline.ts)
- [canvasDraftSessionWorkingSet.ts](../../../../../../apps/web/src/app/views/canvas/canvasDraftSessionWorkingSet.ts)
- [canvasDraftSession.test.ts](../../../../../../apps/web/src/app/views/canvas/canvasDraftSession.test.ts)
- [canvasDraftSession.architecture.test.ts](../../../../../../apps/web/src/app/views/canvas/canvasDraftSession.architecture.test.ts)

### Component Reading Rule

Read the component in this order:

1. `canvasDraftSession.ts`
   the public API entrypoint for the component
2. `canvasDraftSession.types.ts`
   the aggregate vocabulary
3. `canvasDraftSessionMachine.ts`
   the sync-state transitions and baseline replacement rules
4. `canvasDraftSessionBaseline.ts`
   deterministic baseline serialization and baseline creation
5. `canvasDraftSessionWorkingSet.ts`
   visible-node, visible-edge, and pending-explicit-node policy

If a change does not fit one of those concerns, it probably belongs in another
Canvas seam instead of this component.

### Why This Component Exists

`CanvasDraftSession` is the authoritative route-local draft aggregate for Canvas
authoring. It is the local truth for:

- sync posture
- remote draft baseline
- visible working-set scope
- pending explicit-node admission
- draft revision tracking

It is not responsible for:

- React Flow event translation
- transport or repository calls
- route wiring
- shell startup publication
- render projection

### Public API

The public entrypoint is `canvasDraftSession`.

It is a namespaced API, not a loose set of top-level helper exports. The
component is read through three explicit sub-surfaces:

- `canvasDraftSession.baseline`
  deterministic draft serialization and baseline creation
- `canvasDraftSession.machine`
  aggregate state transitions
- `canvasDraftSession.workingSet`
  aggregate working-set mutation and reconcile policy

This is a hard-cut shape. New call sites should use the namespaced API instead
of reintroducing flat helper imports.

### File Responsibilities

<!-- markdownlint-disable MD060 -->

| File                              | Owned concern                                                       | Public to other modules |
| --------------------------------- | ------------------------------------------------------------------- | ----------------------- |
| `canvasDraftSession.ts`           | component entrypoint and namespaced API export                      | yes                     |
| `canvasDraftSession.types.ts`     | aggregate types and transition argument vocabulary                  | yes                     |
| `canvasDraftSessionBaseline.ts`   | deterministic baseline serialization and baseline creation          | baseline API only       |
| `canvasDraftSessionMachine.ts`    | sync-state transitions over the aggregate                           | machine API only        |
| `canvasDraftSessionWorkingSet.ts` | visible scope mutation, reconcile, and pending explicit-node policy | working-set API only    |

<!-- markdownlint-enable MD060 -->

### Topology

```mermaid
flowchart LR
  Runtime["Canvas lifecycle / persistence seams"] --> API["canvasDraftSession"]
  API --> Baseline["baseline\nserialize + create"]
  API --> Machine["machine\nbootstrap/save/conflict/reload"]
  API --> WorkingSet["workingSet\nreconcile/add/remove/replace"]
  Machine --> Baseline
```

### Transition Model

```mermaid
stateDiagram-v2
  [*] --> bootstrapping
  bootstrapping --> editing: machine.bootstrap
  editing --> saving: machine.markSaving
  saving --> editing: machine.applySaveSuccess
  saving --> conflict: machine.applyConflict
  editing --> missing_remote: machine.markRemoteDraftMissing
  conflict --> editing: machine.reloadFromRemote
  missing_remote --> editing: machine.reloadFromRemote
```

### Working-Set Policy Model

```mermaid
flowchart TD
  Snapshot["Canonical snapshot"] --> Reconcile["workingSet.reconcileSnapshot"]
  Session["CanvasDraftSession"] --> Reconcile
  Reconcile --> Updated["Updated workingSet"]
  Import["Explicit node ids"] --> Queue["workingSet.queueExplicitNodeIds"]
  Queue --> Updated
  Gesture["Canvas gesture"] --> Mutation["workingSet.add/remove/replace"]
  Mutation --> Updated
```

### Invariants

- `CanvasDraftSession` remains the authoritative route-local draft aggregate.
- Baseline serialization is deterministic for the same draft payload.
- Working-set mutation does not own transport concerns.
- Sync-state transitions do not own React Flow adapter semantics.
- `missing_remote` may only leave fail-closed posture through authoritative
  remote reload; route-local projection must not reopen editing.
- The public API stays namespaced under `canvasDraftSession`; no parallel flat
  helper API should be reintroduced.

### Consumer Rules

- Runtime and lifecycle seams may call `canvasDraftSession.machine`.
- Authoring command seams may call `canvasDraftSession.workingSet`.
- Payload projection and save-signature logic may call
  `canvasDraftSession.baseline`.
- Consumers should not reach into subordinate files directly unless they are the
  component owner and are changing the component itself.

### Drift To Watch

- if `machine` starts accumulating serialization or payload shaping concerns,
  that logic should move back into `baseline` or another narrower seam
- if `workingSet` starts owning UI fallout, selection, or inspector policy, the
  command seam is regressing
- if `canvasDraftSession.ts` becomes a passive re-export barrel again, the
  component loses semantic entrypoint value

> Section status: Active. Owner: Frontend / Architecture. Colocation does not merge component responsibilities.

## Reviewing a native Git revision (#4378, #4507)

Models and Flows share the protected [Git history](../code-workbench-workspace-files-component.md)
queries. A model or project goes through the guarded ImportProjectSnapshot
adapter. A model replacement changes its definition and incoming edges,
preserving outgoing consumers and current positions.

A Flow revision contains a single complete authoring workspace. Its optional
document layout records an explicitly saved camera, card disclosure and
display options. These fields are presentation data. They cannot change
admission, compilation or execution. The active document and its workspace
must agree. Node positions have a single owner in the workspace.

Opening a Flow revision displays the saved graph read-only. Exiting leaves
the live working set untouched. Explicit confirmation reuses the project
canvas lifecycle and SaveWorkspaceGraphDraft with the reviewed base revision.
Replace only the selected document and its active mirror when applicable.
Preserve the other documents. Reject a change of identity or authority, an
unconfirmed local draft and a replacement that would strand another Flow.
The new graph and layout take effect only after a successful save. Selecting
the Flow again loads the saved layout. A Git commit is a separate user choice.

## Feedback from a draft save and dbt graph read (#3773)

The shared API client classifies transport and response failures. The
workspace adapter still decodes the protected graph envelopes, including
denied, conflict and schema outcomes. A success response has to pass the
draft parser and the canonical read-back. The dbt adapter reads JSON through
the same client and checks the projection schema, Canvas identity and project
root before publishing data.

A failed save can report authentication, permission, conflict, unavailable
service, lost transport, unreadable response or a generic failure. Only the
stable reason crosses into the attempt's completion and visible status.
Render localized recovery guidance from that reason. Never display arbitrary
exception messages, bodies, SQL, tokens or endpoints. A late failure cannot
replace a newer draft, receipt or reason. Recovery keeps the working set
and editor focus. The same failed signature remains held until the user
changes it. A Preview waiting on the save uses its completion without
sending a second request.

Once read-back confirms the revision, a failed workspace file refetch
belongs to the file query in Code. It cannot revoke that receipt or
schedule a second save. A failed dbt projection remains an error in the
route and the center panel, with the same localized explanation in both.
