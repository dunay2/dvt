---
title: LIVE and LOCAL data access boundary
status: Active
owner: Contracts / Local Data / Preview
last_reviewed: 2026-11-17
---

# LIVE and LOCAL data access boundary

This contract defines the boundary introduced by [DAM1 #3510](https://github.com/dunay2/dvt/issues/3510) and [#3511](https://github.com/dunay2/dvt/issues/3511). The Source LIVE wiring below is owned by [#3553](https://github.com/dunay2/dvt/issues/3553). It does not enable a LOCAL runtime.

## Authority and vocabulary

```text
physical Dataset --explicit acquisition--> Working Data (sample or full)
Working Data generation --bounded read--> Preview window
physical Dataset --bounded source query--> LIVE Preview window
```

LIVE reads the authorized remote source. LOCAL reads one authorized, stable READY generation of workspace working data. There is no AUTO/HYBRID placement or silent fallback. Preview is a bounded, transient read model, not the Dataset or an acquisition result. Full working data is labelled `full`, never `sample`.

PostgreSQL remains the transactional/control-plane authority; the workspace DuckDB plane planned by [LDC1 #3388](https://github.com/dunay2/dvt/issues/3388) owns local working rows, not graph state. Substrait plus the DVT identity sidecar remain semantic authority under ADR-0064. The existing protected Preview/Run rails own authentication, scope, provider projection, execution and response publication. A client-supplied dataset or generation identifier is a lookup request, never proof of permission, READY status or current source data.

## Shared selection and result facts

`DataAccessSelection` is a strict discriminated value object:

| Mode    | Selection                              | Admission invariant                                                                                                                                             |
| ------- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `live`  | Mode only                              | The existing rail resolves source identity and reads the remote provider; no local generation may be supplied.                                                  |
| `local` | Mode, `localDatasetId`, `generationId` | The protected rail authorizes the scope and resolves exactly that generation as READY before calculation. No latest-generation substitution or remote fallback. |

The contract also distinguishes the facts returned to a consumer:

- LIVE provenance names the source binding, query timestamp, bounded limit and pagination guarantee. It does **not** claim a local capture or arbitrary deep paging.
- LOCAL provenance names the dataset/generation, `capturedAt`, working-data coverage (`sample` or `full`) and bounded limit. It does **not** claim remote freshness from a TTL or from the time of the preview request.
- A provisional SEED/BUILDING observation has its own state and cannot be used as a normal LOCAL calculation selection. If a previous READY generation exists, it remains the selected stable generation during refresh; otherwise the calculation is unavailable.

Source observation, capture, refresh, query and serve times are distinct. A later preview of the same generation does not mint a new `capturedAt` or imply source currency. Detailed sampling method, requested/actual sizes and connector freshness evidence belong to #3396/#3397 and cannot be fabricated by this base contract.

## State and failure boundary

The state vocabulary is `absent`, `seed`, `building`, `ready`, `failed` and `cancelled`. `seed` and `building` are provisional and must carry a capture identity. `ready` carries both the completing capture and its new generation identity. `failed` and `cancelled` may retain the last READY generation, but cannot promote the attempted one. Unknown states, incompatible mode fields, malformed identities/timestamps and a provisional generation offered as a stable selection fail validation.

The shared transition guard admits a new attempt from `absent`, a same-attempt `seed -> building -> ready` progression (or a small `seed -> ready`), and a refresh/retry with a new capture identity. Refresh and failure/cancellation preserve the previous READY generation identity. It rejects direct `absent -> ready`, switching capture halfway through an attempt, dropping the previous READY identity, and resuming a failed attempt as if it were still active. Delete is a separate authorized lifecycle command, not an acquisition transition.

This contract validates shapes and selection invariants. The acquisition state machine, atomic promotion and cancellation behavior are implemented under #3514 and LDC1 #3393; this document does not claim they are already running.

## Existing rails and later wiring

`PreviewWarehouseSourceObjectRows`, `PreviewCanvasTransformRows`, `PreviewPlan` and Run remain the product intents. DAM1 wiring will carry the explicit mode and generation through those rails where applicable, without a second semantic IR, a browser SQL surface or a raw DuckDB handle. #3512 owns visible selection/state, #3515 LOCAL preview, #3516 LIVE preview, and #3518 provider/browser proof. Existing preview DTOs remain bounded display contracts until those tasks connect this context end-to-end.

The negative proof for this contract rejects AUTO/HYBRID, a LIVE request with LOCAL identifiers, LOCAL without both identifiers, provisional calculation, a fake full copy without complete coverage, and any attempt to pass SQL, credentials or filesystem paths as mode context.

## Source LOCAL generation reads

[#3395](https://github.com/dunay2/dvt/issues/3395) and
[#3515](https://github.com/dunay2/dvt/issues/3515) reuse the Source preview query.
The LOCAL path resolves and reads one exact READY generation in the same DuckDB
transaction. It checks current workspace authorization before entering storage
and again before returning rows. The application supplies a typed selection and
bounded page coordinates. The adapter owns the physical locator, statement and
native connection lifecycle.

```mermaid
flowchart LR
    Selection[Exact dataset and generation] --> Access[Current workspace access]
    Access --> Store[Workspace DuckDB session]
    Store --> Ready[READY manifest and immutable relation]
    Ready --> Page[Bounded positional rows]
    Page --> Check[Recheck access before disclosure]
```

Pagination orders the complete captured row tuple ascending with NULLs last.
Identical rows are interchangeable for ordering and retain their multiplicity.
The order refers to the captured data. FIRST N still refers to acquisition order
at the source. The reader keeps bigint, boolean, string and NULL values typed
until the display boundary. Requests larger than the preview bounds are rejected.

| Rail                               | DDD owner and application port                                                  | Protected adapter                                                                   | Scope and negative proof                                                                                                           |
| ---------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `CaptureLocalDataset`              | Capture attempt and immutable READY publication, `ICaptureLocalDataset.execute` | `POST /workspace/local-data/captures`                                               | Current environment capture and source view grants, exact expected head, strict policy, bounded storage, deadline and cancellation |
| `ListLocalDataDatasetHeads`        | Workspace LOCAL dataset head catalogue, `ILocalDataGenerationReader.listHeads`  | `GET /workspace/local-data/datasets`                                                | Current environment LOCAL view grant, absent store is empty, corrupted metadata fails, no source acquisition                       |
| `ReadLocalDataGenerationMetadata`  | Committed generation metadata, `ILocalDataGenerationReader.readCapture`         | `GET /workspace/local-data/captures/:captureId`                                     | Current environment LOCAL view grant, exact dataset and capture identifiers, no retries that acquire source rows                   |
| `PreviewWarehouseSourceObjectRows` | `WarehouseSourceDataSample`, `ILocalDataGenerationPreview.readPage` for LOCAL   | `GET /workspace/local-data/datasets/:localDatasetId/generations/:generationId/rows` | Current environment LOCAL view grant, exact generation selection, bounded pages, no provider read or change of mode                |

Only the protected API may acquire or read these rows. The Datos locales panel
uses the scoped warehouse catalogue for choosing a source and the shared results
grid for displaying a local page. Opening the panel or paging does not acquire
data. The panel reports the last published capture even after a later refresh
fails. Capture attempt IDs permit an exact metadata lookup when the command
response is lost.

## Source LIVE preview

### Independent SQL worksheet

The independent `/sql` worksheet is a separate explicit read intent under
`ExecuteWorkspaceSql`, `ListWorkspaceSqlExecutions` and
`GetWorkspaceSqlExecution` (#3951). It executes one authorized PostgreSQL SELECT
against a selected scoped warehouse connection, with bounded transient rows and
persistent SQL/terminal metadata history. It does not select a LOCAL generation,
acquire working data, create a model or save a project file. History excludes row
values; rerunning a historical query reads the current provider state. Its
`workspace:sql:execute` and `workspace:sql-history:view` permissions are explicit
and independent of Run. See the [SQL worksheet component](../architecture/components/api/sql-worksheet-component.md).

`PreviewWarehouseSourceObjectRows` returns required LIVE `provenance` in the
existing `SourceDataSampleResponse`. This is an in-place hard cut: `sampledAt`
is removed from Source responses, not accepted as a legacy alternative.
Transform responses use the same LIVE value object as described below.

The project sidebar, import Wizard and manual-source Inspector consume the same
scope-keyed `ListWarehouseConnections` query through the existing warehouse
application port. This cache contains public connection metadata only, not data
samples, health observations or credentials. Its tenant/project/environment key
comes from the granted session; a scope change cannot reuse another scope's
snapshot. Existing create/rename receipts update and invalidate their captured
key. A connection reference on a model remains a reference to that shared
resource, and a model can remain logically valid without a physical binding.

The authorized connection catalog owns provider and binding identity. The
provider probe owns `queriedAt`, the time it completed the bounded read in its
read-only transaction; this is neither capture time nor a guarantee that the
source has not changed since. The existing response identity and limit must
match the single provenance binding and limit. Empty results retain the same
provenance. PostgreSQL currently reports `bounded-first-page`: no stable ordering,
cursor, deep paging or snapshot continuation is promised.

```mermaid
flowchart LR
    Before[Source query] --> Ambiguous[Rows and sampledAt]
    Ambiguous --> Grid[Grid without provenance or refresh]
    Old[Run or Sink sample action] --> Gone[Retired materialization-rows API]
```

```mermaid
flowchart LR
    Action[Preview or explicit Refresh] --> Current[Current Source publication]
    Current --> Rail[PreviewWarehouseSourceObjectRows]
    Rail --> Catalog[Authorized binding and provider]
    Rail --> Probe[Bounded read and query time]
    Catalog --> Result[Rows and validated LIVE provenance]
    Probe --> Result
    Result --> View[Source identity, LIVE, query time and limit]
```

The main Canvas Source tab exposes Refresh using its current published selection,
not the callback captured by an older sample. Loading disables repeat activation;
publication changes invalidate displayed rows and in-flight responses. Deletion,
unavailable publication or an empty selected output disables the query. Selecting
a tab never refreshes it. The grid still projects only selected columns; sorting
and column movement remain local presentation. The nested operation editor does
not receive a synthetic refresh callback from a different scope.

Retired Run/Sink row-query consumers are removed, without removing persisted Run
evidence or restoring the retired endpoint. Current destination rows must not be
presented as execution-time evidence.

The real PostgreSQL freshness proof reuses the terminal browser runner's disposable
database lease and observes a provider mutation followed by a new read, then an
empty result. Its explicit proof file is admitted by the existing integration
config only with that lease; it is not part of the generic API integration suite.
Local and CI routing both require the terminal proof when this file or its
admission changes. The retired standalone browser spec must remain absent; its
UI scenarios register inside the terminal spec and share the same runtime.

The selected solution reuses the existing query, result and provenance value
object. A new endpoint, browser clock as freshness authority, optional legacy
parser, automatic refresh, and LOCAL fallback are rejected. Query ownership stays
in the application use case; view components only render facts and emit actions.

| Scenario                  | Opportunity             | Pattern / DDD owner                            | Rail                               | Implementation surfaces                           | Unit or package test                                                   | Architecture test                                     | User-flow test                                       | Out of scope                                 |
| ------------------------- | ----------------------- | ---------------------------------------------- | ---------------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------- |
| Source provenance         | Hidden authority        | Service Layer / WarehouseSourceDataSample      | `PreviewWarehouseSourceObjectRows` | Existing contracts, use case and PostgreSQL probe | Strict LIVE shape, binding/limit consistency, empty result and denials | No legacy response or retired API consumer            | Real protected Source read and provider-change proof | LOCAL and Transform provenance               |
| Explicit refresh          | Responsibility overload | Presentation Model / Canvas source publication | Same query                         | Source sample hook and operational drawer         | Current selection, stale response, deletion, no automatic query        | View receives facts/actions, never credentials or SQL | Pointer/keyboard Refresh and unchanged tab behavior  | Automatic refresh and nested-scope refresh   |
| Retire dead sample action | Duplicate semantics     | Remove obsolete adapter / Run evidence         | No new rail                        | Web Run/Sink ports, service and views             | Persisted evidence remains; no row-query action                        | Existing API retired-route rejection                  | Existing terminal Run proof remains green            | Reinterpreting historical execution evidence |

## Transform SQL inspection

The SQL inspection continuation is governed by
[#3765](https://github.com/dunay2/dvt/issues/3765#issuecomment-6726292993).
It declares a distinct read model for Code and the final Model Output surface; it does not
execute a LIVE row read. A native Model consuming a file-owned dbt producer
requires the server's authorized compiled publication as well as its schema
signature. The browser cannot manufacture that SQL from the signature or use
an upstream file as the selected Model's own source.

| Query                       | DDD read model / application port                                          | Adapter                                                                                                                           | Scope and authorization                                                                                                                                                             | Negative paths                                                                                                                                                             |
| --------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ProjectCanvasTransformSql` | `TransformSqlProjectionResponse`; `ProjectCanvasTransformSqlQuery.execute` | GET `/workspace/graph/canvases/:canvasId/transforms/:transformNodeId/sql`; Web `ICanvasTransformSqlQueryPort.projectTransformSql` | Existing tenant/project/environment and `workspaceGraphDraftView`; file-model producers additionally use `workspaceFilesView`, current file authority and native compilation policy | Missing/malformed scope or semantic digest, 401/403, stale Canvas/digest, unsupported closure, changed producer fields/connection, malformed response and stale completion |

The request contains the selected Canvas and Transform identities, the expected
canonical semantic-plan digest, an optional saved-plan `relationId` and optional
`presentation: readable` or `presentation: compare`. The response names the protected draft
revision, semantic digest, projected SQL and exact physical/model provenance.
It contains no credentials, rows or publication command. The shared preparation
owner resolves the protected draft and the existing producer/AST pipeline for
both this query and `PreviewCanvasTransformRows`. Original SQL inspection adds
no warehouse I/O. Readable inspection additionally requires the existing
`workspaceSourceImportView` permission before scoped catalog/credential access;
it reads bounded metadata and only preflights the original after complete
native admission. A display-only view projection never invokes the planner.
Row Preview alone continues to its bounded row probe.

An explicit `compare` request repeats the same authorization and admission.
Only a complete rewrite qualifies. The server validates both SELECT statements
and asks PostgreSQL for `EXPLAIN (FORMAT JSON)` on their exact bytes in one
read-only repeatable-read transaction with a statement timeout and rollback.
The caller supplies neither SQL nor plan options. A changed connection binding,
unavailable provider, unsupported plan or incomplete pair yields no comparison.
The original and readable modes keep their existing I/O budgets.

The rewritten projection may carry a comparison bound to the same draft,
semantic digest, selected relation, producer provenance, scope and connection.
It includes the server version, observation time, cost settings, SQL and plan
digests and at most 128 ordered operators per plan. Only known operator names,
depths and estimated costs and rows leave the adapter. Exclude plan text,
filters, literals and relation names. Discard a stale pair before display.
Estimates cannot establish equivalent results or elapsed time. GET compare
remains transient for compatibility.

#### Publish the inspected native model to dbt

`GenerateDbtWorkspaceArtifacts` uses the existing protected
`POST /workspace/dbt/graph-artifacts/publications` command. The native variant
requires graph read, file read and file write in the same scope. The server
resolves the full Transform and verifies the reviewed executable SQL and
provenance under graph-draft authorization. It admits a dbt identifier and
projection identity only. Display SQL, arbitrary file contents, paths and
partial relations are ineligible. See the [generation and conflict policy](../architecture/components/web/graph/dbt-project-import-and-source-authority-component.md#publish-a-saved-native-model-to-dbt).

#### Target plan receipts

[GH-3116](https://github.com/dunay2/dvt/issues/3116#issuecomment-7886389138)
governs the Canvas model inspection boundary. Its application ports
`RecordCanvasPostgresPlan` (command) and `ListCanvasPostgresPlans` (query)
share the protected Transform resolution and the `CanvasPostgresPlanEvidence`
read model. POST and GET on the existing Transform SQL path plus `/plans`
require workspace graph and source metadata access in the same tenant, project
and environment. The producer resolver also requires file access for dbt.
The SQL projection and data sample queries retain their own responsibilities.

The caller supplies the target, expected draft and semantic identity, optional
relation and fingerprints for the displayed provenance and SQL. The command
also requires a UUID request key. It derives the original and any requested
simplification server-side. Inspecting the original alone remains available
when the simplifier retains the complete candidate. The same SELECT-only
policy, timeout and native read-only observation apply in both cases.
Only a complete, validated observation is admitted. No rows are executed.

The application PostgreSQL repository appends an immutable receipt, keyed
by scope and request. The binding covers the exact projection, source
provenance and current connection binding. Replaying a request for the same
subject returns its recorded facts. Reuse for another target is rejected.
GET returns recent receipts newest first for that binding without repeating
EXPLAIN. A changed revision, changed authority, missing permission or storage
failure must not disclose a previous receipt. Missing history and unavailable
history are distinct. Receipt fields include fingerprints, version, settings,
timestamp and allowed operator estimates. Exclude raw statements, parameters,
credentials, provider messages and rows. The inspector separates PostgreSQL
estimates from data samples and the DVT execution plan.

When refreshing producer references removes every previously published field of
a result, PostgreSQL projection must stop before generating SQL. Keep the saved
document available for repair. This check compares the selected relation's
published fields before and after refresh. A changed expression that retains
compatible fields remains eligible. See [#4371](https://github.com/dunay2/dvt/issues/4371).

Top-level `sql` always retains the original projection bytes. The optional
`presentation` result distinguishes `rewritten` (derived SQL and actual ordered
rule/path steps), `unchanged` (a completed fixed point with no steps),
`view_projection` (direct columns of one opaque view, with zero or more
alias fusions for display only) and `retained` (a diagnostic code/path,
without partial SQL). Incomplete or denied
metadata cannot become resolution authority or block access to the already
authorized original SQL. These derived inspection facts do not change Substrait,
Preview, publication hashes, compiled dbt results or Run SQL.

Catalog-qualified dbt inputs require the exact database observed on that scoped
connection. Native view definitions and their dependency metadata form a bounded
read-only snapshot; complete R1 admission certifies their supported shape before
preflight. The derived SQL keeps view references opaque. Missing evidence,
foreign catalogs, cycles, security options, RLS, FDW and uncertified inheritance
retain the original. The browser cannot supply any of this resolution evidence.

When only the view definition falls outside R1, a generated projection can
still [read the view's published columns](../architecture/components/adapters/postgres-sql-presentation.md#direct-columns-of-an-opaque-view)
in `readable` mode. This requires a single physical view and no file or
literal producer. Zero steps preserve the original bytes. Every step must be
a one-to-one projection fusion. The output retains the exact final conversions
already admitted for materialization. The server neither preflights this result
nor issues a readable variant for plan evidence or experiments. Comparison
requests keep the complete native admission requirement.

Protected graph admission and semantic producer consumption are distinct. The
complete upstream graph retains its scope authorization, topology and direct-edge
checks. After checking the original target digest, shared preparation uses the
existing semantic document traversal to select only consumed producer references
before requesting file authorization or compilation. An unused file-model edge
does not become SQL provenance or require that file's compilation. A consumed
file still requires current file-view permission and its authorized publication.
For a selected relation, dependency analysis uses that relation's subtree while
the original target document and digest remain the response authority. Native
producer chains retain their transitive consumed file dependencies. Operational
publication without a Preview target retains its complete existing admission.

The same consumption boundary applies to physical Sources. Preview connection
admission uses protected physical bindings that match the consumed semantic
source references, together with consumed external publications. An unused
authorized physical predecessor on another connection cannot choose or reject
that query's connection. Every matching protected identity is retained; narrowing
does not choose one ambiguous binding or repair a missing direct edge. The
single-PostgreSQL-connection rule still rejects consumed physical/external inputs
on different connections. Operational publication continues to validate its
whole selection, including all selected Source connections.

```mermaid
flowchart LR
  Code[Explicit Code SQL selection] --> SQL[ProjectCanvasTransformSql]
  Output[Visible passive Model Output] --> SQL
  SQL --> Shared[Authorized transform projection preparation]
  Rows[PreviewCanvasTransformRows] --> Shared
  Shared --> Producers[Current physical and native dbt producer closure]
  Producers --> Projection[Existing PostgreSQL AST projection]
  Projection --> CodeResult[SQL and revision provenance]
  Projection --> Readable[Explicit readable inspection]
  Readable --> Evidence[Authorized native metadata]
  Evidence --> Rules[Existing whole-candidate simplifier]
  Rules -->|Native admission| Preflight[Original preflight]
  Preflight --> CodeResult
  Rules -->|Opaque view columns only| CodeResult
  Projection --> Rows
  Rows --> Probe[Bounded row probe]
```

Canonical JSON remains passive. Selecting SQL owns loading and currentness;
pending identical selections are deduplicated, and a later SQL selection checks
the current authorized publication using the existing native analyzer cache.
SQL is a read snapshot authorized at the last explicit request. Changed
transform/graph references or scoped query bindings invalidate its visible
result; late or unmounted completions cannot become current. The SQL view does
not subscribe to upstream file revisions or permission-revocation events.
An accepted file update alone does not refresh a retained snapshot; returning
to canonical output and selecting SQL again revalidates the current publication
and permission. An unavailable query context
rejects SQL inspection rather than lowering external publications locally.

The semantic editor's final Model Output uses the same query and request
lifecycle, bound to the original protected Transform and its canonical digest.
Its Output presents Fields and SQL as separate views. Opening Output or selecting
SQL does not request a projection: Generate SQL explicitly invokes the existing
query while both the Model workspace and its passive SQL view are visible.
Output fields remain mounted through their existing owner when changing views;
local field editing hides the saved SQL snapshot until passive inspection
resumes. Hiding the SQL view, tab or workspace discards its pending result.
Generating again requests the current authorized snapshot. Loading and failure stay explicit;
neither viewing SQL nor opening Output applies changes, previews rows or starts
a Run. Source and intermediate-operation inspectors retain fields and expose
the same explicit SQL query for their saved-plan `relationId`; the original
Transform/digest remain response authority. Their row Preview stays separate.
Original/simplified switching is local after the response, with no additional
query or second tab rail. The UI displays actual rewrite steps or the retained
diagnostic through the existing typed locale catalogs. Changing relation, scope,
graph or query binding discards obsolete results.

## Transform LIVE preview

The Transform continuation is owned by [#3555](https://github.com/dunay2/dvt/issues/3555).
`PreviewCanvasTransformRows` reuses the shared required LIVE provenance in its
existing response, replacing `sampledAt` in place. It remains a protected,
read-only query, not a Run or an acquisition. Its default 20-row and maximum
50-row limits and PostgreSQL statement timeout remain unchanged.

```mermaid
flowchart LR
    Before[Protected Transform query] --> Old[Rows and sampledAt]
    Old --> Ambiguous[No LIVE facts or main-card refresh]
```

```mermaid
flowchart LR
    Action[Preview or explicit Refresh] --> Revision[Current saved semantic revision]
    Revision --> Query[PreviewCanvasTransformRows]
    Query --> Projection[Canonical selected-relation projection]
    Projection --> Sources[Actual admitted physical source references]
    Projection --> Probe[Bounded read-only provider query]
    Sources --> Response[Rows and LIVE provenance]
    Probe --> Response
    Response --> View[Shared facts in Canvas and Model preview]
```

The provenance source set is the distinct physical inputs of the admitted
projection. A selected inner operation must not claim sources used only by a
later operation; repeated occurrences of one physical source are listed once.
All inputs retain the existing one-authorized-PostgreSQL-connection admission.
The provider probe owns query time and navigation facts; the use case owns the
source identities and requested limit. Neither SQL nor credentials are exposed.
Selected-operation previews are limited to relations in the model's saved output
semantic plan. A configured operation retained only in the authoring draft is
not admitted. Its card and contextual preview action stay unavailable with an
ES/EN explanation of this limit. The protected query independently rejects an
outside-plan relation with a typed reason before querying the provider. Source
cards retain their separate source query. Preview never connects a detached
branch to the output, rewrites the model or executes an independent branch.
Staging a disconnected Source or operation does not invalidate the unchanged
saved output plan or clear its current preview. Apply/Cancel/navigation still
track the whole authoring transaction. Preview admission separately compares
output semantics and terminal identity with the saved baseline; output-affecting
changes, pending active edits and an in-flight Apply remain blocked until settled.
The sample input revision follows the saved plan's projected dependencies, not
the complete catalogue of available inputs. Adding an unused declared Source
preserves the saved sample; changing or withdrawing a used input still invalidates
it. Available Sources remain independently usable for explicit JOIN authoring.
`bounded-first-page` promises no stable cursor or continuation, even when the
selected relation has an explicit sort. Empty results retain provenance and
column headers.

Refresh reuses the existing revision-checked query lifecycle and current model
authority. Stale or deleted model results are invalidated; late responses cannot
become current. Tab selection and card movement do not query. The Model and
operation view renders the same provenance facts, without acquiring query or
authorization responsibilities. Technical binding identifiers remain secondary
details rather than primary headings.

The selected solution reuses the existing query and shared provenance contract.
A new endpoint, UI-derived source lineage, fallback to LOCAL or historical Run
rows, background refresh and a legacy `sampledAt` decoder are rejected.

The saved-preview response fixture has four consumers: CROSS selected-stage preview,
four-source chain persistence, operation execution and sort/fetch navigation.
Their existing cases register once in the
terminal browser run, sharing its real runtime; the changed-suite router admits
those paths and the fixture together. An import/registration guard rejects an
unregistered consumer of that sample helper. The other persistence exports
(semantic-write inspection) are unchanged by this response-shape cut. Unknown
browser paths still fail closed; Vitest is not substituted for browser evidence.

Reopen evidence waits for a fresh draft GET from that navigation, not a recorded
request from the preceding visit. The dedicated revisit gesture is consumed only
by these saved-preview scenarios; initial navigation and other workbench gestures
are unchanged. Current DOM queries replace cached references across edit-mode
transitions. Neither arbitrary sleeps nor relaxed assertions establish readiness.

| Scenario                    | Opportunity             | Pattern / DDD owner                           | Rail                         | Implementation surfaces                           | Unit or package test                                                            | Architecture test                                     | User-flow test                                                                      | Out of scope                                    |
| --------------------------- | ----------------------- | --------------------------------------------- | ---------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------- |
| Actual Transform provenance | Hidden authority        | Service Layer / CanvasTransformDataSample     | `PreviewCanvasTransformRows` | Existing contract, projection, use case and probe | Strict LIVE shape, actual fan-in/subrelation sources, empty results and denials | Existing read-only query boundary and DTO rejection   | Real PostgreSQL Transform preview and changed rows in the existing disposable lease | LOCAL and deep paging                           |
| Current Transform refresh   | Responsibility overload | Presentation Model / current Canvas authority | Same query                   | Sample lifecycle hooks and shared facts view      | Current revision, deleted model, late response and no automatic query           | Rendering never queries or determines source identity | Pointer/keyboard Refresh in existing terminal runner                                | Background polling and new proof infrastructure |

### Explicit PostgreSQL Preview experiments

[GH-4045](https://github.com/dunay2/dvt/issues/4045#issuecomment-7886829365)
owns `CanvasPostgresExperiment`. The current Preview returns a page for one
revision. It has no attempt identity. The protected Transform SQL inspector
adds an explicit measurement command and a read-only history query using
the same scoped projection and page builder. Worksheet executions and Runs
retain their own receipts.

```mermaid
flowchart LR
    Subject[Scope and displayed revision] --> Resolve[Rebind authorized PostgreSQL target]
    Resolve --> Pair[Original and direct JOIN emission]
    Pair --> CAS[Immutable documents and exact SQL]
    CAS --> Reserve[Reserve experiment ID]
    Reserve --> Snapshot[Read only repeatable read]
    Snapshot --> Compare[Columns, EXCEPT ALL both ways and promised order]
    Compare --> Attempts[Instrumented Preview pairs AB and BA]
    Attempts --> Receipts[(Protected experiment history)]
    Resolve --> History[List and verify artifacts]
    Receipts --> History
```

- `MeasureCanvasPostgresVariants` accepts a saved whole-model subject,
  idempotency UUID, Preview limit (1–50) and optional positive target input
  volume. It requires graph read, connection metadata and SQL execution
  authority in the same tenant, project and environment. The server derives
  both documents, source identities, statements and parameters. The request
  cannot supply SQL, an artifact URI or a connection. Binding changes, missing
  authority, unavailable evidence storage or unsupported variants fail closed.
  Reusing a UUID never starts another campaign.
- The [semantic rule](../architecture/components/adapters/postgres-model-sql-source.md#preview-only-join-variant)
  preserves the applied document. Content-addressed storage owns the immutable
  documents and SQL. Receipts record identities, hashes, sizes and metadata.
  Only a bound, verified inspection may expose the corresponding SQL.
- One read-only PostgreSQL snapshot supplies the input volume (left plus
  right), key distributions, output cardinality and equivalence proof. The
  proof compares the full multiset in the database, checks column metadata
  and checks order for ordered output. It does not time the comparison as
  a Preview. Each measured statement uses Preview's extra truncation row.
  One warm-up pair precedes four alternating pairs. Instrumentation uses
  `EXPLAIN (ANALYZE, FORMAT JSON, TIMING OFF, SUMMARY ON)` only by explicit
  command. Each statement is capped at three seconds and the campaign has
  a finite budget. A timeout or failure stops the sequence and records a
  safe outcome. An unconfirmed write never becomes a reported success.
- `ListCanvasPostgresExperiments` rechecks the same authority, scope,
  document, SQL and connection binding. Reading the latest twenty receipts
  cannot run a measurement. It verifies artifact references before display.
  No rows, key values, credentials, raw parameters or provider diagnostics
  enter the history. Provider version, settings and snapshot describe the
  observation. The inspector separates PostgreSQL planning and instrumented
  execution from Raven elapsed time. It does not infer unavailable queue time.
- Summaries only use complete, successful pairs with proved equivalence in
  the same measurement context. They exclude warm-up and retain failures.
  A volume forecast needs at least four pairs per supporting volume. Linear
  interpolation between observed input volumes uses empirical quartiles and
  medians, with no extrapolation. This descriptive range is neither a
  confidence guarantee nor a Planner cost. Later observations can be checked
  against a frozen earlier forecast. A zero difference is valid.

## Explicit Model SQL draft preview

[#3944](https://github.com/dunay2/dvt/issues/3944) adds an explicit SQL-draft
variant of `PreviewCanvasTransformRows`. The saved-Model GET and its strict v1
DTO retain their existing semantics. SQL-draft requests use POST on the same
data-sample resource, with `canvas-transform-sql-draft-data-sample.v1`, the exact
saved revision, context digest, SQL buffer and existing bounded limit. SQL is
never a query-string parameter. Responses bind both context and SQL digests to
the existing LIVE sample; neither those digests nor a proposed document grant
authorization.

`ProjectCanvasModelSqlContext` prepares the authorized connected input
namespace without requiring executable target semantics. `CompileCanvasModelSql`
reauthorizes that context and returns a complete pinned Substrait proposal or
diagnostics. Logical and physical PostgreSQL names bind to the same prepared
publication. Physical names grant no catalog lookup or access outside this set.
Unknown types, withdrawn fields, stale signatures, ambiguous names,
cross-connection inputs and unsupported syntax fail closed. Physical metadata
completion uses the existing authorized exact Source object catalog query; it
does not alter the graph or acquire rows. File Models keep their existing
permission and native-compilation authority.

Execute recompiles server-side and renders the canonical proposal through the
existing read-only provider probe. It does not Apply, save, materialize, acquire
working data or start a Run. Provenance contains only the sources and file
producers consumed by the admitted canonical closure. Rows remain a transient,
bounded first page, with no cursor or future freshness promise.

Generate Model is a separate explicit application of the proposal through the
existing Model draft command, output-dependency guard, autosave and revision CAS.
Generate does not need a current row preview. The editor may refresh a context
once after a stale compilation response and retry the same current buffer.
The SQL buffer is locked during the Apply transaction. Its acknowledgement is not
discarded because the command itself advanced the graph revision. Conflicting
unapplied visual edits block generation; the existing navigation decision owns
Apply, discard and keep-editing behavior for both editors. Context or text
changes invalidate analysis receipts and mark retained rows stale.

See the [Model SQL source design](../architecture/components/adapters/postgres-model-sql-source.md)
for the admitted SELECT profile and its canonical identity boundary.
