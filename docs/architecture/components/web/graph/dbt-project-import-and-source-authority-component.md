---
title: dbt Project Import And Source Authority Component
status: Active
owner: dbt Project Authoring / Canvas
last_reviewed: 2026-10-27
planning_type: architecture
task_id: E-DBT-PROJECT-ROUNDTRIP-1
---

# dbt Project Import And Source Authority Component

## Purpose

This component defines source registration under the active Canvas authoring
authority. Users can validate an existing dbt project inside the authorized workspace, bind a
new Canvas to that project, and add warehouse sources without creating a
second semantic authority. The import command is a durable process: a crash
between authority binding, first projection, and result persistence can be
recovered without stranding the Canvas or inventing another product rail.

The implementation keeps exactly two mutually exclusive modes:

- `graph-draft`: Source Import writes dbt source YAML and the authoritative
  graph draft;
- `dbt-project-files`: Source Import writes dbt source YAML, refreshes the
  server analyzer, and never appends semantic draft nodes.

## Governing Sources

- `AGENTS.md`
- `docs/adr/ADR-0060-dbt-project-authoring-authority.md`
- `docs/architecture/command-query-rail-governance.md`
- `docs/architecture/fowler-opportunity-planning-governance.md`
- `docs/planning/proposals/mandatory/frontend-and-ux/dbt-project-roundtrip-product-plan-20260527.md`

## One Project Root

An imported project and graph-generated source YAML can otherwise occupy two
independent directory trees inside the same scoped workspace. Renaming the
Explorer entries cannot repair the persisted file-authority root reference.

`PreviewDbtProjectRootRelocation` describes a lossless move to `.`;
`RelocateDbtProjectRoot` performs that move without changing authoring mode.
The root then contains `dbt_project.yml` and one `models` hierarchy. Unrelated
root files remain untouched, and imported SQL and YAML retain their bytes.

```mermaid
flowchart LR
  Preview[Read-only relocation plan] --> Revision[Authority and file revisions]
  Revision --> Command[Protected relocation command]
  Command --> Snapshot[Private recovery snapshot]
  Snapshot --> Batch[Existing scoped CAS batch]
  Batch --> Binding[Conditional root reference update]
  Binding --> Projection[Fresh native dbt projection]
```

The plan is not authorization. Both routes preserve authenticated tenant,
project and environment scope; mutation requires the existing workspace-file
write capability. The command rechecks the file authority and complete source
inventory before publication. Different destination bytes, concurrent source
changes, multiple owners, unsafe or private paths and symlinks cause a refusal.
Identical existing destination bytes may be retained without replacing content.

The application component owns plan, recovery and completion policy. The local
batch adapter owns conditional file mechanics and strict inventory checks; the
authority store owns ordered locks and revision-guarded root persistence. The
HTTP adapter shares workspace-file request authorization and owns no filesystem
or migration decisions. Recovery snapshots are server-managed metadata outside
the project file tree and any dbt bundle.

Retries preserve later user edits. Proven completed file moves can finish an
interrupted binding update; an ambiguous state remains an explicit conflict with
its snapshot retained. Completion never means that Git was committed or that SQL
executed successfully. Native dbt parse, compile and execution evidence remain
separate checks. Graph-native model publication and Git lifecycle are not added
by root relocation.

The finite design and negative-test admission is recorded in
[GH-3747](https://github.com/dunay2/dvt/issues/3747#issuecomment-6585557351).

## Publish a saved native model to dbt

[Decision and negative cases for #3747](https://github.com/dunay2/dvt/issues/3747#issuecomment-7914200605).
A SQL inspection reads one saved plan. A separate explicit publication produces
a local dbt project for that model. A file-authoritative project and a
graph-authoritative model retain their original edit boundaries.

```mermaid
flowchart LR
  Legacy[dbt plugin metadata] --> Existing[Complete proposed artifacts]
  Native[Saved native model] --> Inspect[ProjectCanvasTransformSql]
  Inspect --> Confirm[Confirm model name and destination]
  Confirm --> Resolve[Recheck complete graph and projection identity]
  Resolve --> Render[SQL plus dbt source bindings and YAML]
  Existing --> Gate[GenerateDbtWorkspaceArtifacts]
  Render --> Gate
  Gate --> CAS[One authorized workspace batch]
  CAS --> Files[Project files and explicit Git review]
```

The previous plugin path only considers compatible dbt metadata. Setting that
metadata on a native card would introduce a second authoring surface. Copying
the displayed SQL would also lose its binding to the saved graph. Keep the
existing publication command, transport and transaction. The native request
identifies the reviewed projection. The server alone determines its files.

1. Inspect the complete saved model and explicitly confirm a dbt identifier.
   Offer the action in the model SQL view after a successful projection. A
   selected intermediate operation cannot be published this way.
2. On the existing POST, check graph view, file view and file save within
   the authorized scope. Require graph-draft authority and the root lock.
   Reuse protected Transform resolution and compare the selected Canvas,
   model, draft revision, semantic plan digest, executable SQL digest and
   source provenance. A stale selection needs fresh inspection.
3. Derive named dbt sources from the resolved PostgreSQL relations. Preserve
   the approved expression tree and inlined dependencies. Emit source calls
   only at exact physical relation nodes. Reject unbound relations and
   template delimiters in graph inputs. Never supply arbitrary Jinja.
   Resolve lexical CTE scope with `inspectPostgresModelCtes` on the same
   tree. Keep references to visible CTEs and bind physical inputs inside
   each definition. An unqualified name outside this scope is not a source.
   For an imported source, follow its recorded YAML binding and verify the
   logical name, physical identifier, schema and database against the same
   protected input. Treat its file digest as a read precondition of the batch.
   A missing, ambiguous or stale binding stops the write. Where a physical
   source has no project binding, declare it in the generated model schema.
4. Save the project configuration and a model directory with marked SQL
   and schema YAML. Bind replacements to the same owner and the unchanged
   bytes of the earlier generated pair. Reject a foreign configuration,
   a partially edited pair or a conflicting batch. Preserve unrelated files.
   Do not automatically execute, import, commit, stage or rewrite the graph.

The source of truth under ADR-0064 remains the semantic document and its
identity sidecar. A dbt build is a separately authorized consumer. A commit
is a separate versioning action. Both can inspect the resulting files
without conferring file authority over the source Canvas.

## Recovery Drift Being Removed

```mermaid
flowchart LR
  Import[ImportDbtProject]
  Authority[Authority store transaction]
  Projection[First file-backed projection]
  Receipt[Completed receipt transaction]
  Crash[Process crash or transient failure]

  Import --> Authority
  Authority --> Projection
  Projection --> Receipt
  Authority -. committed before .-> Crash
  Crash -. no completed receipt .-> Receipt
```

Authority binding and completed-result persistence were previously separate
repository transactions with no durable owner for the work between them. A
retry could observe a deduplicated authority binding and no completed receipt;
if projection then failed, application compensation skipped the binding and
left an unrecoverable file-authoritative Canvas. A boolean deduplication check
cannot resolve that race. The command therefore requires one explicit process
store with durable state, an expiring ownership lease, exact replay, and
lease-guarded completion or compensation.

## Target Components

| Component                            | Owned concern                                                                                            | Reason to change                                                                        |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `DbtProjectImportContract`           | Version validation reports, accepted receipts, import commands, and receipts.                            | The cross-process import vocabulary changes.                                            |
| `DbtProjectImportApplicationService` | Orchestrate validation and explicit authority binding.                                                   | Import policy or command/query orchestration changes.                                   |
| `DbtProjectImportInspector`          | Inspect one existing workspace project under security and compatibility limits.                          | Filesystem compatibility or import security policy changes.                             |
| `DbtProjectSourcePathPolicy`         | Partition project source from configured dbt runtime-artifact directories.                               | dbt path configuration or source-selection policy changes.                              |
| `CanvasAuthoringAuthorityPolicy`     | Resolve persisted file or graph authority and reject missing or mixed authority.                         | Authority resolution policy changes.                                                    |
| `CanvasAuthoringAuthorityStore`      | Persist and compare one Canvas authority binding.                                                        | PostgreSQL persistence or conflict mechanics change.                                    |
| `CanvasAuthoringAuthorityRuntime`    | Compose the policy port with its production store adapter.                                               | Protected runtime dependency wiring changes.                                            |
| `DbtProjectImportProcessStore`       | Own the durable import operation, lease, authority transition, compensation, and exact completed replay. | Import recovery, process ownership, or PostgreSQL transaction semantics change.         |
| `WorkspaceFileBatchMutation`         | Apply one scoped multi-file mutation with CAS, idempotency, staging, and rollback.                       | Local batch publication mechanics change.                                               |
| `DbtProjectImportDialog`             | Present validation, diagnostics, and explicit import confirmation.                                       | The import interaction or presentation model changes.                                   |
| `SYS-API-SOURCE-IMPORT`              | Orchestrate source registration under the resolved graph or file authority.                              | Source definition registration, receipt replay, or artifact transaction policy changes. |

`ImportWarehouseSources` remains the existing command rail. Its application
service resolves the active authority and delegates only the mode-specific
semantic mutation.

When project validation reports dbt source-table declarations, the route-level
Canvas composition carries those typed declarations across the authority
change. The file-authoritative Canvas then opens the existing Source Import
dialog. Selecting one governed connection matches each declaration to one live
warehouse object by database, schema, and table. The command enriches the same
declared YAML table with non-secret `dvt_source_identity` metadata; it does not
generate a parallel source file or a second logical source.

## Target Boundary

### Source Definitions And Canvas Instances

`ImportWarehouseSources` registers source definitions. Placing a registered
source on the Canvas creates a distinct node with `sourceDefinitionId`; that
instance carries its own identity and presentation state, while its definition
owns the connection binding, metadata and source YAML path. Several instances
may reference one definition in the same Canvas.

`WorkspaceGraphAuthoringDraftSchema` validates those references and rejects
missing, cross-Canvas, chained or incompatible targets and instance-local
configuration overrides. The shared `resolveWorkspaceSourceInstances` read
projection supplies effective metadata without copying it into persisted
instances. Import must consume the validated aggregate, not redefine either
contract rule.

The graph-draft import strategy derives one index of imported **definitions**
by `ConnectedSourceRef`. Reference instances do not enter that ownership index.
Missing or malformed definition bindings and two definitions for one binding
remain conflicts. Registration and deduplicated receipt recovery use the same
index policy: an existing binding selects the definition ID, never an instance
ID. A newly registered definition does not add visible node IDs, coordinates or
edges, and existing instances retain their references and configuration owner.

```mermaid
flowchart LR
  Draft[Authorized Canvas draft] --> Contract[Shared contract validates references]
  Contract --> Index[Unique imported definition index]
  Index --> Register[Append missing definitions]
  Index --> Replay[Read persisted definition IDs]
  Register --> Files[Existing scoped YAML transaction]
  Files --> Save[Existing graph CAS and idempotency]
  Save --> Receipt[Source Import receipt]
  Replay --> Receipt
```

`SYS-API-SOURCE-IMPORT` owns the application orchestration: request dispatch,
graph registration and replay, file-authoritative projection verification, and
the shared YAML transaction plan. Contracts own reference validity; workspace
ports and adapters own persistence and provider access; Canvas presentation owns
placement. Atomic file, symbol and test associations live in Planning DB rather
than source headers or another documentation inventory. File-backed import
continues to verify its analyzer projection without writing a semantic draft.

### Source Import Request Ownership And Recovery

`SYS-WEB-SOURCE-IMPORT-WIZARD` coordinates the existing Web Source Import
workflow. Its three responsibilities are wizard coordination, current-request
lifecycle and catalogue recovery. Connection creation/rename, import command
identity and selection remain in the coordinator. The shared transition policy
and React request binding serve independent connection-test and initial-catalogue
requests. Per-page ownership permits concurrent schema pages and rejects stale
search generations. These are collaborators in one application component, not
additional command/query rails or a second semantic authority.

Previously, initial discovery and connection testing shared `loadError`:

```mermaid
sequenceDiagram
  participant Catalogue
  participant Wizard
  participant ConnectionTest
  Catalogue-->>Wizard: Discovery failed, no selection
  Wizard->>ConnectionTest: Test connection
  ConnectionTest-->>Wizard: Shared error cleared
  ConnectionTest-->>Wizard: Connection passed, Selected 0
```

A passing `TestWarehouseConnection` does not prove that
`ListWarehouseConnectionSourceObjects` succeeded. Their loading, result and
failure states therefore have independent owners. Each completion belongs to
the current request and connection/session/binding scope. Closing or reopening
the dialog, changing connection, replacing the binding or port, and superseding
a search invalidate obsolete successes, failures and notifications. Independent
schema requests retain their own identities and failures.

```mermaid
flowchart LR
  View[Existing Source Import view]
  Test[Connection-test lifecycle]
  Catalogue[Initial catalogue lifecycle]
  Pages[Per-schema and search generations]
  Policy[Shared pure request transition]
  Port[IWarehouseSourceImportPort]
  Match[Current merged-object matching and selection]
  View -->|Test connection| Test
  View -->|Explicit Retry catalogue| Catalogue
  View -->|Browse / Load more| Pages
  Test --> Policy
  Catalogue --> Policy
  Test --> Port
  Catalogue --> Port
  Pages --> Port
  Catalogue --> Match
  Catalogue -->|Independent failure| View
  Test -->|Independent result| View
  Pages -->|Independent page failure| View
```

Explicit catalogue retry reexecutes the same initial schema-list, requested dbt
name search, matcher and mandatory selection. Matching remains inside the
functional update over merged objects. Query transport failure and current
matching failure feed a narrow passive recovery binding; neither a successful
connection test nor an unrelated connection action clears catalogue/page failure.
The existing `ImportWarehouseSources` command and identity/replay behavior remain
unchanged. Import requires completed discovery and the current valid selection;
the button and command handler share that eligibility decision.

The recovery view composes existing Alert and Button controls. Current compact
ConnectionStep feedback, catalogue geometry, shared styles and source metadata
remain at their existing owners. The native component's exact file/profile
bindings govern this slice; the legacy SourceImportDialog reflection remains a
separate 20-file/five-rail projection, not proof of complete physical ownership.

| Scenario                                             | Opportunity                            | Pattern / owner                                       | Existing rail                                                 | Evidence                                                                              |
| ---------------------------------------------------- | -------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Discovery fails before a passing connection test     | Shared error ownership                 | Independent request state / Wizard catalogue recovery | TestWarehouseConnection; ListWarehouseConnectionSourceObjects | Real-dialog error retention, explicit successful/failed retry and mandatory selection |
| Connection or dialog changes while a test is pending | Stale completion authority             | Current-request identity / Wizard lifecycle           | TestWarehouseConnection                                       | A/B/A and close/reopen obsolete success/error while a current request remains pending |
| Concurrent schema pages or repeated search text      | String equality admits old generations | Per-page identity / Wizard lifecycle                  | ListWarehouseConnectionSourceObjects                          | Both schemas survive; X/Y/X rejects old completion; page errors remain independent    |

Tests first reproduce the current error/scope failure through the existing
dialog, before relying on new modules or a Retry control. Pure-policy and import
boundary tests support that semantic proof. Existing continuation, compact
feedback, metadata and protected dbt/Source Import journeys remain preservation
evidence. No automatic retry, transport workaround, new provider/API contract,
Linux observation mechanism or CSS rewrite belongs to this recovery.

### Source Import Search Continuation Recovery

The existing `ListWarehouseConnectionSourceObjects` query is presented through
`IWarehouseSourceImportPort.listSourceObjectCatalog`. Search continuation failure
must preserve the requested opaque cursor, loaded objects, and selection. The
existing **Load more** action then retries that same page explicitly; it remains
disabled while the request is pending. A failed initial search has no cursor and
must not invent a continuation or start an automatic retry.

Previously, the failure transition cleared the cursor and removed the retry
action even though the query and first page were still available. Retaining the
cursor in the existing loader corrects that transition without adding another
request owner, command, or query. Existing connection scope and authorization
continue to govern every request.

```mermaid
stateDiagram-v2
  FirstPage --> LoadingContinuation: Load more with cursor
  LoadingContinuation --> RetryAvailable: Failure retains cursor and objects
  RetryAvailable --> LoadingContinuation: Explicit retry with same cursor
  LoadingContinuation --> Complete: Final page appended without cursor
```

`SourceImportCatalogPages.recovery.test.tsx` covers the dialog's failed
continuation, retry, retained selection, final-page completion, and initial-search
failure without a fabricated cursor. Task-specific RED/GREEN evidence belongs to
GitHub issue #3710.

### Component Relationships

```mermaid
flowchart LR
  Dialog[DbtProjectImportDialog]
  Validate[ValidateDbtProjectImport query]
  Import[ImportDbtProject command]
  Inspector[IDbtProjectImportInspectorPort]
  Analyzer[IDbtProjectAnalyzerPort]
  SourcePathPolicy[DbtProjectSourcePathPolicy]
  AuthorityPolicy[CanvasAuthoringAuthorityPolicy]
  AuthorityStore[ICanvasAuthoringAuthorityStore]
  ProcessStore[IDbtProjectImportProcessStore]
  Graph[ProjectDbtGraphFromFiles query]
  Source[ImportWarehouseSources command]
  Batch[IWorkspaceFileBatchMutationPort]
  Draft[WorkspaceGraphAuthoringDraft]

  Dialog --> Validate
  Validate --> Inspector
  Validate --> Analyzer
  Inspector --> SourcePathPolicy
  Analyzer --> SourcePathPolicy
  Dialog --> Import
  Import --> ProcessStore
  Import --> Inspector
  Import --> Analyzer
  Import --> AuthorityPolicy
  AuthorityPolicy --> AuthorityStore
  ProcessStore --> AuthorityStore
  Import --> Graph
  Graph --> AuthorityPolicy
  Source --> AuthorityPolicy
  Source --> Batch
  Source -. graph-draft only .-> Draft
  Source --> Analyzer
```

## Command And Query Rails

| Rail                       | Type            | DDD owner                          | Application port                          | Authorization                                              | Required negative evidence                                                                                                                                                                             |
| -------------------------- | --------------- | ---------------------------------- | ----------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ValidateDbtProjectImport` | query           | `DbtProjectImportValidationReport` | `ValidateDbtProjectImportUseCase.execute` | `workspace:files:view` in tenant/project/environment scope | unauthenticated, forbidden, traversal, symlink, unsupported/binary file, profiles/secrets, source limits, invalid dbt, runtime-artifact mutation, unsafe or source-shadowing runtime paths             |
| `ImportDbtProject`         | command         | `CanvasAuthoringAuthorityBinding`  | `ImportDbtProjectUseCase.execute`         | `workspace:files:save` in tenant/project/environment scope | rejected/tampered/stale receipt, occupied Canvas, concurrent graph-draft claim, authority conflict, reused idempotency key, replay after later file changes, projection or receipt-persistence failure |
| `ImportWarehouseSources`   | command, reused | authority-aware source import      | `ImportWarehouseSourcesUseCase.execute`   | `workspace:source-import:import`                           | file mode never writes draft; graph mode rejects file authority; equivalent post-publication retry deduplicates; batch conflict and rollback                                                           |
| `SaveWorkspaceGraphDraft`  | command, reused | `WorkspaceGraphAuthoringDraft`     | `SaveWorkspaceGraphDraftUseCase.execute`  | `workspace:graph-draft:save`                               | stale revision, idempotency mismatch, file-authority conflict, concurrent file-authority claim                                                                                                         |

`IWorkspaceFileBatchMutationPort` is an outbound Gateway. It is not a product
command or query rail.

## Validation And Import Sequence

```mermaid
sequenceDiagram
  actor User
  participant UI as DbtProjectImportDialog
  participant Validate as ValidateDbtProjectImport
  participant Inspect as Import inspector
  participant Analyze as dbt analyzer
  participant Import as ImportDbtProject
  participant Process as Import process store
  participant Graph as ProjectDbtGraphFromFiles
  participant Revision as Source revision reader
  participant Source as ImportWarehouseSources

  User->>UI: enter workspace-relative project root
  UI->>Validate: validate root
  Validate->>Inspect: inventory and security policy
  Validate->>Analyze: fresh isolated dbt parse
  Validate-->>UI: report plus accepted receipt
  User->>UI: confirm import
  UI->>Import: receipt, canvas id, conflict policy, idempotency key
  Import->>Process: find completed command by scope, canvas and idempotency key
  alt completed equivalent command
    Process-->>Import: original accepted result
  else first execution
    Import->>Inspect: revalidate current content
    Import->>Analyze: verify revision and analysis
    Import->>Process: acquire lease and atomically bind authority
    alt another live owner
      Process-->>Import: operation in progress
    else new or expired operation acquired
      Process-->>Import: lease token and persisted authority
    end
    Import->>Graph: first projection with this invocation's scoped analysis
    Graph->>Graph: resolve persisted authority and verify analysis scope and root
    Graph->>Revision: hash current canonical source set
    Revision-->>Graph: source revision must match analyzed snapshot
    Graph-->>Import: fresh projection
    Import->>Process: complete exact result under lease
    opt projection or completion failure
      Import->>Process: fail and compensate under the same lease
    end
  end
  Import-->>UI: command receipt
  opt accepted report declares source tables
    UI->>UI: preserve typed continuation across authority route remount
    UI->>Source: exact existing source targets plus governed connection
    Source->>Graph: refresh the same file-authoritative projection
    Graph-->>UI: one source node per declared table
  end
```

The import command owns one fresh analysis for its invocation. Validation's
internal evaluation returns the report and scoped analysis; its public query
returns only the existing report. The first projection reuses that server-owned
analysis only after resolving persisted authority and checking the current source
revision. It shares the ordinary graph query's projection policy. The ordinary
query continues to analyze freshly, and a completed import replays its receipt
before any inspection, analysis or revision read.

The source-revision gateway uses the analyzer's existing source-selection policy:
project configuration, source files and installed dependencies participate;
generated target/log output does not. Scope, path and traversal limits remain
enforced. A changed or unreadable revision fails the import and invokes its
existing lease-guarded compensation. This removes a second complete parse without
a cross-request cache, client-supplied analysis or relaxed request deadline.
The revision check observes current file content; it does not lock the filesystem
or establish stability of external profiles and credentials.

### Opening registered sources with dbt

The [protected source journey](https://github.com/dunay2/dvt/issues/2994#issuecomment-7895478476)
uses the workspace files already produced by `ImportWarehouseSources`.
In a graph draft the source definition is registered once per physical
identity. Placing it twice does not add a second table to the source file.

```mermaid
flowchart LR
  Register[Register PostgreSQL sources] --> Draft[Graph draft]
  Draft --> Preview[Reopen and preview an instance]
  Register --> YAML[Source declarations]
  Config[Project configuration] --> Validate[Validate from Code]
  YAML --> Validate
  Validate --> Import[Explicit import in a separate Canvas]
  Import --> Projection[Read the native manifest]
```

A user can supply a missing `dbt_project.yml` at the workspace root through
Templates. Code validates that root and imports it into a separate file-backed
Canvas. The manifest must name the registered sources and their physical
tables. Neither validating nor inspecting these files adopts the original
draft or changes its occurrences. Another granted project keeps its own
files, connections and draft. A bounded source sample belongs to the project
and connection selected for that instance.

This is the file integration in the
[dbt round-trip contract](../../../../planning/proposals/mandatory/frontend-and-ux/dbt-project-roundtrip-product-plan-20260527.md).
There is no second export command or automatic model execution.

The live source-import proof uses the shared compiled Web runtime. A single
client build covers both projects, reloads and the native dbt inspection.
The server owns a disposable profile for the leased database.

## File-Backed Source Import Sequence

```mermaid
sequenceDiagram
  actor User
  participant UI as SourceImportDialog
  participant Command as ImportWarehouseSources
  participant Authority as Authority store
  participant Batch as Workspace file batch gateway
  participant Analyzer as dbt analyzer
  participant Draft as Graph draft store

  User->>UI: select source objects
  UI->>Command: canvas id, idempotency key, and optional exact declared targets
  Command->>Authority: resolve binding
  alt graph-draft
    Command->>Batch: write source YAML
    Command->>Draft: append semantic source nodes under the shared authority lock
  else dbt-project-files
    alt exact targets supplied by dbt project import
      Command->>Batch: enrich each existing declared YAML table
    else ordinary source import
      Command->>Batch: write canonical source YAML below project root
    end
    Command->>Analyzer: refresh project
    Note over Command,Draft: no graph-draft write
  end
  Command-->>UI: authority-specific receipt
```

## Invariants

- The server resolves authority from persisted state; URL parameters cannot
  establish authority.
- Missing and mixed persisted authority are typed refusals. Graph-draft authority
  requires the Canvas to exist in the persisted graph-draft aggregate.
  `ImportDbtProject` may bind only an unoccupied Canvas id.
- The two persistence paths enforce that rule symmetrically: file-authority
  binding and graph-draft save acquire the same scoped transaction lock and
  revalidate the competing store before commit. A concurrent claim has exactly
  one winner.
- Importing an existing directory does not copy or normalize project files.
- Validation is a query and performs no persistent write.
- Import requires a validation receipt whose project revision and validation
  hash still match a fresh inspection.
- A successful import persists authority before reporting success and proves
  the first projection through that persisted authority.
- The first projection accepts only the current import invocation's valid
  analysis for the same tenant, project, environment and project root. It checks
  the source revision again after authority acquisition and never trusts a client
  receipt as an analysis result.
- A completed import persists its exact command result before responding. An
  equivalent retry replays that result before inspecting mutable project files;
  reuse of the same idempotency key for another command fails closed.
- One durable import operation owns the interval between authority binding and
  completed-result persistence. Starting the operation and binding authority
  happen in one PostgreSQL transaction.
- An active lease admits at most one projection/completion owner for an import
  operation. A retry may recover only after lease expiry; the previous owner
  can no longer complete or compensate after recovery changes the lease token.
- Completion wins over compensation. Compensation removes only the authority
  revision owned by the same operation and leaves a recoverable failed process
  record; a new attempt can bind the Canvas again without manual database work.
- File-backed Source Import writes only beneath the bound `projectRoot`.
- File-backed Source Import never calls the graph-draft save port.
- Graph-draft Source Import retains its current semantic behavior.
- Multi-file writes use one scoped batch gateway with preflight CAS,
  deterministic ordering, staging, rollback, and idempotency.
- The batch command identity describes the desired file mutation and expected
  path set. Expected revision values remain first-application CAS preconditions,
  so an equivalent retry after successful publication replays its receipt
  instead of conflicting with its own post-write revisions.
- `profiles.yml`, credentials, binary files, traversal, absolute paths,
  symbolic links, excessive files, and excessive bytes fail closed.
- One `DbtProjectSourcePathPolicy` resolves a typed directory partition for
  both inspection and analysis. Generated artifacts (`target-path` and
  `log-path`) are distinct from installed dependencies
  (`packages-install-path`).
- Non-source paths cannot resolve to the project root or shadow a
  configured source/resource path. Such projects fail validation rather than
  silently omitting source. Generated-artifact and installed-dependency paths
  also cannot overlap because one directory cannot have both lifecycle roles.
- Generated artifacts and installed dependencies are diagnosed explicitly in
  the compatibility inventory and excluded from imported project source and
  its source file/byte budgets. A separate inspected-file budget plus directory
  and depth limits still bound inventory traversal.
- The analyzer excludes generated artifacts but preserves materialized
  dependencies because `dbt parse` consumes package macros, tests, and models.
  It hashes and parses exactly that same isolated snapshot, so dependency
  changes affect project revision while generated output changes do not.
- Browser components consume typed ports and presentation models; they do not
  parse dbt, mutate files directly, or synthesize success.
- The [dbt source-binding continuation](https://github.com/dunay2/dvt/issues/4313#issuecomment-7893444326)
  belongs to the current session, tenant, project, environment, Canvas and
  project root. Session storage holds the declarations and prompt state without
  credentials. The declaration set is the retry payload. Whether to offer it
  automatically is a separate presentation decision.

  ```mermaid
  stateDiagram-v2
    [*] --> Prompt: ImportDbtProject with source declarations
    Prompt --> Prompt: reload before dismissal
    Prompt --> Manual: close without completing
    Manual --> Manual: reload or visit Code
    Manual --> PromptedByUser: Add source
    PromptedByUser --> Manual: close without completing
    Prompt --> [*]: successful file binding
    PromptedByUser --> [*]: successful file binding
  ```

  Only the matching request may dismiss or consume its continuation. After
  Cancel, the next explicit Add source uses exactly the same declarations.
  Failed submissions preserve the retry. Only successful file-authoritative
  Source Import consumes the declarations. A new import creates an independent
  prompt. Legacy continuations without a workspace identity cannot be
  attributed safely and have to be started again in the selected workspace.

- Exact binding requires complete and unique coverage of the validation report.
  Missing, ambiguous, duplicate, cross-database, stale, or userless connection
  matches fail closed before file mutation.
- Exact binding preserves the imported source name, table name, path, columns,
  tests, descriptions, tags, freshness, and unrelated metadata. It adds only
  the governed non-secret identity needed by later projection.

## Observability Ownership

The authority policy, PostgreSQL store, and runtime builder do not create an
independent telemetry vocabulary. They return typed command outcomes or fail
the protected-runtime startup. The owning import and graph-draft command
boundaries record those outcomes, while protected-runtime readiness owns
composition and migration failures. This delegation is explicit in Planning DB
rather than represented by duplicate adapter-level logs.

## Definition Of Done

1. Planning DB lists every component, owned file, relation, rail, test, and
   remaining gap for this slice.
2. `ValidateDbtProjectImport` and `ImportDbtProject` are implemented once in
   the canonical rail catalog; no synonyms remain active.
3. Contract tests reject malformed, stale, cross-root, duplicate, and
   graph-draft-shaped import payloads.
4. The local batch adapter proves no partial publication under injected
   failure and rejects stale expected revisions before mutation.
5. The authority and graph-draft stores prove scope isolation,
   compare-and-swap, idempotency-key mismatch behavior, and one-winner
   ownership under concurrent claims.
6. API tests prove validation is read-only, import is explicit, the first
   graph projection resolves persisted authority, and a completed command
   replays its original result after later project-file changes.
   Composition tests prove one parse per new import, no analysis or revision read
   on completed replay, fresh ordinary graph queries, and failure compensation
   for changed or unreadable content and mismatched analysis scope or root.
7. PostgreSQL process-store tests prove one active lease owner, expired-lease
   recovery, stale-owner rejection, completed-result precedence, mismatch
   rejection, and safe authority compensation after injected projection or
   result-persistence failure.
8. Analyzer and inspector tests prove the shared source/runtime partition,
   custom runtime paths, source-shadowing rejection, invariant hashes under
   runtime mutation, and explicit runtime inventory without source-byte charge.
9. Source Import tests prove both modes and prove zero graph-draft writes in
   file-backed mode.
10. Presentation tests prove validate-before-import, actionable diagnostics,
    disabled confirmation on rejection, and navigation from the real receipt.
11. A strict Cypress flow uses the protected API and real workspace files to
    import a dbt project, add a source, refresh the projection, and verify the
    graph draft did not gain that source.
12. Contracts, API, web, architecture, lint, typecheck, governance,
    feature-mechanization, and `pnpm verify:prepush` pass with no disabled rule,
    stub, fake adapter, placeholder, or hidden skipped check.

The protected workspace-file and Source Import adapters share required
tenant/project/environment parsing through `routeParserPrimitives.ts`. Its
existing typed scalar parsers own ID validation; the shared scope projection
preserves missing versus invalid reasons and tenant-first error precedence.
Each route retains its own authorization action and application port. The dbt
project parser keeps its distinct combined-query error contract.

## Project graph request identity

Flow, Code and SQL use the same `ProjectDbtGraphFromFiles` query. Read the
workspace selection, adapter, file authority and active reader once per query
identity. A different principal, file access, target or revision must not
reuse another identity's data. Preserve existing file invalidation prefixes
and the bounded cache for a still admitted reader.

The query port conveys the captured workspace and cancellation signal to the
HTTP adapter. The URL, workspace headers and the single allowed authentication
retry must name the same workspace. Cancellation applies to credential refresh
and response handling too. Discard stale responses even if a transport ignores
cancellation. A real failure for the current reader still follows the
localized error path. Validate the response schema and matching Canvas and
project root before exposing a graph. The API remains responsible for checking
the workspace and `workspace:files:view` against the authenticated principal.

### Model field order

For [#4039](https://github.com/dunay2/dvt/issues/4039#issuecomment-7903211459),
`ProjectDbtGraphFromFiles` and `AnalyzeSelectedDbtModel` read the model
columns in the sequence supplied by the native dbt manifest. The same
sequence participates in analysis identity and placement compatibility.
A reordered file contract requires review before reuse of its field IDs.
PostgreSQL may return the compiled SELECT in another order. Match that
descriptor by name and emit the fields in declaration order.

```mermaid
flowchart LR
   M[Model declaration] --> D[Ordered fields and identity]
   S[Compiled SELECT] --> P[PostgreSQL descriptor by name]
   D --> B[Bind current fields]
   P --> B
   B --> F[Preview and publish the same plan]
```

The previous adapter sorted model fields alphabetically. Exclude its
persisted compilations through the private cache key version on rollout.
A saved placement with an incompatible sequence stays unchanged and must
be reviewed against the current declaration. Existing source selection,
authorization, field comparison and result-type checks still apply.

## Catalogue File Inspection

Clicking a file-backed model in the project catalogue uses the existing
`InspectCanvasNode` intent with its real binding and unique ID. It never calls
the executable definition factory or registers a draft node. The right panel's
conditional adapter reuses the existing scoped project query/cache and canonical
file projection. Its query root comes independently from the current
`workspaceCommands.projectRoot`, shared with the catalogue and Code owner; only
then may current scope, binding/root/Canvas and resource membership admit the
requested target. A foreign/stale request cannot choose its own authority.

The existing workbench receives actual read-only file metadata and
`dbt-project-files` Code contributions. No graph-draft Code fallback, semantic
editor, Transform SQL execution context or replacement of the main catalogue
array is introduced. The canonical-only Inspector branch gains no file-query
provider requirement. Existing pending/unavailable and file-inspector continuity
rules remain authoritative.

The existing file workbench session owns async handoff. It captures both editor
handles and the current owner before waiting, revalidates mount, owner generation,
latest intent and resource membership after each await, and keeps Code open/path
state tagged to that owner. Cancellation, rejected flush, newer intent,
A-to-B-to-A scope changes or unmount cannot select/open/close or flush another
owner's editor. Failures remain visible through the existing caller rather than
an ignored promise. This is local UI state, not a new store or product rail.
[Inspection and handoff design](https://github.com/dunay2/dvt/issues/3765#issuecomment-6729355692).

## Connection Management And Import Entry

The existing Wizard accepts an independent typed entry request:
`manage-connections`, or `import-sources` with optional initial selection and
placement. Management is not a fictitious `SourceImportInitialSelection` variant.
It opens Connections without inheriting a previously selected object or dbt
binding, and uses the existing `IWarehouseSourceImportPort.createWarehouseConnection`
command and actual credential-reference form. The existing import entry retains
object browsing, dbt-source-binding continuation and guarded placement.

The existing dialog owns the current opening request. The Wizard's current
request and granted workspace scope admit UI transitions after asynchronous work;
late results cannot advance or notify a superseding entry. Import continuation
is consumed only for the matching current import request. Existing connection
cache receipt handling, validation and authorization failures remain visible.
The existing `TestWarehouseConnection` adapter also receives that request owner,
rather than treating an unchanged selected connection or prefill as proof of the
same opening. A late connection-test success or failure cannot publish into a
new opening that reuses the same selection; its existing request machine still
owns cancellation.
Management at Connections does not query physical source objects when a
connection is selected or created. The existing
`ListWarehouseConnectionSourceObjects` query is enabled for management only by
explicit navigation to Browse or another object-oriented section. Ordinary
import retains its existing discovery and prefill behavior. Configuration, object
discovery and the explicit connection test remain separate intents.
This is a presentation/session correction, with no backend migration or duplicate
connection configuration.
[Entry rationale](https://github.com/dunay2/dvt/issues/3765#issuecomment-6729712973).

### Resolve A dbt Profile In The Active Environment

The server supplies the dbt profile and verifies its connection in the
authorized environment's catalog. The configured connection ID takes
precedence. If that ID is absent, a single connection verified against the
same profile can provide the workspace binding. Several matching connections
require an explicit configuration decision. An existing configured connection
with an invalid binding blocks execution.

The projected connection ID is captured in Preview provenance. StartRun
resolves the binding again and checks it against the persisted Preview before
building a bundle or dispatching a run. A different connection requires a new
Preview. Problems shows why the current profile could not be bound.

The admitted project revision and target participate in Preview plan identity
even when the models declare no public run parameters. StartRun verifies
the recorded binding before resolving the bundle. A revision without parameter
values uses dbt's native defaults, and existing plans remain readable.

The Model link in Runs resolves the recorded selection against the active
workspace and opens the current file in the dbt inspector. The inspector
offers a return to the original diagnostics after a failure or to the result
after a successful run. This link requires permission to view the run and a
match between the visible model, the stored binding and the route. Editing
the current file never changes the historical diagnostic.

### Historical dbt attempt diagnostics

[GH-2474](https://github.com/dunay2/dvt/issues/2474#issuecomment-7887759562)
adds one explicit query to the existing Run timeline for file-backed projects.
The terminal Step owns its outcome. Reopening historical evidence reads neither
the current project nor the warehouse.

```mermaid
flowchart LR
  Run[StartRun] --> P[Temporal dbt plugin]
  P -->|current result| S[Terminal Step]
  P -->|bounded native classification| C[Existing artifact store]
  C -->|diagnostic reference| S
  S --> T[GetRunEvents]
  T -->|open detail| Q[ReadDbtStepEvidence]
  Q -->|server-selected reference| C
```

| Responsibility  | Decision                                                                                            | Constraint                                                                                                                                                     | Proof                                                                                            |
| --------------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Process adapter | Consume dbt JSON lines as the process runs. Keep the native status and run results checks.          | 8 KiB per line, up to 100 classified events and 64 KiB per artifact. Drain excess and signal truncation.                                                       | Stream boundaries, Unicode, cancellation, oversized output and invalid records.                  |
| Step adapter    | Attach an optional diagnostic reference to the existing terminal Step, independently of its result. | Preserve the execution activity attempt and the logical attempt. Keep the emitter attempt separate. Diagnostics unavailable on capture or publication failure. | Success, test warnings, failures, retries and failed persistence.                                |
| Run read model  | ReadDbtStepEvidence through the protected Run events API.                                           | Authorize the Run and verify tenant, project, environment, event, Step, plan, outcome, attempts and digest. Reject forged locations and stale scope.           | Authorization refusal, substituted or incomplete artifacts, reload and explicit keyboard access. |

The browser requests one event by Run ID and sequence. The server derives all
artifact identity from the admitted event. Only typed diagnostic categories,
times, counts and reviewed native codes are visible. Discard command arguments,
arbitrary messages, SQL, file paths, rows, variables, credentials and provider
error text. When the run parameter policy suppresses native output, preserve
that policy and expose only permitted result metadata. Telemetry has no role
in the result. There is no new event feed or diagnostic database.

### Historical project revision

The [model link in Runs](https://github.com/dunay2/dvt/issues/4314#issuecomment-7901847544)
uses the selected IDs, step types and file binding in the retained plan.
A normal model run records `DBT_MODEL`. A named build changes its selected
model closure to `DBT_BUILD`. Accept the latter only for a matching build
with its target present. Preserve the plan order, including on failure.
Metadata operations, unselected steps and a foreign scope cannot provide a
model link. Opening a model never submits the plan again.

The [file revision exercise](https://github.com/dunay2/dvt/issues/4314#issuecomment-7900825005)
uses GetRunSnapshot, GetRunStatus and GetPlanRecord. Run history used to
project only the canonical plan digest and Git evidence. Model navigation
separately decoded stored inputs with the request schema. That lost the
selection when the server had bound private dbt variables.

```mermaid
flowchart LR
  Run[Authorized Run metadata] --> P[Scoped PlanRecord]
  P --> S[Validate stored provenance]
  S --> M[Selected model steps]
  S --> A[Public file digest or Git evidence]
  M --> R[GetRunSnapshot]
  A --> R
  R --> H[Runs and Provenance]
```

The retained plan owns this answer. Validate ownership and the stored
declaration once in the application projection. Keep the public Preview
input strict. A dbt file declaration contributes only
`provenance.authoring.dbtProjectContentSetSha256`. The selection uses
the existing model binding and the intersection with actual model steps.
Effective variables, analysis inputs, connection references and credentials
stay private. Legacy Git artifacts retain their own paths and revisions.
Missing or incompatible authoring evidence leaves the plan identity
available without inventing a revision.

Two runs of the same files may use different parameters and different plans.
A changed project may have a different file digest even after restoring the
original model. Compare each displayed value with the admitted content set
for that Run. Reopening historical evidence requires no Git checkout, file
read, Preview, Run or warehouse query.

The Runs client checks optional evidence independently. It uses the same
status, materialization and summary schemas as the other adapters. A negative
row count, an invalid diagnostic pointer or a partial control pair cannot
hide a valid revision. Previous Git-only records may omit either artifact.
A record that mixes two authorities never contributes an authoring identity.

### Orchestrate an admitted Run with Apache Airflow

[Lesson 13](https://github.com/dunay2/dvt/issues/4314#issuecomment-7901499852)
separates the provider's DAG run, its task attempts and Raven's Run.
Today Flow can submit the plan directly. The optional native exercise
hands the same admitted plan reference and selection to an isolated DAG.
The provider calls StartRun and reads GetRunStatus. It has no database
credentials or access to the project directory.

```mermaid
flowchart LR
  Flow --> PreviewPlan
  PreviewPlan --> Direct[Existing Flow submission]
  PreviewPlan --> Task[Airflow task with a fixed request]
  Task -->|First 202 discarded| Retry[Retry same task]
  Retry -->|Same principal, body and key| StartRun
  StartRun --> R[Single Run]
  R --> Read[Status and file evidence]
  Read --> UI[Reopen from Runs]
  Read --> DAG[Airflow terminal state]
```

A fresh logical submission gets a fresh idempotency key before any attempt.
Keep the key and request unchanged across retries. A transport retry that
recovers a receipt must return the original Run. A terminal dbt failure
must fail the DAG without retrying publication. Compare the approved file
and plan digests with the Run, then inspect its receipt and physical table
in Raven. The exercise runs the real DAG locally with
[dag.test](https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/debug.html).
It does not deploy a scheduler or configure an operator account.

### Historical test rows

[GH-4313](https://github.com/dunay2/dvt/issues/4313#issuecomment-7888571756)
separates the permission to read an event from the permission to read data.
A project opts in per PostgreSQL data test. For example, a singular test can
select a stable key and the numeric discrepancy for this invocation.

```sql
{{ config(store_failures=true, meta={'raven_sample_columns':['order_id','amount']}) }}
select '{{ invocation_id }}' as _raven_invocation_id, order_id, amount
from {{ ref('orders') }} where amount < 0
```

```mermaid
flowchart LR
  P[Authorized StartRun] --> T[Native dbt test]
  T -->|single confirmed failure| V[Match manifest, result and invocation]
  V -->|bounded read of stored table| S[Protected sample artifact]
  S -->|private reference| E[Existing attempt evidence]
  R[Run detail] -->|explicit read| A[Run event grant and data grant]
  A -->|current scoped connection| E
  E -->|matched digest and attempt| S
```

| Responsibility | DDD owner and boundary                                                                                                                                                     | Controls and proof                                                                                                                                                                                                                                                 |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Capture        | dbt plugin and worker, within the admitted StartRun. Use the existing verified PostgreSQL target and artifact publisher.                                                   | Only a failed test with an exact native identity, table storage and the current invocation marker. A later test replacing the table cannot become the prior sample.                                                                                                |
| Read           | `ReadDbtTestFailureSample` in Runs through `IReadDbtTestFailureSample` and `GET /runs/:runId/events/:runSeq/dbt-failure-sample`. The read model is `DbtTestFailureSample`. | Authorize runLogsView and workspaceSourceImportView for one principal in the same tenant, project and environment. Verify the current catalogue connection and immutable plan, step, invocation and attempt. Reject mismatched scope, grants, bytes or identities. |
| Present        | Explicit action in the existing diagnostic.                                                                                                                                | Never poll, re-run SQL or read the current table on reopen. Report unavailable evidence honestly. Reopen after correction and compare with the original rows.                                                                                                      |

Choose up to eight named numeric, date or boolean columns. The captured
sample contains at most ten rows and its artifact fits in 16 KiB. Preserve
decimal values as strings. Free text and arbitrary SQL are excluded.
The failure count may use a custom dbt calculation and can differ from
the number of sampled rows. A failed or unsupported sample cannot affect
the dbt result. Ordinary logs contain neither row data nor a locator.

## Native unit tests

`ProjectDbtGraphFromFiles` projects a manifest's `unit_tests` separately
from data tests. The model under test and the fixture definition stay in
the versioned project. The inspector can display the number of inputs and
the number of expected rows when declared as lists. These counts describe
the fixture. The adapter reports its own row count on execution.

```mermaid
flowchart LR
  YAML[Project files] --> Manifest
  Manifest -->|unit_tests| Test[Unit test]
  Test -->|test_target| Model[Model under test]
  Test -->|explicit selection| Preview[PreviewExecutionPlan]
  Model -->|verify compiled model| Preview
  Preview -->|one DBT_TEST| StartRun
  StartRun -->|dbt test| Receipt[ReadDbtStepEvidence]
```

| Boundary        | Responsibility                                                                                                                                                  |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| File projection | Preserve the unit identity, path and model edge. Exclude fixture values from the read model.                                                                    |
| Planner input   | Select a unit test explicitly. Its target edge conveys lineage only. A unit test on its own must never schedule the model or write its output.                  |
| Preview         | Verify the admitted revision, the same native test, the compiled model and a unique intersection of package, resource type, file and FQN.                       |
| Run             | Reuse the authorized connection, the test operation, the native result identity and the attempt evidence. Keep stored failure sampling exclusive to data tests. |

[Design and alternatives](https://github.com/dunay2/dvt/issues/4313#issuecomment-7889098523)
cover the negative tests and scope. The same workspace, preview, Run and
diagnostic permissions apply throughout the journey.

## Native commands for one selected resource

[The command matrix](https://github.com/dunay2/dvt/issues/4313#issuecomment-7889510452)
extends the file-backed preview. Flow asks for the operation and a named
target. The ordinary graph selection remains available when the user
returns to the default mode. This choice is scoped to the current
projection. A missing target, changed revision or unavailable profile
blocks admission.

```mermaid
flowchart LR
  Files[Versioned files] --> Manifest[Native manifest]
  Manifest --> Default[Existing resource selection]
  Manifest --> One[Explicit command and one root]
  Default --> Plan[PreviewExecutionPlan]
  One --> Plan
  Plan --> Check[Recompute authorized closure and compile]
  Check --> Run[StartRun]
  Run --> CLI[Temporal dbt plugin]
  CLI --> Artifacts[Invocation-local native artifacts]
  Artifacts --> Report[ReadDbtStepEvidence]
```

| Command                   | Scope admitted from the manifest                                                                                                                                                                                             | Receipt                                                                                                                                                                           |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BuildDbtResource`        | One materialized model and its materialized model ancestors. Each step uses `dbt build` with an exact selector and `--indirect-selection empty`. Ephemeral models compile inline. Seeds and tests retain explicit selection. | The matching model result from `run_results.json`.                                                                                                                                |
| `CheckDbtSourceFreshness` | One physical source with a loaded-at field and at least one native freshness threshold. The selected file and source identity must survive compilation.                                                                      | The matching `sources.json` result, age, check time and maximum loaded timestamp. An expired source with status `error` fails the Run.                                            |
| `GenerateDbtResourceDocs` | One materialized model. The command can inspect an existing relation without building it.                                                                                                                                    | A selected model in `catalog.json` matching the native manifest for the same invocation, including physical columns and types. Compile results alone cannot satisfy this request. |

The browser can only name the command and resource. It cannot provide
a CLI program, flags, paths or selector text. Preview binds the command
and target to the revision and execution environment. The API derives
the authorized graph again, checks its closure and binds the literal
selectors. The worker verifies the selected identity before dispatch.
The existing plan, Run and log permissions apply in the same tenant,
project and environment.

The attempt diagnostics contain only bounded facts. Render project
descriptions and doc blocks through the authorized manifest projection.
Keep raw artifacts, SQL, database credentials and worker output private.
No command is triggered by displaying or refreshing Flow.

The new operation kinds are reserved for a file-backed request with
an exact selector. Generic graph topology alone cannot admit them.
Run recovery checks the command, all step identities and the invocation
digests bound to the selected revision.
Freshness eligibility travels with the negotiated physical relation binding.
The server requests that binding both before and after compilation.
Earlier graph clients retain their original wire shape.

## Install approved local macro packages

[The installation decision](https://github.com/dunay2/dvt/issues/4313#issuecomment-7889898921)
adds the explicit `InstallDbtProjectPackages` action before validation.
The caller needs both file read and file write access to this tenant,
project and environment. Opening an existing graph or importing a project
does not run the installer. Existing projects with dependencies already
installed retain their original file-authority checks.

```mermaid
flowchart LR
  Project[Project files] --> Install[Explicit install]
  Install --> Scope[Scope, inventory and operator approval]
  Scope --> CLI[Isolated native dbt deps]
  CLI --> Lock[Verify lock and package identity]
  Lock --> Publish[Workspace file batch]
  Publish --> Check[ValidateDbtProjectImport]
  Check --> Import[ImportDbtProject]
  Project --> Check
```

The supported declaration is a local macro package under
`vendor/<package>` with a version in its `dbt_project.yml`. The operator
approves the package name, version and content outside the project.
The server rejects unsupported installation paths, secret files, linked
files, external sources, transitive dependencies and packages that do
not match the approved content. A native lock pins the local declaration.
The separate operator approval pins the version and actual bytes.

Run dbt in a disposable, profile-free directory with only the validated
package inputs and fixed installer configuration. Verify that native
resolution selected exactly the approved packages. Publish verified
regular files into `dbt_packages` and the lock through the existing
batch mutation port with expected inventory and file revisions.
A changed input or conflicting installed file requires review. A repeat
with identical inputs must leave the same files and lock. A later
import analyzes these installed bytes with the normal project and
execution permissions.

### Configure the operator allowlist

Use `DVT_DBT_APPROVED_LOCAL_PACKAGES` on the API. Supply a JSON array
of exact `name`, `version` and lowercase `sha256` records. An empty
list or missing setting denies installation. Never accept these values
from a browser request or from project YAML. Review the macro code
before adding an approval. Remove the approval to stop new installs.
Already imported revisions retain their execution policy.

Supported packages use lowercase names, an explicit semantic version,
`config-version: 2` and one or more UTF-8 SQL files in `macros/`.
Use `packages.yml` at the project root and the default installation
directory. For example, declare one approved package as follows.

```yaml
packages:
  - local: vendor/raven_metrics
```

From the reviewed package directory, this example computes the digest
over its relative paths and exact UTF-8 bytes. The sorted array uses
forward slashes and compact JSON. A changed line ending changes the
approval. Resolve only regular files in a clean tree.

```python
from hashlib import sha256
from pathlib import Path
import json

root = Path(".")
paths = sorted(root.rglob("*"), key=lambda path: path.as_posix())
if any(path.is_symlink() for path in paths):
    raise ValueError("Review regular package files only")
entries = [[path.as_posix(), sha256(path.read_bytes()).hexdigest()]
           for path in paths if path.is_file()]
print(sha256(json.dumps(entries, separators=(",", ":")).encode()).hexdigest())
```

Open **Import dbt project**, enter the root and choose **Install packages**.
Check the resolved versions and lock fingerprint. Validate the project
again before importing. If a lock or installed file differs, review
the project files in version control. The installer will not overwrite
either or remove unlisted files.

## Compile a standalone SQL analysis

[The file analysis decision](https://github.com/dunay2/dvt/issues/4313#issuecomment-7890859031)
adds the `CompileDbtAnalysis` query. An analysis is a SQL file identified
by the native manifest for the active project. Its name, file path and
dependencies belong to the file catalog. The execution graph continues
to contain only resources eligible for the existing planning workflow.

```mermaid
flowchart LR
  Files[Saved project files] --> Parse[Native manifest]
  Parse --> Graph[Existing executable resources]
  Parse --> Catalog[Analysis files]
  Catalog --> Code[Open file in Code]
  Code --> Check[Verify scope, file revision and target]
  Check --> Analyze[Compile exact manifest selection]
  Analyze --> Receipt[Compiled SQL and dependencies]
  Receipt --> Code
```

Open an analysis in the file editor and choose **Compile analysis**.
Save local changes first. The query requires scoped graph and file read
permissions, an accepted file authority and a verified target. The
server derives the selector from the manifest, verifies the selected
file bytes and checks the project revision again after compilation.
A successful process that selected nothing cannot produce a receipt.
The result shows the compiled SQL, its source file and the referenced
resources. Changing the file, project, authorization or saved revision
retires the result.

The query uses the managed dbt analyzer. It never submits a plan,
materializes the analysis or executes the returned SQL. Native dbt
compilation evaluates project macros with the configured profile.
Use reviewed projects and least-privilege profiles.

## Inspect a model compiled for a preview

[The preview decision](https://github.com/dunay2/dvt/issues/4313#issuecomment-7892251828)
keeps the existing `PreviewExecutionPlan` command as the owner of the
model compilation. In Code, **Compile** requests the SQL of the open
model. An authorized reader can inspect it, close the dialog and reopen
it for the same accepted preview. `AnalyzeSelectedDbtModel` continues to
own file references and the separate query for reading a model output.

```mermaid
flowchart LR
  Code[Saved file and confirmed values] --> Request[PreviewExecutionPlan]
  Request --> Auth[Run plus graph and file read grants]
  Auth --> Gate[Native dbt compilation]
  Gate --> Verified[Recheck project, target and file identity]
  Verified --> Persist[Admit the existing execution plan]
  Persist --> Accepted[Accepted preview]
  Verified --> SQL[Selected model SQL in memory]
  SQL --> Accepted
  Accepted --> Dialog[Code inspection]
  Persist --> Start[Separate StartRun action]
```

The optional request names one explicitly selected file model and its
saved digest. It carries no SQL or selector expression. The server
binds the native result to the file, the project revision and the same
typed values used to admit the preview. It returns bounded SQL and
dependency identities only with the accepted response. Denials, invalid
plans, other authority modes, ambiguous selections and stale inputs
produce no SQL. The SQL stays out of graph nodes, the plan, Run inputs
and the operation log.

Code discards the result when its authority, scope, revision, file,
grants or confirmed parameters change. A parameterized Run continues to
obtain a fresh preview on submission. A standalone analysis follows
the separate read-only action described above.

### Parameterized step diagnostics

[An end-to-end parameterized Run](https://github.com/dunay2/dvt/issues/4313#issuecomment-7892668199)
identified a silent diagnostic stream. `StartRun` already owns the
invocation values. The Temporal dbt plugin chooses the log level at the
point where a private structured capture is available. Without that
capture a parameterized invocation keeps console output suppressed.

With capture, dbt writes JSON events to the child pipe. The worker
keeps `--no-print` and disables log files. The classifier accepts only
bounded event identities, times, codes and levels. It discards messages,
SQL, parameters and credentials, drains stdout and ignores stderr.
`ReadDbtStepEvidence` reads the published attempt under its existing
scope. A parameterized model and its dependencies retain native events on
success and failure. Empty event collections are never filled with
synthetic messages.

## PostgreSQL and Python models

[Admission decision for the PostgreSQL profile](https://github.com/dunay2/dvt/issues/4314#issuecomment-7899573676)
covers the negative case in the [dbt Python exercise](https://github.com/dunay2/dvt/issues/4314).
The [dbt Python model guide](https://docs.getdbt.com/docs/build/python-models)
makes support dependent on the platform. A successful parse establishes
dependencies. It cannot grant an execution capability.

- **Initial import.** ValidateDbtProjectImport and ImportDbtProject keep their
  existing inventory rules. A Python file rejected as `dbt_project_file_unsupported`
  keeps its workspace path and an actionable diagnostic. Binary and secret file
  diagnostics keep precedence. The inventory never exposes or executes the Python source.
- **Existing authority.** A synchronized project can acquire a Python model
  after adoption. ProjectDbtGraphFromFiles preserves the model, native identity
  and edges. A Python payload is never presented as compiled SQL.
- **Selection.** For a PostgreSQL target, the execution graph identifies each
  Python model and its downstream dependencies by native ID, before ephemeral
  nodes are folded or a single-resource command narrows the graph.
  BuildDbtPlannerGraphSource and ObservePlanRunReadiness explain blocked
  selections in Flow and Code. A separate SQL branch remains selectable.
- **Admission.** PreviewExecutionPlan recomputes compatibility from the
  authorized revision and target, including BuildDbtResource and
  GenerateDbtResourceDocs. A blocked selection fails before native compilation
  and plan persistence, even when submitted directly. Browser hints confer
  no authority. The v1 wire contracts, StartRun and workspace file grants are
  unchanged.

Acceptance covers initial rejection, independent SQL, direct and indirect
consumers, tests, ephemeral nodes, a shared ancestor and a submitted selection
that attempts to omit its dependency. A local rejection does not certify
Snowpark execution.

## Explicit Non-Goals

- ZIP, Git, and dbt Cloud import adapters.
- File-backed Preview or Run; those belong to phase 4.
- General visual mutation of imported SQL or YAML.
- Graph-draft adoption or authority conversion; that belongs to phase 7.
- A second Source Import command.
