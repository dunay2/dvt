---
title: Frontend Command And Query Rail Inventory
status: Active
owner: Web / Architecture
last_reviewed: 2026-08-06
---

# Frontend Command And Query Rail Inventory

## Purpose

This document is a human-readable frontend rail overview for `apps/web`.
Planning DB is the formal command/query inventory; this page cannot add,
rename, or reclassify a rail.

The inventory does not create new behavior. It names what the frontend already
consumes, where rails are repeated, where documentation drift exists, and which
commands or queries are still needed for a mature end-to-end workflow.

## Governing Sources

- `docs/architecture/command-query-rail-governance.md`
- `docs/architecture/reference-architecture.md`
- `docs/architecture/fowler-opportunity-planning-governance.md`
- `docs/architecture/components/web/index.md`
- `docs/architecture/components/web/frontend-data-boundary-architecture.md`
- `docs/architecture/components/web/graph/canvas-workbench-command-query-catalog.md`
- `pnpm planning:db:query command-query-rails --filter Web --no-refresh`

## Status Vocabulary

- `implemented-api`: frontend port calls a protected backend/API rail.
- `implemented-local`: frontend rail is intentionally local presentation state.
- `implemented-projection`: frontend projects another authoritative rail into a
  route-specific read model.
- `partial-ui`: backend or port exists, but the route does not expose a complete
  user command.
- `fail-closed`: frontend exposes an unavailable posture instead of calling a
  missing or unsupported rail.
- `gap-needed`: a mature workflow needs the rail, but it is not implemented as
  a frontend command/query.

## Workbench Explorer

### `SelectWorkbenchExplorer`

- Owner and command port: Web workbench presentation, select a panel in the
  local `WorkbenchExplorerSelection` for one retained document (#4277).
- Adapters: Canvas, Model and SQL docks. Catalogue, connection, file history
  and run readers retain their own query ports. The dock has no navigation,
  editor mutation or execution authority.
- Scope: reset on principal or workspace changes. Keep the document outside
  the panel lifetime. Request run and file data only when visible.
- Negative cases: failed reads cannot show stale details. Collapsing the dock
  or moving between panels cannot reopen a document, execute SQL or reset
  the catalogue search. A new principal cannot observe the previous account's
  cached runs, connection list, file tree or Git history while reads are pending.

## Runtime And Session Rails

### `RetainSqlWorksheetDraft` and `GetSqlWorksheetDraft`

- Type: command and query, respectively.
- Owner: Web SQL authoring, `SqlWorksheetDraft` and its editor read model.
- Application port: retain or recover the editor buffer for the active session.
- Frontend surfaces: the standalone SQL worksheet and the Canvas SQL console.
- Scope and authorization: partition by authenticated principal, tenant,
  project, environment and editor. Discard the cache when the principal changes.
- Persistence: memory for the lifetime of the browser tab. File saves, SQL
  execution and execution history keep their existing ports.
- Negative tests: switching workspace or principal cannot recover another draft.
  A transfer requires confirmation before replacing different SQL. Executions
  and result rows do not become part of a draft.

### `ConfigureApplicationLanguage`

- Type: command.
- Status: `implemented-local` once the CUX1/WUX1 convergence slice lands.
- Owner: `ApplicationLanguagePreference` value object.
- Frontend surfaces: the application-language preference store, shell copy
  presenters, and the Canvas View menu contribution.
- Scope and authorization: browser-local presentation preference only. It does
  not alter tenant, project, environment, graph, run, or authenticated-session
  authority.
- Persistence: a validated `en | es` value may be stored locally; unsupported or
  unreadable values fall back to the supported browser/document language and
  then English.
- Negative tests: unsupported persisted locale, unavailable storage, reactive
  copy update without reload, and no protected API call on language change.

### `GetRuntimeSession`

- Type: query.
- Status: `implemented-api`.
- Owner: runtime session admission.
- Frontend surface: protected route session context.
- Backend surface: `GET /session`.
- Notes: login failure states must remain explicit; the frontend must not
  invent an authenticated bearer session.

### `GetEffectiveWorkspaceContext`

- Type: query.
- Status: `implemented-api` for backend context and `implemented-local` for the
  presentation snapshot consumed by `SessionContextPort`.
- Owner: protected runtime workspace context.
- Frontend surface: `SessionContextPort`, `createSessionContextPort`.
- Backend surface: `GET /workspace/context`.
- Drift risk: the UI has several controls that imply workspace selection, but
  the formal frontend command to switch an existing workspace scope is not
  named.

### `GetRuntimeCapabilities`

- Type: query.
- Status: `implemented-api`.
- Owner: runtime capability read model.
- Frontend surface: `CapabilitiesPort.loadCapabilities`.
- Backend surface: `/capabilities`.
- Notes: governed by ADR-0056; browser-local fallback must not define runtime
  capability semantics.

## Project Onboarding Rails

### `ListProjects`

- Type: query.
- Status: `implemented-api`.
- Owner: project onboarding catalog.
- Frontend surface: `ProjectOnboardingService.listProjects`.
- Backend surface: `GET /projects`.
- Notes: used before a workspace context exists; session headers are not used
  for this first-use catalog call.

### `CreateProject`

- Type: command.
- Status: `implemented-api`.
- Owner: project aggregate.
- Frontend surface: `ProjectOnboardingService.createProject`.
- Backend surface: `POST /projects`.
- Notes: command carries an idempotency key generated at the frontend adapter
  edge.

### `UpdateProjectDescription`

- Command owned by the project aggregate. The authenticated adapter is
  `PATCH /projects/:tenantId/:projectId/description`, with `description` and
  `expectedRevision`. The receipt names the project, stored description and revision.
- `GET /projects?include=metadata` projects the description, metadata revision and effective
  `project:update` permission from the same grants snapshot that admitted the project.
  Clients requesting the original catalog receive its strict v1 shape.
  `CreateProject` accepts an optional description.
- `UpdateProjectDescriptionUseCase` requires project-scoped authorization and
  `IProjectOnboardingRepository.updateProjectDescription` rechecks the grant
  under lock before comparing the revision. All environments share the
  `projects` row keyed by tenant and project. Empty text clears it.
- Negative cases cover missing authentication, denied or revoked grants,
  missing projects, stale revision and invalid input.

```mermaid
flowchart LR
  General[Project General] -->|UpdateProjectDescription| Auth[Project grant]
  Auth -->|Recheck grant and revision| Record[(projects)]
  Record -->|ListProjects| General
```

### `SelectWorkspaceScope`

- Type: command.
- Status: `implemented-local`.
- Owner: workspace scope selection command.
- DB-first authority: `WEB-SCOPE-SELECTION-20260605` and
  `WEB-SCOPE-SELECTION-RELATIONS-20260605`.
- Frontend surfaces: `WorkspaceScopeSelectionPort`,
  `createWorkspaceScopeSelectionPort`, `ShellWorkspaceScopeSelector`, and
  `SessionContextPort`.
- Backend authority read model: `GetEffectiveWorkspaceContext`.
- Notes: the command accepts only tenant/project/environment scopes present in
  server-granted `availableWorkspaces`; rejected selections leave the current
  session projection unchanged.
- Negative tests: unavailable workspace scope, unresolved server context,
  protected workspace-file requests before grant resolution, and source import
  before grant resolution.

### `CreateProjectEnvironment`

- Command in Project Administration. `ProjectEnvironment` is a project-owned
  identity keyed by tenant, project and environment.
- `CreateProjectEnvironmentUseCase.execute` uses the project-onboarding
  repository through the protected `POST /projects/:tenantId/:projectId/environments`
  adapter. The Environments tab submits the command and refreshes
  `GetEffectiveWorkspaceContext` while the current allowed selection remains active.
- `project:update` is checked before work and against the same principal's locked
  grants in the write transaction. The new environment is recorded with its
  project foreign key and unique identity. The caller receives an environment
  grant with no new action permissions; existing project and tenant actions
  still apply. The registry and grant commit together.
- Negative cases cover unauthorized or revoked project access, unsafe names,
  missing projects, and environments taken by another principal. Repeating the
  same creation for an already granted environment is idempotent.

## Workspace Graph Draft Rails

### `GetWorkspaceGraphDraft`

- Type: query.
- Status: `implemented-api`.
- Owner: workspace graph draft read model.
- Frontend surfaces:
  - `IWorkspaceGraphDraftAuthoringPort.readGraphDraft`;
  - `IWorkspaceGraphSnapshotQueryPort.getGraphSnapshot`;
  - `useWorkspaceGraphForViewQuery`.
- Backend surface: `GET /workspace/graph/draft`.
- Repetition: the frontend has an envelope-preserving authoring read and a
  projected graph snapshot read over the same backend rail. This is acceptable
  only if the projection split stays documented.

### `SaveWorkspaceGraphDraft`

- Type: command.
- Status: `implemented-api`.
- Owner: workspace graph draft aggregate.
- Frontend surface: `IWorkspaceGraphDraftAuthoringPort.saveGraphDraft`.
- Backend surface: `PUT /workspace/graph/draft`.
- Notes: owns revision, idempotency key, schema-version rejection, and
  conflict posture. Canvas autosave and import flows must reuse this command.

### `GetWorkspaceGraphSnapshot`

- Type: query.
- Status: `implemented-projection`.
- Owner: frontend graph snapshot read model.
- Frontend surface: `IWorkspaceGraphSnapshotQueryPort.getGraphSnapshot`.
- Backend rail: `GetWorkspaceGraphDraft`.
- Notes: this is a projection query, not a separate backend product rail.

## Workspace File And Artifact Rails

### `ListWorkspaceFiles`

- Type: query.
- Status: `implemented-api`.
- Owner: workspace file tree read model.
- Frontend surfaces:
  - `IWorkspaceFilesQueryPort.listFiles`;
  - `useWorkspaceFileTreeQuery`;
  - `useWorkspaceArtifactsQuery`.
- Backend surface: `GET /workspace/files`.

### `GetWorkspaceFileContent`

- Type: query.
- Status: `implemented-api`.
- Owner: workspace file content read model.
- Frontend surfaces:
  - `IWorkspaceFilesQueryPort.getFileContent`;
  - `useWorkspaceFileContentQuery`;
  - Code and Artifacts routes.
- Backend surface: `GET /workspace/files/:path`.

### `SaveWorkspaceFileContent`

- Type: command.
- Status: `implemented-api`.
- Owner: workspace file content aggregate.
- Frontend surfaces:
  - `IWorkspaceFileContentCommandPort.saveFileContent`;
  - `useCodeWorkingTreeSync`;
  - the contextual `CodeView` workbench.
- Backend surface: `POST /workspace/files/:path`.
- Synchronization rule: Monaco edits are revision-guarded and automatically
  synchronized through this rail. Selection changes, contextual target
  changes, preview handoff, and workbench close may request an explicit
  `flush()`, but that operation only drains the same
  `SaveWorkspaceFileContent` command; it is not a second product command.
- Negative evidence: unchanged buffer no-op, stale revision conflict,
  unsupported path, read-only workspace, API rejection, serialized edits while
  a write is in flight, and persistence before contextual target changes.

### `GetWorkspaceFileHistory`

- Type: query.
- Status: `implemented-api`.
- Owner: workspace file history read model.
- Frontend surfaces:
  - `IWorkspaceFileHistoryQueryPort.getFileHistory`;
  - `useWorkspaceFileHistoryQuery`;
  - `CodeFileHistoryPanel` and the operation history in file properties.
- Backend surface: `GET /workspace/file-history/:path`, with an optional older
  commit cursor in the same file lineage.

### GitHub repository configuration

Project Administration owns the GitHub binding for the pair of tenant and project IDs.
The binding persists repository identity, installation and base branch with an independent
revision. The workspace's local per-file Git history has a separate lifecycle.

| Rail                            | Kind    | Port and protected adapter                                                        | Admission and negative cases                                                                                                                                                             |
| ------------------------------- | ------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GetProjectGitHubBinding`       | Query   | `IProjectGitHubBindingStore`, GET `/projects/:tenantId/:projectId/github`         | Exact project membership. Only project administrators receive the tenant's installation identifiers. A missing binding is distinct from an unconfigured provider.                        |
| `ListProjectGitHubRepositories` | Query   | `IProjectGitHubCatalog`, GET `/projects/:tenantId/:projectId/github/repositories` | Explicit `project:update`, deployment-authorized installation for this tenant, paginated GitHub App installation repositories. Reject foreign installations before any provider request. |
| `BindProjectGitHubRepository`   | Command | `ProjectGitHubConfiguration`, PUT `/projects/:tenantId/:projectId/github`         | Explicit `project:update`, verified installation/repository/branch and expected binding revision. Reject stale, revoked, missing or inaccessible targets.                                |

The API reads the GitHub App client ID, private key file and tenant installation allowlist
from operator configuration. The browser receives repository metadata. Saving the binding
records the association without modifying the working tree or publishing commits.

#### Operator configuration for GitHub.com

1. Register a GitHub App with read access to repository contents. Install it on the
   repositories that project administrators may select. Record its client ID and each
   installation ID. [GitHub App installation permissions](https://docs.github.com/en/rest/branches/branches#get-a-branch)
2. Mount the App's RSA private key as a secret file readable by the API process. Configure
   `DVT_GITHUB_APP_PRIVATE_KEY_FILE` with its absolute path and
   `DVT_GITHUB_APP_CLIENT_ID` with the client ID. Keep the key on the server.
   [GitHub App signing requirements](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-json-web-token-jwt-for-a-github-app)
3. Set `DVT_GITHUB_APP_TENANT_INSTALLATIONS` to a JSON object mapping DVT tenant IDs
   to arrays of installation IDs as decimal strings, for example
   `{"tenant-a":["123456"],"tenant-b":["678901"]}`. Each installation belongs to
   one tenant. Restart the API after changing the mapping or rotating the key.
4. In **Projects > Repository**, choose an installation, repository and base branch.
   Saving verifies the branch using a token restricted to that repository. GitHub
   controls repository access after changes to the installation. Unconfigured tenants
   can still consult their workspace's local file history.
   [Repository-scoped installation tokens](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-an-installation-access-token-for-a-github-app)

### `GetWorkspaceFileVersionContent`

- Type: query.
- Owner: Workspace Version Control's immutable file revision read model.
- Frontend surface: `IWorkspaceFileHistoryQueryPort.getFileVersionContent`
  and the Code comparison view.
- Backend surface: `GET /workspace/file-history/:path/:revision`.
- Admission: the read grant, workspace and file lineage all match the requested
  commit. The same `SaveWorkspaceFileContent` rail applies the selected bytes
  when the operator restores a version.

### `CommitWorkspaceFileVersion`

- Type: command.
- Owner: Workspace Version Control's scoped Git file reference.
- Frontend surface: `IWorkspaceFileVersionCommandPort.commitFileVersion`
  in Code file properties.
- Backend surface: `POST /workspace/file-history/:path`.
- Admission: an authorized SQL operation with a synchronized SHA. The command
  returns the Git commit and reuses the current tip for identical contents.

### `ListWorkspaceArtifacts`

- Type: query.
- Status: `implemented-projection`.
- Owner: workspace artifact preview read model.
- Frontend surface: `useWorkspaceArtifactsQuery`.
- Backend rails: `ListWorkspaceFiles` and `GetWorkspaceFileContent`.
- Repetition risk: artifact preview must not invent a separate workspace-file
  catalog; it is a projection over file rails.

## Workspace Diff And Plugin Catalog Rails

### `GetWorkspaceDiffChanges`

- Type: query.
- Status: `implemented-api`.
- Owner: workspace diff read model.
- Frontend surfaces:
  - `IWorkspaceDiffQueryPort.getDiffChanges`;
  - `useWorkspaceDiffChangesQuery`.
- Backend surface: `GET /workspace/diff/changes`.
- Drift: older route-parity planning classified this as a missing backend
  rail. Current API vocabulary and routes expose it; the old planning posture is
  historical unless refreshed.

### `ListWorkspacePlugins`

- Type: query.
- Status: `implemented-api`.
- Owner: workspace plugin catalog read model.
- Frontend surfaces:
  - `IWorkspacePluginCatalogQueryPort.getPlugins`;
  - `useWorkspacePluginCatalogQuery`.
- Backend surface: `GET /workspace/plugins`.
- Composition ownership: `createWorkspacePorts` creates the API plugin catalog
  query port; `buildAppServices` consumes that instance or an explicit override.

### `ListAdminRoles`

- Type: query.
- Status: `fail-closed`.
- Owner: admin RBAC read model.
- Frontend surface: `IWorkspaceAdminReadPort.getRoles`.
- Backend surface: not available as a frontend-consumed protected route.
- Notes: this must remain fail-closed until the admin bounded context exposes a
  governed read rail.

### `ListAdminAuditLog`

- Type: query.
- Status: `fail-closed`.
- Owner: admin audit read model.
- Frontend surface: `IWorkspaceAdminReadPort.getAuditLog`.
- Backend surface: not available as a frontend-consumed protected route.
- Notes: audit data must not be mocked as product truth.

## Warehouse Source Import Rails

### `ListWarehouseConnections`

- Type: query.
- Status: `implemented-api`.
- Owner: warehouse connection catalog read model.
- Frontend surface: `IWarehouseSourceImportPort.listWarehouseConnections`.
- Backend surface: `GET /workspace/warehouse/connections`.
- Security invariant: the public read model contains connection identity and
  provider metadata only. Credential references and discovered source-object
  payloads remain server-side and never cross this query boundary.

### `ListWarehouseConnectionSourceObjects`

- Type: query.
- Status: `implemented-api`; GH-2173 hard-cuts the eager response to one canonical lazy
  contract.
- Owner: provider-neutral source object catalog read model.
- Frontend surface: `IWarehouseSourceImportPort.listSourceObjectCatalog`.
- Backend surface: `GET /workspace/warehouse/connections/:connectionId/objects`.
- Contract authority: one unsuffixed `SourceObjectCatalogRequest` /
  `SourceObjectCatalogResponse` pair. Suffixed versions, compatibility parsers, version
  selectors, forwarding exports, dual reads and dual writes are forbidden.
- Projections: schema summaries with discoverable-object counts; opaque-cursor object pages
  for one selected schema; opaque-cursor table search across all authorized schemas.
- Scope and authorization: tenant, project, environment and connection come from the
  protected runtime scope. Cursor scope, projection and filter state are server-bound;
  malformed, stale or cross-scope cursors fail closed.
- Presentation rule: opening a connection shows counts before object details; opening a
  schema loads only its object page; search results retain qualified
  `database.schema.object` identity. Returned objects keep explicit row-count and byte-size
  evidence, including estimated or unavailable provenance.
- Boundedness rule: provider deadlines, page limits and truncation are explicit. Initial
  catalog counts do not authorize exact table-row `COUNT(*)` scans.
- Negative evidence: unknown connection or schema, cross-scope access, unsupported provider,
  invalid/stale cursor, provider timeout, explicit truncation, duplicate names across schemas
  and a search with no authorized matches.

### `PreviewWarehouseSourceObjectRows`

- Type: query.
- Status: `implemented-api`.
- Owner: bounded relational source sample read model.
- Frontend surface:
  `IWarehouseSourceDataSampleQueryPort.previewSourceObjectRows` and the Canvas
  bottom operational drawer Data panel.
- Backend surface:
  `GET /workspace/warehouse/connections/:connectionId/source-data-sample`.
- Scope and safety: tenant, project, environment, governed connection and source
  object are server-authorized; the client supplies no SQL or credentials; the
  response is bounded and string-or-null.
- Result-publication reuse: a completed terminal DVT Transform may supply the
  publication token from `GetRunSnapshot` as a read precondition. PostgreSQL
  verifies that token against the managed stable-table marker and reads the rows
  from the same repeatable-read snapshot. A missing or superseded marker fails
  closed; it never returns current rows under an older Run identity.
- Presentation rule: a Source card's Preview displays only its currently selected
  output fields, in their selected order, even though the bounded query returns
  physical columns. Field visibility, column positioning and row sorting are local
  projections of the returned sample. They never mutate the sample, canonical
  Canvas field order, `FieldId`, lineage, or `ConfigureCanvasDvtNode` state.
- Negative evidence: a selected field absent from the returned sample must not
  expose unselected physical fields or silently substitute another column.
- Source admission requires ready semantic publication with at least one selected
  output. Pending, unavailable, missing and empty publications do not query the
  provider. Published names and order come from the presentation read model, not
  a stale card-column copy. Changed publication invalidates its previous and
  in-flight samples without an implicit refresh or draft write.
- A successful zero-row sample retains its typed headers and row/column summary
  alongside the empty notice. Empty results are not unavailable results; this
  same drawer rule applies to Transform samples.
- Negative evidence: unknown or cross-scope connection/object, unsupported
  provider, timeout, failed query, malformed response, stale response after a new
  sample request, publication-token mismatch, and the server-enforced row limit.

### `ImportWarehouseSources`

- Type: command.
- Status: `implemented-api`.
- Owner: source registration aggregate.
- Frontend surface: `IWarehouseSourceImportPort.importSources`.
- Backend surface: `POST /workspace/sources/import`.

### `CreateWarehouseConnection`

- Type: command.
- Status: `implemented-api`.
- Owner: warehouse connection registry.
- Frontend surface:
  `IWarehouseSourceImportPort.createWarehouseConnection` and the Source Import
  connection step.
- Backend surface: `POST /workspace/warehouse/connections`.
- Negative evidence: malformed or secret-bearing payload, unauthorized scope,
  duplicate identity, failed provider probe, and stale workspace-file revision.

### `TestWarehouseConnection`

- Type: command-probe.
- Status: `implemented-api`.
- Owner: warehouse connection verification.
- Frontend surface: `IWarehouseSourceImportPort.testWarehouseConnection` and
  the Source Import connection step.
- Backend surface: `POST /workspace/warehouse/connections/:connectionId/test`.
- Rule: the probe is server-owned; the browser never fabricates a successful
  result or receives credential material.

## Templates Workbench Rails

The detailed Templates component catalog remains canonical in
`templates/execution-template-source-generation-component.md`. Frontend-wide
inventory groups those route-local rails by concern:

- Template catalog and preview projection:
  - `ListExecutionTemplateProfiles`;
  - `GenerateExecutionTemplatePreview`.
- Template route-local commands:
  - `SelectExecutionTemplateProfile`;
  - `UpdateExecutionTemplateParameterValue`.

These rails are intentionally `implemented-local`: they own built-in template
profile selection, parameter state, validation, and deterministic generated
source preview. They do not persist artifacts, execute providers, manage
credentials, or define backend template contracts.

## Plan Rails

### `PreviewExecutionPlan`

- Type: command.
- Status: `implemented-api`.
- Owner: planner/runtime admission.
- Frontend surface: `IPlansPort.previewPlan`.
- Backend surface: `POST /plans/preview`.
- Notes: despite returning a preview read model, this is a command because it
  performs protected runtime admission and persists preview evidence.

### `ImportExecutablePlan`

- Type: command.
- Status: `implemented-api`.
- Owner: runtime plan ingestion.
- Frontend surface: `IPlansPort.importPlan`.
- Backend surface: `POST /plans/import`.

### `ObservePlanRunReadiness`

- Type: query.
- Status: `implemented-local`.
- Owner: `PlanRunReadinessReadModel`.
- Frontend surfaces: `evaluateCanvasExecutionGraph`, `observePlanRunReadiness`,
  `deriveCanvasExecutionState`, Canvas availability, and the bottom operational
  drawer registrar. The canonical component guide is
  [Canvas Authoring Draft Boundary](./graph/canvas-authoring-draft-boundary-component.md#readiness-evaluation-and-presentation).
- Inputs: persisted preview identity, exact `PlanRef`, current graph signature,
  execution strategy, current authorization and draft/capability posture,
  and the typed Preview outcome.
- Output: one `ready | blocked` read model with canonical blockers and a
  complete cause-specific diagnostic and one presented summary. The underlying
  policy returns an admitted target or blocked reasons; StartRun reevaluates it
  at invocation. Presentation must not derive a second readiness gate.
- Negative evidence: missing, stale, unpersisted, or mismatched plan identity;
  unauthorized run; pending or unavailable draft; unsupported capability;
  `selection-rejected`; and `plan-invalid`.

## Run Rails

### `StartRun`

- Type: command.
- Status: `implemented-api`.
- Owner: runtime execution admission.
- Frontend surface: `IRunsPort.startRun`.
- Backend surface: `POST /runs/start`.
- Notes: frontend must not provide a client run id; platform-owned run identity
  comes from the backend receipt.

### `ListRuns`

- Type: query.
- Status: `implemented-api`.
- Owner: run list read model.
- Frontend surfaces:
  - `IRunsPort.listRunSummaries`;
  - `useScopedRunSummariesQuery`;
  - `useScopedRunSummariesQueryForHistory`.
- Backend surface: `GET /runs`.
- Cache authority: both observers share
  `queryKeys.runs.summaries(workspaceLayoutKey)`; the history observer varies
  only enablement and freshness policy.

### `GetRunStatus`

- Type: query.
- Status: `implemented-api`.
- Owner: run status and diagnostics read model.
- Frontend surfaces:
  - `IRunsPort.getRunSnapshot`;
  - `useRunSnapshotQuery`;
  - run detail views.
- Backend surface: `GET /runs/:runId`.
- Runtime diagnostics: the same snapshot may carry `diagnostics` with `runId`,
  `planId`, `planSha`, `stepId`, `attemptId`, `adapter`, `durationMs`,
  `status`, optional `errorCode`, and trace or log pointers.
- Naming drift: the frontend calls this a snapshot while backend vocabulary
  calls it status. The distinction should be documented where DTOs are mapped.

### `GetRunEvents`

- Type: query.
- Status: `implemented-api`.
- Owner: run event stream read model.
- Frontend surfaces:
  - `IRunsPort.listRunEvents`;
  - `useRunEventFeedQuery`.
- Backend surface: `GET /runs/:runId/events`.

### `CancelRun`

- Type: command.
- Status: `implemented-api`.
- Owner: runtime control.
- Frontend surfaces:
  - `IRunsPort.cancelRun`;
  - `useRunControlCommands`;
  - Runs and Canvas operational controls.
- Backend surface: `POST /runs/:runId/cancel`.
- Semantics: the backend decides availability and idempotent cancellation
  disposition; presentation consumes that projected truth.

### `RecoverRun`

- Type: command.
- Status: `implemented-api`.
- Owner: runtime recovery.
- Frontend surfaces:
  - `IRunsPort.recoverRun`;
  - `useRunControlCommands`;
  - Runs and Canvas operational controls.
- Backend surface: `POST /runs/:runId/recover`.
- Semantics: recovery creates a new run from the source run's exact immutable,
  integrity-validated stored `PlanRef`; the browser supplies only source run
  identity.

### `SignalRun`

- Type: command.
- Status: `not-front-default`.
- Owner: runtime control.
- Backend surface: `POST /runs/:runId/signal`.
- Notes: compatibility behavior must not become the primary frontend cancel
  command. Use `CancelRun` for cancellation.

## Cost Rails

### `GetCostAttributionSummary`

- Type: query.
- Status: `implemented-api`.
- Owner: cost attribution read model.
- Frontend surface: `ICostAttributionSummaryPort.getCostAttributionSummary`.
- Backend surface: `GET /cost/attribution-summary`.

## Canvas Workbench Rails

The detailed Canvas catalog remains canonical in
`graph/canvas-workbench-command-query-catalog.md`. Frontend-wide inventory
groups those rails by concern:

- Shell and contextual Canvas presentation queries and commands:
  - `ListShellNavigationItems`;
  - `RequestCanvasExecutionScope`;
  - `RenderCanvasContextualGraphSurface`.
- Plugin placement:
  - `RegisterPluginViewPlacement`.
- Layout and viewport:
  - `PersistCanvasLayout`;
  - `GetCanvasLayout`;
  - `ConfigureCanvasViewportPreferences` for grid visibility, grid color,
    and snap-to-grid.
- Contextual graph interaction:
  - `ResolveCanvasContextMenu`;
  - `CreateCanvasAuthoringNode`;
  - `RemoveCanvasEdgeFromContext`.
- Authoring metadata:
  - `ConfigureCanvasDbtNode`;
  - `ConfigureCanvasDvtNode`;
  - `SelectDbtModelOrigin`.
- Project canvas lifecycle:
  - `ListProjectCanvases`;
  - `CreateProjectCanvas`;
  - `SelectProjectCanvas`;
  - `RenameProjectCanvas`;
  - `UpdateCanvasProperties`;
  - `DeleteProjectCanvas`.
- Project resource and artifact projection:
  - `ListProjectWorkspaceResources`;
  - `AttachProjectResourceToCanvasObject`;
  - `GenerateTransformationWorkspaceArtifacts`;
  - `GenerateDbtWorkspaceArtifacts`;
  - `BuildDbtPlannerGraphSource`.
- Project snapshot:
  - `ExportProjectSnapshot`;
  - `ValidateProjectImport`;
  - `ImportProjectSnapshot`.
- Governance:
  - `RecordCanvasFowlerCanon`;
  - `ClassifyCanvasFowlerDisposition`.

## Repetitions And Consolidation Opportunities

1. Workspace graph reads repeat one backend rail as two frontend ports:
   `readGraphDraft` and `getGraphSnapshot`. Keep both only as an explicit
   envelope-vs-projection split.
2. Run status is named `GetRunStatus` in backend rail vocabulary and
   `getRunSnapshot` in frontend ports. Either the mapping doc must stay explicit
   or the frontend DTO vocabulary should converge.
3. Workspace file artifacts are a projection over file tree/content rails. Do
   not create a separate backend artifact catalog unless freshness, auth, or
   storage semantics differ materially.
4. Code editing uses a route-local working-tree buffer, but all automatic and
   explicit flush paths converge on `SaveWorkspaceFileContent`; there is no
   separate Save command or browser-owned persistence lifecycle.
5. Older route-parity planning docs still describe diff/plugins/file-write as
   missing or unavailable in places. Current code and API route constants show
   several of those rails are now implemented.
6. Canvas authoring has a strong local catalog, while the broader frontend does
   not. This document is the web-level consolidation point.

## Commands And Queries Needed But Not Implemented

The following frontend rails remain unimplemented and require an owning issue
before implementation:

- `OpenRunSourceCanvas` command: navigate from run evidence back to the canvas
  and execution scope that produced the run.
- `UpdateNodeCodeProjection` command: reconcile graph node SQL/dbt properties
  with saved workspace code when the Code route becomes authoritative editing.
- `ListNodeExecutionEvidence` query: expose node-scoped run evidence for the
  inspector without each plugin panel inventing its own run-history semantics.

## Drift Register

- Canvas C&Q catalog is richer and more current than the web-wide catalog that
  existed before this file.
- The web/API integration audit remains useful as history, but current API
  route constants show more implemented rails than its first gap posture.
- Code working-tree synchronization, contextual flush, and Preview handoff all
  reuse `SaveWorkspaceFileContent`; any inventory entry that introduces a
  second Save command is drift.
- Warehouse source import is server-backed for connection list/create/test,
  provider-neutral object discovery, and source registration. Provider support
  remains capability-dependent and must not be inferred from browser copy.
- `ObservePlanRunReadiness` is the only Canvas plan/run readiness query;
  `ValidateCanvasExecutionReadiness` is an obsolete proposed name, not an open
  rail.
- Admin roles/audit remain fail-closed at the frontend workspace admin port.

## Topology

```mermaid
flowchart LR
  View["Route or plugin panel"]
  QueryHook["Frontend query hook"]
  Port["Web port"]
  Adapter["API adapter"]
  ApiRail["Protected API CQ rail"]
  CanvasLocal["Canvas local CQ catalog"]
  LocalProjection["Local projection/read model"]

  View --> QueryHook
  QueryHook --> Port
  View --> Port
  Port --> Adapter
  Adapter --> ApiRail
  View --> CanvasLocal
  CanvasLocal --> LocalProjection
  CanvasLocal --> Port
```

## Operating Rule

New frontend behavior must update this document or a more specific component
catalog before implementation when it adds:

- a route action;
- a query hook;
- a service-port method;
- a toolbar/menu/context-menu command;
- a plugin panel data dependency;
- a new cache key;
- a browser E2E workflow assertion that represents product semantics.
