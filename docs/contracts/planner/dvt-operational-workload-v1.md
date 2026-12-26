---
title: DVT Operational Workload v1
status: Approved
owner: API / Contracts / PostgreSQL Projection / Runtime
last_reviewed: 2026-12-23
---

# DVT Operational Workload v1

## Admitted extension: one explicit PostgreSQL Sink

Authoring persistence and operational admission are separate. Native disposition
changes can be saved even when the selected Run profile cannot execute them. A
terminal table requires an explicit result target; terminal view execution and
an ephemeral result without a Sink remain outside this profile. Rejections must
distinguish an unsupported disposition, an absent required Sink, an incompatible
Transform disposition before a Sink, and conflicting publication intent. They
do not imply that the draft save failed or that authorization was denied.

Issue #3115 admits a second Run shape through the same V1 and existing rails.
The following extension is the implementation contract; acceptance evidence is
recorded on that issue, not inferred from this declaration.

The existing terminal Transform `table` output and empty publication boundaries
remain valid. The new shape has a `transform-result` output with `ephemeral`
disposition, no target or publication policy on that output, and exactly one
`sink` publication boundary. That boundary identifies its Sink node, its input
Transform node, an explicit PostgreSQL connection/schema/relation target, and
`postgres-stable-table-publication.v1`. Both node identities belong to the exact
selected graph; the input equals the semantic Transform and differs from the
Sink. The Sink edge is included in the graph identity and profile cardinality.

```mermaid
flowchart LR
  Sources[Authorized Sources] --> Transform[Canonical Transform: ephemeral]
  Transform --> Sink[Explicit Sink: table / replace]
  Sink --> Workload[One immutable publication workload]
  Transform --> Workload
  Workload --> Context[Existing StartRun context]
  Context --> Publisher[Existing ADR-0066 publisher]
  Publisher --> Evidence[Atomic target rows and token; step evidence]
```

The workload step identifies the Sink, while the semantic result identifies the
Transform. The entire workload hash binds both, so changing a destination or
publication boundary changes the immutable plan identity. Runtime selects the
publication target using one shared contract policy, not array position or a
fallback Transform target. There is no extra Transform activity or durable
intermediate table; the publisher retains its existing temporary candidate.

Completed PostgreSQL evidence retains the selected publication identity in
required `publication.nodeId`: the Sink ID for explicit publication, or the
terminal Transform ID for its own table result. GetRunStatus and its Web decoder
preserve that identity. Canvas attributes a completed publication to a Sink only
when its graph ID and explicit connection, schema and relation match the evidence.
Names, relation suffixes and legacy materialization without a node identity do
not establish ownership. Missing identity is rejected under the coordinated
development hard cut; no historical evidence is rewritten or guessed.

Authoring explicitly selects `materialized: ephemeral` on the Transform without
`resultTarget`. The Sink confirms `connectionRef` and supplies `schema`, `table`,
`materialization: table`, and `writeMode: replace`. Its connection must equal the
protected Source connection and remains subject to existing scoped catalog and
credential admission. A displayed inherited connection is not confirmation.
The existing persisted kind `sink` and Canvas-qualified kind `dvt:sink` identify
the same DVT output. One contract-owned kind catalog governs protected selection,
metadata validation and SQL field-budget projection; neither spelling bypasses
field validation or changes the required `dvt` plugin and `output` role.

Properties and the model-card menu use the same explicit disposition transition.
Selecting `ephemeral` removes the terminal Transform target atomically; selecting
`table` later does not resurrect it. This is an authoring intent, not a repair on
read: imported or persisted ephemeral-plus-target combinations still reject.

Reject table-plus-Sink, ephemeral Run without Sink, multiple Sinks, missing or
extra effective dependencies, non-terminal Sink, unsupported write modes,
mixed connections and stale identities before dispatch. Unsupported selections
must not silently drop a publication or revert to a terminal Transform workload.
Shared publication-intent validation runs before publishing the derived SQL
artifact as well as before lowering. Configured publication also requires a
canonical output-schema fingerprint before artifact storage. Unsupported or
unresolved output types reject without publishing SQL; repeating Preview does
not resolve an unsupported type. Unconfigured row sampling may still project
these outputs without inventing a publication fingerprint. PreviewPlan does not publish rows, and
Transform row sampling does not change authored disposition or destination.

Compatibility is an additive bounded V1 case, not a parallel V2 or migration.
Producer and consumer deployment must be coordinated: an old worker rejects the
new shape. The approved development cutover does not preserve old histories or
authorize unattended deletion. General ephemeral Run, view/incremental execution,
multiple publications inside one workload and cross-connection transfer remain outside this profile.

## One contract, explicit intent

[Issue #2524](https://github.com/dunay2/dvt/issues/2524) owns lowering one exact,
protected terminal Transform closure into one Planner workload. The only admitted
format is `dvt-operational-workload.v1`. Required `executionIntent` distinguishes
`preview` from `run`; versions do not encode product intent.

`PreviewPlan`, `CompilePlan` and `StartRun` remain the existing rails. The workload
value object owns immutable execution facts; PostgreSQL projection owns SQL and
the output-schema fingerprint. The existing PostgreSQL plugin owns provider effects.

```mermaid
flowchart LR
  Draft[Protected graph and semantic revision] --> V1[One strict V1 workload]
  V1 --> Preview[preview: ephemeral output]
  V1 --> Run[run: one exact publication and schema digest]
  Run --> Plan[Persisted PlanRef]
  Plan --> Start[StartRun and existing PostgreSQL plugin]
```

## Admission

Both intents bind the exact authorized scope, selected graph, semantic hash,
SQL artifact, projection profile/tool and PostgreSQL connection. The output must
identify the single semantic Transform in the graph. Duplicate identities,
stale hashes and unknown members reject.

| Intent    | Output                                                        | Additional required facts                                                                                                                     | Executor admission                                          |
| --------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `preview` | `ephemeral-preview` and exact node ID                         | None; durable-output members reject                                                                                                           | Rejected before context reads or provider effects           |
| `run`     | `transform-result`, exact node ID and `table` disposition     | Explicit `DvtTransformResultTargetV1`, output-schema digest, stable-table publication policy and empty publication boundaries                 | Existing scope, connection, artifact and publication checks |
| `run`     | `transform-result`, exact node ID and `ephemeral` disposition | No output target; exactly one explicit Sink boundary with the same-connection PostgreSQL target, stable-table policy and output-schema digest | The same scope, connection, artifact and publication checks |

The Run target connection must equal the workload connection. Missing targets,
non-PostgreSQL providers, unsupported dispositions, ambiguous publication
boundaries and missing schema digests reject without Preview fallback.

Physical dependencies and logical Read occurrences are distinct. A JOIN can read
one connected Source repeatedly while retaining one physical graph dependency.
Project, JOIN and Set semantic cardinality checks exclude the single optional
Sink node and its incoming edge; they do not count a Sink as a Read occurrence.

### Protected closure checks

The [projection matrix](https://github.com/dunay2/dvt/issues/2524#issuecomment-8096953266)
tests one output, multi-input expressions, a chain of operators in a single
semantic authority, fan-out, execution gates and explicit rejection. The
authorized graph supplies effective edges before projection. Closing a
required edge rejects the selection before a plan can be stored. Reopening
the same edge on the same revision restores the exact node and edge sets,
semantic hashes, source bindings, SQL references and plan identity.
Reordering the selected roots does not change those facts.

Several independently executable branches still need one common PostgreSQL
connection and distinct physical targets. A missing input, unsupported
authority, mixed connection or unrepresented node or edge rejects the
selection as a whole. A chain of native operators inside a single Transform
does not create intermediate workloads.

### Optional publication stages

[Flow D3](https://github.com/dunay2/dvt/issues/4363#issuecomment-8105461983) adds `publicationStages`
to the saved Flow. The ordered, nonempty groups contain at most three distinct
visible DVT publication IDs in total. A single group has no ordering effect.
Unassigned publications keep their own dependencies. Later groups require all
earlier groups. The effective prerequisites are the union of the stage order
and `publicationRequirements`. Removing the order preserves mandatory rules.

The editor shows the effective prerequisites in plan review. PreviewPlan and
StartRun independently resolve the union from the authorized revision. The
existing step and binding contracts carry the resulting IDs. The compiler
checks cycles against physical inputs and the worker waits for confirmation.
The stage order creates no physical reads. Removing a predecessor of a
surviving publication is blocked. Deleting a consumer removes its assignment
and empty stages.

### Mandatory publication prerequisites

[Flow D1](https://github.com/dunay2/dvt/issues/4363#issuecomment-8099724509)
adds a prerequisite between two visible PostgreSQL publications in the same
saved Flow. The canvas document owns `publicationRequirements`. Each entry
identifies the consumer publication and its required predecessors. A
publication ID refers to the published result or explicit Sink, including an
instance ID where applicable. These are execution constraints, independent
of layout, input edges and optional stage ordering.

```mermaid
flowchart LR
   Draft[Authorized revision] --> Review[PreviewPlan]
   Review --> Steps[Required publications and physical inputs]
   Steps --> Plan[CompilePlan]
   Plan --> Start[StartRun rechecks the saved requirements]
   Start --> First[Confirm predecessor]
   First --> Second[Publish dependent result]
```

The authorized selection must contain all prerequisites of every selected
publication. Missing prerequisites reject the entire selection before SQL
projection. The Run workload carries its own `requiredPublications` when an
explicit prerequisite exists. These identities enter the workload digest and
the plan. The planner orders the union of physical predecessors and mandatory
predecessors and rejects cycles. Each publication retains its own SQL, target
and schema identity. The three-output limit applies to the complete selection.

StartRun validates the step order and compares the explicit requirements to
the saved revision before credential lookup, including when a physical input
would yield the same dependency. The activity verifies the exact dependency
set against the bound siblings. Only physical inputs supply source publication
tokens to PostgreSQL. A mandatory predecessor must succeed, even when its
table is never read by the consumer. A failed layer blocks subsequent layers.
The draft command removes a rule with its consumer. Removing a prerequisite
of a surviving publication is rejected before the visible graph changes.
The keyboard adapter admits the complete React Flow deletion before either
edge or node removal callbacks. A rejection leaves the whole selection intact.
A batch may remove the consumer and its predecessor together. Saved
definition removal counts a prerequisite as a use of the definition.
This slice does not introduce failure routing, stage authoring or a separate
policy store.

## Stable plan versus attempt

### Ownership boundary

The workload's shared graph, scope and semantic identity checks do not select a
database or depend on DBT. PostgreSQL owns its projection profiles, SQL artifact
constraints, graph cardinality and stable-table publication fields. The V1
composition admits that implementation explicitly; it does not accept an unknown
provider merely because its common envelope is valid.

StartRun coordinates application-owned execution-context preparers. DBT owns
bundle/target preparation; PostgreSQL owns connection/publication preparation.
The existing composition root supplies the implementations. The coordinator owns
caller-reference rejection, one immutable context write and dispatch, not either
provider's rules. Its admitted PlanRef and authorized scope remain authoritative.
No new command, provider registry, wire version or DuckDB executor is introduced.

The plan contains the target, SQL artifact, expected ordered PostgreSQL schema
digest and publication policy. Attempt-specific publication tokens and predecessor
observations belong to the existing StartRun binding, not the stable plan.
Previewing a configured Run plan never executes SQL or publishes the result.
Publication remains governed by [ADR-0066](../../adr/ADR-0066-postgresql-stable-table-publication.md).

### Projecting more than one selected root

PreviewPlan uses the saved active Flow once. The existing Planner resolves the
whole executable selection and each requested upstream branch against this
same revision, including instance overrides and active execution gates. The
union of branch node IDs and edge IDs must match the admitted graph. The set
of publication IDs must match the requested roots exactly. Order the roots
by the canonical graph ID comparator before projection.

One root still describes one addressable result, regardless of the number of
operands of its JOIN or Set. Several roots must each produce a Run workload
with a distinct destination and a single common PostgreSQL connection. An
unrepresentable branch, mixed provider or repeated target rejects the set.
Each projection retains its SQL artifact, semantic digest and exact input
closure. The [publication topology](https://github.com/dunay2/dvt/issues/4357#issuecomment-8095343348)
uses the [shared physical identity](https://github.com/dunay2/dvt/issues/4357#issuecomment-8095525558).
For each source matching a physical target in the authorized Flow, the
selection must include its producer. An in-place replacement uses its
own predecessor check. Repeated reads of a sibling yield one dependency.

The planner receives a single generic graph containing the physical and
mandatory dependencies and owns ordering. A cycle rejects the plan. StartRun
compares every step with their union, rejects missing, additional or repeated
edges and verifies the current draft before credentials.
Unrelated ordinary sources keep their independent treatment.

### PostgreSQL Run publication set

For #3207 a Run admits one to three PostgreSQL publications on a
single authorized connection. Each step remains a V1 workload for one result,
including a JOIN or a Sink. The explicit roots must match the published node IDs
exactly. Scope, active canvas, saved revision, connection and unique physical
targets are checked for the complete set before dispatch. PostgreSQL identifiers
are quoted and limited to 63 UTF-8 bytes. Physical identity is the tuple of
schema and relation within that connection.

The [reviewed policy](https://github.com/dunay2/dvt/issues/3207#issuecomment-8000512371)
is required in a protected Flow Preview. Supply `concurrency` as the canonical
`sequential` policy or `bounded` with an integer `maxParallel` between two and
the number of requested roots. The protected request rejects missing policies,
unbounded admission, extra fields and an excess over the selection. External
graph requests reject this field. `PreviewPlan` forwards the policy to the
existing planner after authorized closure resolution. Each step carries the
same `concurrency.maxInFlight`. #2819 enforces that limit per Run. #2663 owns
the worker process capacity. StartRun uses the stored plan reference and the
exact step set. Changing the limit requires a fresh Preview.

The sequential proof selects three outputs from one saved revision, starts the
reviewed plan once, checks publication order and reads each physical result
after reopening the Run. T11 also measures bounded admission and process slots
with independent activity intervals.

The server writes one immutable `dvt-postgres` context with
`schemaVersion: dvt-postgres-run.v1`, one connection and credential reference,
and a bounded array of publications. A publication binds its step ID, workload
digest, destination, observed predecessor and attempt token. Tokens include the
Run ID, plan identity and the canonically ordered set of bindings. Activity
lookup uses the step ID and revalidates the selected workload and binding before
any provider effect. A missing, extra, swapped or altered binding fails closed.
Each publisher still checks its own predecessor in its own transaction under
ADR-0066. Confirmed sibling publications survive partial failure.

Deploy API and worker together after draining existing Runs. The previous
unversioned PostgreSQL token pair is rejected. Recreate the plan and execution
context through PreviewPlan and StartRun. The Planner contracts remain unchanged.

### Published inputs of a dependent step

The [published input guard](https://github.com/dunay2/dvt/issues/4357#issuecomment-8095122565)
uses the complete, verified set of bindings for this Run. The activity
compares `dependsOn` with the set of sibling destinations in the compiled
source schemas. It rejects missing, additional, duplicate or self dependencies.
A step reading its own previous version uses the destination predecessor
check. That read is not a dependency on a second publication.
The publication capability receives the expected token for each of those
physical inputs. Ordinary sources retain their schema lock.

PostgreSQL acquires SHARE locks in a stable order on the managed inputs,
validates their owner, marker, schema and exact token, then builds the
candidate under the same transaction. A concurrent writer must finish before
that check or wait for the consumer. A superseded or absent publication
cannot produce a new total. The existing destination CAS still applies.

For a retry of an already committed dependent step, the destination marker
can establish an earlier success even if an input has since advanced. A
matching marker is a hint until the publisher rechecks it under the target
lock, validates ownership and schema, and reads the row count. The resulting
receipt reports `verified-existing` with zero new writes. A new token still
requires every source check.

A dependent plan requires an authorized complete topology and dependency
closure before dispatch. Only confirmed versions from the same Run may be
consumed by a downstream publication.

### Recovering a publication set

`GetRunStatus` and `GetRunSnapshot` expose confirmed PostgreSQL results in
`publications`, one receipt per completed step in the authorized logical
attempt. A step can commit before a sibling fails or the Run is cancelled.
The Run keeps its own status. Each receipt retains its individual
`publication.nodeId`, destination, predecessor, token and SQL identity.
An ambiguous set or an event for a different scope, Run, plan, step or
attempt cannot supply evidence for another publication.

Each receipt carries both `rowsInTarget` and `rowsWritten`. A token verified
against an existing table writes zero rows and reports the verified target
count. Missing counts cannot be reconstructed. Deploy the producer, query
and UI together with in-flight workers drained. The singular Run field and
the inferred count are removed.

## Rejection presentation

PreviewPlan and StartRun reuse their existing `code`, `cause`, and `reason`
envelopes. `DvtOperationalRejection.v1.ts` owns named immutable DVT definitions;
`RunExecutionRejection.v1.ts` owns execution-context and DBT Run definitions.
Both reuse the structural message descriptor from ContractsErrorModel.v1.
`MessageDescriptor<Key, Params>` requires no exception instance or translation
service in admission logic. These fixed-message definitions reuse `cause` as
`messageKey` and one frozen empty `messageParams` value; Web resolves the known
definition from the existing wire identity. No redundant wire fields, dynamic
text substitution or new version is introduced. Parameterized contract exceptions
retain their existing key-specific parameter types.
Binding and projection select definitions, not free-text causes or translated
text. Diagnostic `reason` is not a presentation or branching authority.

Web translates the cause through its existing English/Spanish language preference,
both for StartRun errors and the Preview rejection panel. An unknown DVT or Run cause
gets a localized generic rejection; arbitrary server/provider text is not shown.
No second error envelope, translation infrastructure, or contract version is added.

## Development hard cut and rollout

API, contracts and worker must be deployed together. V2 and old Preview payloads
without an explicit intent are rejected, not rewritten. The retired
`dvt.vtx2.postgres.inner-join.v1` projection identity also rejects for both
intents; current producers emit `dvt.vtx2.postgres.join.v1`. Recreate affected plans
through protected Preview; no migration, alias, fallback or database deletion is
performed. Drain existing executions before changing workers; do not replay old
workloads through a mixed-version deployment. Rollback requires restoring the
matching producer/consumer set and recreating affected plans.

Contract, registry, projector, protected persistence, StartRun binding and plugin
tests cover both intents and fail-closed paths. Historical V2 evidence is retained
as historical proof, not acceptance of this contract.

Governing decisions: [ADR-0035](../../adr/ADR-0035-planner-public-contract-evolution-protocol.md),
[ADR-0064](../../adr/ADR-0064-substrait-semantic-reference-and-bounded-logical-profile.md),
[result target V1](./dvt-transform-result-target-v1.md) and
[rail governance](../../architecture/command-query-rail-governance.md).
