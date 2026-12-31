---
title: Execution Template Source Generation Component
status: Accepted
date: 2026-05-22
last_reviewed: 2026-12-20
owners:
  - apps/web
component: Templates workbench
---

# Execution Template Source Generation Component

## Owned Concern

The Templates workbench owns template selection, editable recipe text, typed
parameters, project Model insertion and deterministic preview. Workspace file
queries and conditional commands own reading and publishing project variants
and generated files. The project root and its current workspace scope govern
these commands.

## Public API

| API                                       | Surface                                                           | Responsibility                                      |
| ----------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------- |
| `EXECUTION_TEMPLATE_CATALOG`              | `apps/web/src/app/views/templates/templatesViewModel.ts`          | Built-in read model for available template profiles |
| `resolveExecutionTemplateSelection`       | `apps/web/src/app/views/templates/templatesViewModel.ts`          | Route-local template selection state                |
| `resolveExecutionTemplatePreview`         | `apps/web/src/app/views/templates/templatesViewModel.ts`          | Validation and deterministic preview projection     |
| `TemplatesView`                           | `apps/web/src/app/views/TemplatesView.tsx`                        | Binds the workbench to its active project scope     |
| `TemplatesViewHeader`                     | `apps/web/src/app/views/TemplatesView.tsx`                        | Compact route header using the shared ViewHeader    |
| `TemplatesRouteWorkbench`                 | `apps/web/src/app/views/templates/TemplatesRouteWorkbench.tsx`    | Workbench slot renderer                             |
| `TemplateParameterForm`                   | `apps/web/src/app/views/templates/TemplateParameterForm.tsx`      | Parameter controls, descriptions and errors         |
| `TemplateSourceEditor`                    | `apps/web/src/app/views/templates/TemplateSourceEditor.tsx`       | Editable draft and undoable reference insertion     |
| `GeneratedSourcePanel`                    | `apps/web/src/app/views/templates/TemplateMonacoPreviewPanel.tsx` | Ready or blocked generated-preview presentation     |
| `TemplateMonacoPreviewPanel`              | `apps/web/src/app/views/templates/TemplateMonacoPreviewPanel.tsx` | Ready generated-source preview adapter              |
| DVT plugin `/templates` view contribution | `apps/web/src/app/plugins/dvt/dvtContributions.ts`                | Shell route registration                            |

## Command And Query Rails

| Rail                                    | Type    | DDD owner                            | Status                                            |
| --------------------------------------- | ------- | ------------------------------------ | ------------------------------------------------- |
| `ListExecutionTemplateProfiles`         | query   | `ExecutionTemplateCatalogReadModel`  | Implemented                                       |
| `GenerateExecutionTemplatePreview`      | query   | `ExecutionTemplatePreviewProjection` | Implemented                                       |
| `SelectExecutionTemplateProfile`        | command | `ExecutionTemplateSelectionState`    | Implemented                                       |
| `UpdateExecutionTemplateParameterValue` | command | `ExecutionTemplateParameterState`    | Implemented                                       |
| `EditExecutionTemplateSource`           | command | `ExecutionTemplateSourceDraft`       | Local editor input and insertion at the selection |

## Project templates

The design [GH-3971-PROJECT-SQL-TEMPLATES](https://github.com/dunay2/dvt/issues/3971#issuecomment-6988217523)
extends this workbench. Built-in recipe bodies are text files in Git.
Project variants inherit their base profile's parameter definitions. Each
`dvt_templates/<slug>.json` file carries `version: 1`, `baseTemplateId`, `name`,
`source` and `values`. The preview substitutes declared `[[id]]` variables in one
pass. The form validates the variables the current source uses and the parameter
that supplies its file name. Removing a variable from a variant hides its field
and retains its draft value if the author puts the variable back.
SQL expressions, procedure delimiters and dbt Jinja survive rendering.
Edits remain scoped to their selected draft and workspace.

```mermaid
flowchart LR
  Recipes[Git recipe bodies] --> Draft[Template source and parameters]
  Project[Scoped workspace file queries] --> Draft
  Catalog[Scoped Model definitions] --> Reference[Dialect-compatible reference]
  Reference --> Draft
  Draft --> ProjectFile[Save project variant using expected revision]
  Draft --> Validate[Validate declared variables]
  Validate --> Preview[Generated source preview]
  Preview --> Output[Create workspace file using absent precondition]
```

The local edit command accepts keyboard edits and inserts eligible
model/source references at the cursor through the same draft callback.
The existing catalog and dbt projections establish identity. A model without
a usable logical or physical reference for the selected dialect remains
visible and unavailable for insertion. The source editor can show a draft
while incomplete parameters keep its generated preview blocked.

The working tree uses `ListWorkspaceFiles`, `GetWorkspaceFileContent` and
`SaveWorkspaceFileContent`. A new file requires absence. Editing a saved
variant requires its observed revision. Scope changes retire stale callbacks.
Conflicts retain the draft for recovery. Git commit and provider execution
have separate lifecycles.

## Choosing a recipe

| Family            | Built-in recipes                                                                                                                   | Inputs and behavior                                                                                                                                                                                                                                                  |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Snowflake tasks   | Scheduled SQL, procedure call, sequential chain, parallel branches with a join                                                     | The root owns the schedule. Child tasks name predecessors with `AFTER`. A graph is generated suspended. Deployments must enable participating tasks deliberately.                                                                                                    |
| Procedures        | Editable Snowflake SQL procedure, PostgreSQL stage and replace, Snowflake incremental merge, PostgreSQL batch generator with audit | The stage validates its minimum row count before replacing the target under a write lock. The incremental model assumes a non-null business key and a unique ingestion sequence for ties. The generator writes items and the audit count in the calling transaction. |
| Analytical models | PostgreSQL relation inspection and calendar, dbt monthly comparisons, latest row per key and missing dates                         | Inspection accepts a physical relation and a limit of 1–1000 rows. The calendar includes both bounds. Comparisons use the preceding calendar month. Latest-row selection resolves equal timestamps with ingestion sequence.                                          |
| Workflow outline  | ETL scaffold                                                                                                                       | The editable YAML names the source, target and workflow. Its provider-neutral outline is a project artifact for review.                                                                                                                                              |

The relation inspector leaves the reference empty until the user supplies it.
A dbt model reference stays a `ref` or `source` expression in generated files.
The preview performs typed substitution. Platform compilation and deployment use
the corresponding database or dbt tools.

Task graph dependencies follow [Snowflake task graphs](https://docs.snowflake.com/en/user-guide/tasks-graphs).
The merge uses one incoming row per business key as described in [Snowflake MERGE](https://docs.snowflake.com/en/sql-reference/sql/merge).
The PostgreSQL calendar uses integer date offsets and [generate_series](https://www.postgresql.org/docs/current/functions-srf.html).
Target replacement uses the caller's transaction and [table locking](https://www.postgresql.org/docs/current/explicit-locking.html).
The dbt templates use [ref](https://docs.getdbt.com/reference/dbt-jinja-functions/ref) and [source](https://docs.getdbt.com/reference/dbt-jinja-functions/source).

## dbt project files

The dbt group in ListExecutionTemplateProfiles uses the existing preview, edit and
create commands. Previously the route chose between models and operations. That
placement prevents dbt from discovering a macro, seed or snapshot. The catalog
now owns a fixed directory per resource and the extension for each editor. The
project binding supplies the root. Without a binding the user must specify the
destination, except when starting with the project configuration itself.

```text
profile + validated values → GenerateExecutionTemplatePreview → editable creation dialog
bound root + directory + file name ────────────────────────────┘
explicit create → SaveWorkspaceFileContent (absent path only) → project files
```

Generate files individually in a fresh PostgreSQL practice project. Review
`dbt_project.yml` and configure the profile outside Git. Keep the default names
together or update dependent references when renaming resources. Run `dbt seed`
before `dbt build` since a logical source can read the physical table loaded by
a seed without a dbt dependency edge. The fixed sample timestamps let an operator
observe stale sources. Inspect the analysis with `dbt compile` and the descriptions
with `dbt docs generate`. The browser never runs macros, hooks or provider commands.
A preview proves substitution only. Native compilation and execution provide
separate evidence for the generated project.

### Exercise the generated sales project through Raven

[The dbt Core acceptance exercise](https://github.com/dunay2/dvt/issues/4313#issuecomment-7892814045)
uses one supported PostgreSQL connection per isolated project. Start in
Templates with a new directory, set the profile name, and create the
seventeen files at their suggested relative paths. Reopen the files
and compare their content. Validate the import before binding the Flow.

```mermaid
flowchart LR
  Form[Templates] --> Create[SaveWorkspaceFileContent]
  Create --> Import[Validate and import the project]
  Import --> Files[ProjectDbtGraphFromFiles]
  Files --> Choose[Select one resource and its dependencies]
  Choose --> Compile[PreviewExecutionPlan]
  Compile --> Run[StartRun]
  Run --> Logs[ReadDbtStepEvidence]
  Run --> Rows[ExecuteWorkspaceSql]
  Files --> Code[Inspect saved revision in Code]
```

Check the profile, connection and selected sources on the imported Flow.
Load both seeds before consuming their data. Compare the customer totals
after editing the shared macro. Confirm that the view and table exist
in the selected schema and the ephemeral expression stays inline.

Update a single order and advance its timestamp. A repeat incremental
load must preserve the order count. The corresponding snapshot must
close exactly one previous version and leave one open version for that
order. Repeating unchanged input must leave both counts stable.
Exercise the hook before and after the write, and check that a failed
post-hook rolls back the attempted change.

Check singular, generic and custom tests against a known bad input and
its correction. Preserve evidence per Run including resource identity,
timing, status and classified events. A fresh preview alone cannot
confirm a warehouse change. Independent exercises keep failures
reproducible without rerunning the whole course.

ResolveWebVitestChangedSuitePlan selects both the renderer and dbt project
tests for SQL, YAML, Markdown and CSV files directly inside the dbt recipe
directory. Only exact, physical, relative raw imports qualify as recipe data.
An unresolved path or an additional loader retains conservative coverage.

## Invariants

- Preview generation is deterministic from the selected template and parameter
  values.
- Required parameters block preview and expose field-specific errors.
- Unknown template ids resolve to the first catalog entry rather than creating
  unowned semantics.
- Generated source is read-only route output. An explicit file action
  publishes its current text through the project working-tree owner.
- Ready generated source is inspected through `TemplateMonacoPreviewPanel` and
  the shared read-only `MonacoCodeViewer` gateway.
- Provider semantics are descriptive profile metadata until backend contracts
  accept provider-owned generation behavior.
- The route uses `RouteWorkbenchFrame` slots and does not create a parallel
  shell layout.

## Presentation alignment (original workbench)

The presentation design is `GH-3954-TEMPLATES-PRESENTATION`, recorded in
[#3954](https://github.com/dunay2/dvt/issues/3954#issuecomment-6977956926).
The prior renderer mixed route-header, form and generated-preview presentation
and used local sizes that overrode the shared application control scale. Its
stretching grid separated the Schedule helper from its input, while catalog
selection resembled a primary action. Required-field messages also used warning
colors beside destructive input borders.

The original `TemplatesView` owned its shared `ViewHeader`, selection and parameter
state. The project authoring session now owns draft and parameter values. `TemplatesRouteWorkbench` composes the catalog, private parameter form and
preview projection. `GeneratedSourcePanel` owns both preview states in the
existing preview adapter; only its ready branch delegates to
`TemplateMonacoPreviewPanel`. One `templatesPresentation.module.css` asset owns
these consumers' layout and appearance. It uses the existing global `--text-ui`,
control-height, spacing, radius, surface, border and semantic color tokens, with
the existing Button, Card, Input, Textarea and StatusIndicator primitives.

Catalog selection retains `aria-pressed` and uses the neutral selected surface.
Field labels, helpers and inputs follow their intrinsic height; error messages
and the scoped invalid border use the shared `--status-danger` token. Its
contrast against `--surface-panel` is 4.89:1 in the current theme; the darker
destructive token was 3.50:1 and unsuitable for small field text. The catalog no longer stretches
to the form/preview height. The route uses the available width, stacks sections
on narrow screens and places the form beside its preview when space permits.
Long export filenames wrap without creating page overflow.

```mermaid
flowchart LR
  Route[TemplatesView and shared header] --> Workbench[Catalog and parameter form]
  Workbench --> Model[Existing deterministic preview model]
  Workbench --> Preview[GeneratedSourcePanel]
  Preview --> Blocked[Field errors and blocked source state]
  Preview --> Ready[TemplateMonacoPreviewPanel read-only gateway]
  Route --> Styles[Templates CSS using global tokens]
  Workbench --> Styles
  Preview --> Styles
```

The original alignment kept validation timing and the read-only preview boundary.
Each shared Label supplies only its field's accessible name; helper and error
text are separate `aria-describedby` targets. Existing `aria-invalid` and error
associations are preserved. One blocked-state indicator accompanies the preview
instruction without repeating its title. Inline icons use the shared spacing
scale; unitless line-height tokens are not length dimensions. The
two existing Templates browser stories cover token-derived density, aligned
controls, consistent errors, long filenames and narrow reflow; route tests also
cover profile-state retention and immediate withdrawal of a blocked preview.

The native frontend owner is `web.component.templates.TemplatesWorkbench`.
Its source editor uses the shared editable Monaco adapter. The generated
preview delegates to the read-only adapter. The project file command port owns
writes and reports conditional save failures.

## Transitions

```mermaid
stateDiagram-v2
  [*] --> TemplateSelected
  TemplateSelected --> ValidationBlocked: required parameter missing
  ValidationBlocked --> PreviewReady: required parameters provided
  PreviewReady --> ValidationBlocked: required parameter cleared
  PreviewReady --> TemplateSelected: template changed
```

## Component Flow

```mermaid
flowchart LR
  Shell["Shell /templates route"] --> View["TemplatesView"]
  View --> Selection["SelectExecutionTemplateProfile"]
  View --> Parameters["UpdateExecutionTemplateParameterValue"]
  View --> Workbench["TemplatesRouteWorkbench"]
  Workbench --> Catalog["ListExecutionTemplateProfiles"]
  Workbench --> Preview["GenerateExecutionTemplatePreview"]
  Preview --> Monaco["TemplateMonacoPreviewPanel"]
  Monaco --> Source["Read-only generated source"]
  Preview --> Export["Export metadata"]
```

## Consumers

| Consumer              | Relationship                                                              |
| --------------------- | ------------------------------------------------------------------------- |
| Shell navigation      | Shows Templates as an extended DVT route.                                 |
| Future Canvas handoff | May pass workflow context into the route after a governed rail exists.    |
| Future Diff handoff   | May review generated source deltas after F-17 preview work lands.         |
| F-17 Monaco work      | Provides the read-only Monaco preview adapter for ready generated source. |

## Non-Goals

- No provider execution or apply action.
- No backend persistence owned by Templates. Project files use the existing
  scoped working-tree port.
- Variable substitution accepts declared parameters and never evaluates code.

<a id="section-execution-template-source-generation-user-stories"></a>

## Execution Template Source Generation User Stories

### Stories

| Story id         | Scenario                     | Acceptance criteria                                                                       |
| ---------------- | ---------------------------- | ----------------------------------------------------------------------------------------- |
| US-TEMPLATES-001 | Select a template profile    | User can open `/templates`, see provider profiles, and switch the selected profile.       |
| US-TEMPLATES-002 | Block incomplete generation  | Missing required parameters show field-specific validation and no generated source.       |
| US-TEMPLATES-003 | Generate preview             | Completing required fields produces deterministic read-only source and filename metadata. |
| US-TEMPLATES-004 | Preserve route ownership     | Templates uses the shared route workbench frame and is not embedded as a Canvas tab.      |
| US-TEMPLATES-005 | Publish explicitly           | Only an explicit action creates a project variant or output through the scoped file port. |
| US-TEMPLATES-006 | Navigate from shell          | User can reach Templates from shell navigation without manually entering the route URL.   |
| US-TEMPLATES-007 | Understand active form state | The selected template and required-field errors are exposed through accessible state.     |

### UX Flow

```mermaid
sequenceDiagram
  participant User
  participant Shell
  participant TemplatesView
  participant Model as Template preview model

  User->>Shell: Open /templates
  Shell->>TemplatesView: Render route workbench
  TemplatesView->>Model: ListExecutionTemplateProfiles
  User->>TemplatesView: Select profile
  User->>TemplatesView: Enter parameter values
  TemplatesView->>Model: GenerateExecutionTemplatePreview
  Model-->>TemplatesView: Validation errors or preview source
  TemplatesView-->>User: Read-only preview and export metadata
```

```mermaid
flowchart LR
  Plugins["Shell route"] --> Nav["Shell navigation"]
  Nav --> Templates["Templates workbench"]
  Templates --> Catalog["Selected template aria-pressed=true"]
  Templates --> Errors["Required fields aria-invalid + describedby"]
```

### Negative Scenarios

| Scenario               | Expected result                                                | Guard                                          |
| ---------------------- | -------------------------------------------------------------- | ---------------------------------------------- |
| Required value empty   | Preview remains blocked with explicit required-field message.  | `templatesViewModel.test.ts` and Cypress flow. |
| Unknown template id    | Pure model falls back to first catalog entry.                  | `templatesViewModel.test.ts`.                  |
| Route tries to persist | Architecture guard rejects provider mutation wording in route. | `templatesWorkbench.architecture.test.ts`.     |
| Navigation drift       | Shell navigation still reaches `/templates`.                   | Cypress shell navigation flow.                 |

> Acceptance scope status: Accepted. Owner: See component owner.

<a id="section-execution-template-monaco-preview-component"></a>

## Execution Template Monaco Preview Component

### Owned Concern

The Templates Monaco preview component owns read-only inspection of generated
template source inside the `/templates` route.

It does not own template catalog semantics, parameter validation, source
generation, shell navigation, persistence, provider execution, or Monaco's
third-party editor binding.

### Public API

| API                          | Surface                                                           | Responsibility                                |
| ---------------------------- | ----------------------------------------------------------------- | --------------------------------------------- |
| `TemplateMonacoPreviewPanel` | `apps/web/src/app/views/templates/TemplateMonacoPreviewPanel.tsx` | Adapts one ready generated preview to Monaco. |
| `TemplatesRouteWorkbench`    | `apps/web/src/app/views/templates/TemplatesRouteWorkbench.tsx`    | Delegates ready preview rendering.            |
| `MonacoCodeViewer`           | `apps/web/src/app/components/monaco/MonacoCodeViewer.tsx`         | Lazy read-only Monaco code gateway.           |
| `ExecutionTemplatePreview`   | `apps/web/src/app/views/templates/templatesViewModel.ts`          | Preview projection consumed by the panel.     |

### Command And Query Rails

| Rail                               | Type  | DDD owner                            | Status      |
| ---------------------------------- | ----- | ------------------------------------ | ----------- |
| `GenerateExecutionTemplatePreview` | query | `ExecutionTemplatePreviewProjection` | Implemented |
| `ListExecutionTemplateProfiles`    | query | `ExecutionTemplateCatalogReadModel`  | Implemented |

### Invariants

- Monaco renders only `ready` previews.
- Blocked previews stay in the route validation state and do not mount Monaco.
- `TemplateMonacoPreviewPanel` is read-only and exposes no save, apply, export,
  or dispatch command.
- `TemplatesView` and `TemplatesRouteWorkbench` do not import
  `@monaco-editor/react` directly.
- The shared `MonacoCodeViewer` renders generated source. `TemplateSourceEditor`
  uses the shared `MonacoCodeEditor` to update the editable draft.
- Canvas production modules do not become Monaco hosts through this slice.

### Transitions

```mermaid
stateDiagram-v2
  [*] --> ValidationBlocked
  ValidationBlocked --> PreviewReady: required parameters provided
  PreviewReady --> MonacoPreviewMounted: ready source delegated to panel
  MonacoPreviewMounted --> ValidationBlocked: required parameter cleared
  MonacoPreviewMounted --> PreviewReady: generated source changes
```

### Component Diagram

```mermaid
flowchart LR
  View["TemplatesView"] --> Workbench["TemplatesRouteWorkbench"]
  Workbench --> Projection["ExecutionTemplatePreviewProjection"]
  Workbench --> Blocked["Blocked preview state"]
  Workbench --> Panel["TemplateMonacoPreviewPanel"]
  Panel --> Viewer["MonacoCodeViewer"]
  Viewer --> Surface["MonacoCodeSurface"]
  Surface --> Editor["Monaco Editor"]
```

### Consumers

| Consumer            | Relationship                                                    |
| ------------------- | --------------------------------------------------------------- |
| Templates route     | Shows generated source as read-only Monaco preview.             |
| Cypress UX guard    | Proves the route still reaches a ready generated preview.       |
| F-17 parent         | Uses this as the Templates leg of the embedded Monaco strategy. |
| Future Diff handoff | May compare generated source after backend query rails exist.   |

### Non-Goals

- Source editing and persistence remain with the draft editor and working-tree adapter.
- No provider execution.
- No route shell changes.

<a id="section-execution-template-monaco-preview-user-stories"></a>

### Execution Template Monaco Preview User Stories

| Story ID      | User               | Goal                                         | Acceptance Criteria                                                                            |
| ------------- | ------------------ | -------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `US-F17D-001` | Analytics engineer | Review generated SQL with editor ergonomics. | A ready Snowflake task preview renders in read-only Monaco.                                    |
| `US-F17D-002` | Operator           | Understand why preview is unavailable.       | Missing required parameters show blocked state and field-level messages.                       |
| `US-F17D-003` | Maintainer         | Keep Templates route-owned.                  | Architecture guard proves route and workbench do not import Monaco directly.                   |
| `US-F17D-004` | Maintainer         | Reuse shared Monaco gateway.                 | Templates delegates ready preview to `MonacoCodeViewer`.                                       |
| `US-F17D-005` | Product reviewer   | Avoid fake commands.                         | The preview panel reads generated text. A separate workbench action can create a project file. |

#### Scenario Matrix

| Scenario                 | State   | Expected UX                                                             | Guard                                         |
| ------------------------ | ------- | ----------------------------------------------------------------------- | --------------------------------------------- |
| Required fields missing  | blocked | Validation state only, no Monaco viewer.                                | `TemplatesView.test.tsx`                      |
| Required fields complete | ready   | Monaco read-only preview with deterministic text.                       | `TemplateMonacoPreviewPanel.test.tsx`         |
| Route ownership drift    | n/a     | Route delegates to panel and not editor binding.                        | `templatesMonacoPreview.architecture.test.ts` |
| File creation boundary   | ready   | Preview remains read-only; the workbench opens the project file dialog. | `templatesMonacoPreview.architecture.test.ts` |

#### Boundaries

- Templates previews generated source only.
- The Monaco panel is not an editor.
- Generated source remains local until the explicit working-tree save command succeeds.

> Acceptance scope status: Accepted. Owner: See component owner.
>
> Section status: Accepted. Owner: See named component boundary. Colocation does not merge component responsibilities.
