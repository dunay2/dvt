---
title: Independent SQL worksheet execution and history
status: Active
owner: API / SQL Worksheet
last_reviewed: 2026-12-12
---

# Independent SQL worksheet execution and history

Planning DB owns `SYS-API-SQL-WORKSHEET`, its contract child
`SYS-CONTRACTS-SQL-WORKSHEET`, and the `GH-3951-INDEPENDENT-SQL-WORKSHEET`
mechanization. The prospective rationale and current/solution diagrams are in
[#3951](https://github.com/dunay2/dvt/issues/3951#issuecomment-7148049698).
ADR-0058, ADR-0061, ADR-0069, command/query rail governance and Fowler opportunity
planning governance govern this boundary.

## Intent and authority

`ExecuteWorkspaceSql` executes unsaved SQL against one selected warehouse
connection. `ListWorkspaceSqlExecutions` and `GetWorkspaceSqlExecution` read
completed execution facts independently of project files, Canvas and Git.
Conversion to a model is a separate explicit authoring action; execution never
creates a model or saves a project file.

After an acknowledged Canvas save, the worksheet shows the model name, Canvas
and environment from the confirmed proposal. Open model uses the existing
Canvas entry and checks that the current workspace and graph still contain
the requested model. Stay in SQL dismisses the confirmation and keeps the
editor buffer. A rejected or unacknowledged save keeps the confirmation flow.

The Canvas operational drawer presents SQL, History and Metrics alongside the
route's existing data tabs. Executing a query keeps SQL selected and shows the
rows or error below its editor, using the shared workspace SQL port and data
grid. The browser tab retains separate SQL drafts for the console and the
independent `/sql` laboratory in the authorized workspace. Changing routes
preserves the drafts, and changing the signed-in principal clears them.
Execution results remain transient. Opening a console draft in the laboratory
asks before replacing a different worksheet query. Restoring SQL from History
or Metrics returns to the console. The laboratory provides the explorer,
files and explicit Model conversion actions. Both SQL editors open the shared
connection controls in place. A confirmed PostgreSQL connection is selected in
the originating editor while the document and its draft remain open.

The laboratory shares its central area between Editor SQL, History and Metrics.
Rows stay beneath the editor that produced them. History and Metrics can open an
authorized recorded execution as an independent editor tab through
`GetWorkspaceSqlExecution`. Reopening its tab retains its edits. The original
editor remains mounted, retaining text, selection, connection, and results.
The recovered editor and its transient results belong to the current worksheet
visit and use the same explicit execution action. An unavailable receipt can
be retried in its own tab.

Dragging a published Canvas or dbt model from the Canvas Explorer into the
lower SQL editor transfers its identity and workspace scope. The existing
worksheet materializer resolves the model through `ProjectCanvasTransformSql`
or `AnalyzeSelectedDbtModel` and checks publication provenance against the
selected PostgreSQL connection. An empty buffer receives a `SELECT` over the
projection. A populated buffer receives the relation at the cursor. An expired
scope, unavailable publication or incompatible connection cannot insert SQL.
Retained references keep their connection binding until their SQL is removed.
Only the separate Run action invokes `ExecuteWorkspaceSql`.

The laboratory can offer SELECT projections for a standalone relation reference.
It filters local suggestions and reads named columns through the existing scoped
`ListWarehouseConnectionSourceObjects` query after the operator opens the picker.
Selecting an alternative is an undoable editor action. PostgreSQL admission and
execution remain behind the explicit `ExecuteWorkspaceSql` command.

```mermaid
sequenceDiagram
  participant UI as SQL worksheet
  participant HTTP as Protected HTTP adapter
  participant Auth as Existing authorization boundary
  participant App as ExecuteWorkspaceSql
  participant PG as Private PostgreSQL session
  participant History as Scoped immutable history
  UI->>HTTP: SQL + connectionId + environment scope
  HTTP->>Auth: workspace:sql:execute
  Auth-->>HTTP: Authorized actor and scope
  HTTP->>App: Validated request and authorized context
  App->>App: Resolve scoped server connection
  App->>PG: One SELECT in read-only transaction
  PG-->>App: Bounded rows or safe typed failure
  App->>History: Append terminal SQL and metadata
  History-->>App: Persisted
  App-->>UI: Terminal execution and transient rows
  UI->>HTTP: List/get history
  HTTP->>Auth: workspace:sql-history:view
  HTTP->>History: Read scoped terminal facts
  History-->>UI: SQL and metadata, without row values
```

The HTTP adapter derives actor and tenant/project/environment from existing
authentication and authorization. Request bodies cannot supply credentials,
principal identities, filesystem paths or model authority. The catalog resolves
the selected connection inside that authorized scope; only its private
credential reference reaches the provider adapter. SQL and history permissions
are distinct and do not follow from Run permission. Existing users receive
neither permission implicitly. Newly created project owners receive the explicit
actions through the existing onboarding policy.

## Execution and persistence

The initial provider is PostgreSQL. The existing PostgreSQL parser policy admits
exactly one SELECT, rejecting DML, modifying CTEs, SELECT INTO and locking clauses
before credential resolution. A dedicated connection runs a read-only
transaction with a 3000 ms statement deadline. Default output is 100 rows,
maximum 1000; reading one additional row establishes truncation. Array-mode rows
preserve duplicate output column names by position. Display serialization reuses
the existing PostgreSQL cell and type projection.

The adapter admits one snapshot of SQL text and row count together. The
contract decoder supplies both values to the parser and the execution
transaction. After admission the adapter must never read either property
from the caller again, including after an asynchronous credential lookup.
The SQL is a complete operator-authored statement. Do not interpolate it
into an application query or rewrite its positions or original comments.

The worksheet accepts SQL text without a prepared-statement parameter map. Its
adapter rejects PostgreSQL `ParamRef` nodes in the validated user AST before
credential resolution or warehouse client IO. A string literal such as `'$1'`
remains ordinary SQL data. Send only the admitted statement to a PostgreSQL
portal using the extended query protocol. Read a single batch of at most
`limit + 1` rows, then close the portal before reading type metadata or
committing. The bound is a protocol count, independent of SQL text. Preserve
the field descriptions when the result contains zero rows.

```mermaid
flowchart LR
  Before[Outer SELECT and admitted text] --> Bind[Bind limit to outer query]
  Admitted[Exact admitted bytes] --> Portal[Open read-only cursor]
  Portal --> Batch[One bounded fetch]
  Batch --> Close[Close cursor]
  Close --> Types[Resolve column types]
  Types --> Commit[Commit and close]
  Batch -->|error| Rollback[Roll back and close]
```

The provider statement timeout still applies. A client deadline bounds the
read transaction, including portal shutdown. A stalled transport is closed
without exposing a partial result. The shared parser policy remains unchanged.
Authorization, catalog lookup and terminal `sql_invalid` history retain their
existing command lifecycle.

`sqlWorksheetStatementPolicy.ts` owns request-field validation, shared parser
admission, AST parameter checks and safe diagnostics. The existing
`PostgresWorkspaceSqlExecutor` calls that policy once and owns credential
resolution, bounded reading and the read-only session lifecycle.

Terminal states are `succeeded` and `failed`; browser loading state is transient.
History contains original SQL, selected public connection reference/name, actor,
timestamps, elapsed duration, limit, row count, truncation, column metadata and
safe failure details. It contains no result row values or credentials. Every
successful response follows persistence of its terminal facts. Storage failure
returns service unavailable rather than an unrecorded success.

The PostgreSQL adapter records SQLSTATE `22P02` as
`invalid_text_representation` with a safe message. The worksheet and Canvas
console localize execution errors by their contract code. The original SQL and
terminal outcome remain available in history. Existing generic failures retain
their stored code.

### Unresolved PostgreSQL references

Previously `42P01` became a generic failure. `ExecuteWorkspaceSql` now records
`undefined_table` for an unresolved relation or missing table alias. The API
keeps the provider message private. The adapter may include a diagnostic span
only when the provider position identifies an unqualified range in the SQL
actually sent and the corresponding original identifier is unambiguous. Spans
are zero-based UTF-16 offsets into the original draft with an exclusive end.

```mermaid
flowchart LR
  Query[Admitted SELECT] --> PG[Read-only execution]
  PG -->|42P01| Failure[Safe history entry]
  Failure --> Check{Verified identifier and current draft}
  Check -->|Yes| Pick[Choose a source on this connection]
  Pick --> Edit[Undoable editor change]
  Check -->|No| Explain[Check the schema or alias]
```

The worksheet uses the parser's byte boundaries to send the exact admitted
statement. Regenerating it changed escaped identifier quotes and detached
server positions from the user's text. The range excludes statement delimiters.
No prefix shifts diagnostic offsets and no suffix follows a terminal line
comment. The same SELECT-only and parameter policies run before IO.
Other callers still obtain their canonical serialization through the shared
parser. The worksheet resolves the server character position against the
original AST, including any leading empty statement, without parsing twice.
The shared worksheet identifier codec reads UTF-8 PostgreSQL names in the
diagnostic span. Quoted names retain case and escaped quotes. Unquoted names
fold ASCII uppercase only. The PostgreSQL AST still decides whether that
token denotes a relation.

The editor offers only qualified physical names from the current project's
connected sources. It neither changes the database search path nor runs a
second query. Choosing a source changes the draft and keeps the original
history record. A different connection, modified text or pending operation
invalidates the edit. Deploy readers of the extended failure enum together
with the writer. Existing entries keep their original diagnostics.

The local adapter stores immutable records under
`<workspaceFilesRoot>/.dvt/sql-worksheet-history/scopes/<scope-hash>/`. It reuses
the existing workspace file adapter's create-only compare-and-swap and atomic
replacement. Exact replay is harmless; another payload cannot replace an
execution. This namespace is outside project files and Git history. Deployment
must preserve this configured storage volume to retain query history.

Opaque execution IDs order records by reverse completion time, a connection
fingerprint and a random nonce. Cursor validation binds the workspace and
connection filter, verifies the referenced record and preserves paging when
newer executions arrive. Directory selection retains at most one page plus one
candidate in memory. Corrupt records and unsafe filesystem entries fail closed;
only the existing atomic writer's exact transient filename is ignored.

## Local development and proof

The existing local auth bootstrap adds the two explicit SQL actions to the
selected development principal's signed session and tenant grant. External OIDC
is preserved. Activation of an already running stack requires its canonical
bootstrap lifecycle because token scopes are captured when that process starts;
refreshing an old process does not reload the action list. The existing seed
operation replaces the selected principal's grant, so operators must preserve
its intended scope and actions when provisioning. Other principals are untouched.

Contract tests reject malformed identities, authority injection, inconsistent
results and persisted row values. Application and HTTP tests distinguish execute
and history authorization. Real filesystem tests cover restart, immutability,
concurrent append, paging, foreign cursors and corrupt evidence. The PostgreSQL
integration proof creates and disposes its own `dvt_proof_*` database and temporary
storage; it verifies a signed local session, real SELECT results, write rejection,
deadline failure and unchanged grants for another principal. It never uses the
live application database as a test target.
