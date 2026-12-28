---
title: Native dbt Project Analysis
status: Accepted
owner: API / dbt Project Analysis
last_reviewed: 2026-11-12
planning_type: architecture
---

# Native dbt project analysis

`SYS-API-DBT-ANALYZER` implements the existing `IDbtProjectAnalyzerPort` and
`IDbtProjectSourceRevisionReader`. It owns isolated native analysis and bounded
reuse of eligible native parse and compile evidence. Authorization, Canvas authority, writes, graph
projection, selected-model selection and execution admission retain their owners.

Governing sources: [ADR-0060](../../../adr/ADR-0060-dbt-project-authoring-authority.md),
the [command/query rule](../../command-query-rail-governance.md), and the
[prospective design and test matrix](https://github.com/dunay2/dvt/issues/3747#issuecomment-6550249113).
Planning DB owns the exact responsibilities, files, symbols and rail relations
under `GH-3747-DBT-PARSE-ANALYSIS-REUSE`, extended by the
[static compilation reuse design](https://github.com/dunay2/dvt/issues/3747#issuecomment-6644101801)
and `GH-3747-STATIC-DBT-COMPILE-REUSE`.

The focused decomposition and compile-target context follow
[the prospective slice](https://github.com/dunay2/dvt/issues/3872) and native
design `GH-3872-DBT-ANALYZER-TARGET-CONTEXT`. The request module owns its internal
runtime contract; collaborators do not depend on the facade's configuration type.

## Existing rails and boundaries

| Owner                                                    | Responsibility                                                               |
| -------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `ProjectDbtGraphFromFiles` / `DbtProjectGraphProjection` | Current file authority, graph and current connection capabilities            |
| `AnalyzeSelectedDbtModel` / `DbtProjectAnalysis`         | Current file authority and selected-resource projection                      |
| `DbtCliProjectAnalyzer`                                  | Application port facade, configured runtime and request observation          |
| `dbtAnalysisRequest`                                     | Authorized snapshot/reuse lifecycle and sole private-directory cleanup owner |
| `dbtSnapshotAnalysis`                                    | Native process execution and validated manifest projection                   |
| `dbtAnalysisResult`                                      | Consistent analysis evidence and revision construction                       |
| Context and eligibility collaborators                    | Effective input identity and safe reuse admission                            |
| `DbtAnalysisReuse`                                       | Bounded sharing of in-flight work and valid results                          |

An analysis request prepares its authorized project location and owns cleanup of the private
snapshot. The prepared snapshot resolves the managed profile and evaluates reuse eligibility
before choosing native execution or retained evidence. The cache owns the private directory
boundary and stores each payload under its matching reuse key.

Graph, selected-model and model-producer consumers call the same adapter instance through the existing application
port. Their authorization, binding, connection and CAS checks remain independent
on every request. An analysis grants no permission.

```mermaid
flowchart LR
  G[Graph / current authority] --> A[Existing analyzer port]
  M[Model / current authority] --> A
  P[Preview / current producer binding] --> A
  A --> S[Authorized snapshot and context]
  S --> E{Eligible static inputs?}
  E -->|No| B[Native process / no reuse]
  B --> O[Original evidence / separate projections]
  E -->|Yes| R[Bounded shared evidence]
  R -->|Miss| N[Native process / private managed context]
  N --> V[Recheck revision and context]
  R -->|Joined or retained| V
  V --> O
```

## Native manifest projection

The existing `projectDbtManifest` entry assembles graph resources, identities,
dependencies and diagnostics. Its internal collaborators separately decode native
values, project identities, project resources and resolve resource metadata.
This follows `GH-3876-NATIVE-COMPILE-EVIDENCE-PROJECTION` and the
[review correction rationale](https://github.com/dunay2/dvt/issues/3876#issuecomment-6833241925).
These files belong to the existing analyzer adapter, not new application ports
or domain aggregates. Authorization and execution admission remain application
concerns.

```mermaid
flowchart TD
  M[Native manifest] --> G[Graph assembly and diagnostics]
  G --> I[Identity projection]
  G --> R[Resource projection]
  R --> D[Resource metadata and declaration paths]
  G --> V[Native manifest value readers]
  I --> V
  R --> V
  D --> V
```

Compilation evidence preserves native `compiled_code` for the existing executable
resource kinds: model, test and snapshot. A parse without SQL remains without
compilation evidence; no SQL is synthesized. An integration contract passes the
real projector output to Preview compilation admission for all three kinds,
preventing adapter omissions from being hidden by hand-authored port responses.

## Validity and lifecycle

Identity includes tenant/project/environment, canonical directory, requested root,
complete executable source revision, exact managed profile bytes and sanitized
effective environment, operation kind, compile target and normalized compile selectors. Parse
evidence cannot satisfy a compile request; different model selections cannot
share a compiled result. The existing source policy includes configuration and
project dependencies. An open file hash alone is insufficient.

Compile operations may supply an optional `targetName`. The adapter passes it as
native `--target` and includes it in the context identity: two requested targets
cannot share compiled evidence. Omitting it retains the configured native default.
Parse operations do not accept this compile-only option. This extends the internal
port input; it does not create another connection configuration or authoring authority.

Python, dbt and installed runtime dependencies are immutable for the API runtime
generation. Upgrades require restart and recomposition. Process-local retention
requires no explicit runtime build identity. Cross-restart retention of eligible
compiled analysis requires an operator-provisioned, private
`DVT_DBT_ANALYZER_CACHE_DIR` and `DVT_DBT_ANALYZER_RUNTIME_SHA256`, the verified
digest of the immutable deployment of Python, dbt and its installed dependencies.
Use an absolute `DVT_DBT_ANALYZER_BIN`. Its bytes are hashed once at analyzer
initialization and included in the persistent identity. Replace the configured
runtime digest when the deployment changes. Hot installation replacement is
unsupported.

The cache directory must exist outside both the workspace tree and its ancestors.
On POSIX the API verifies private directory permissions and ownership. On Windows,
provision the directory with access restricted to the service account and trusted
administrators. The cache uses eight replaceable slots of at most 2 MB. Each slot
is addressed by the complete request and runtime identity and checked against a
payload SHA-256. A successful native compile publishes its entry through an atomic
rename. Collision, damage or storage failure causes native compilation, with
process-local retention still available. Keep the directory separate from
authoring and deployment artifacts. It contains compiled SQL and analysis metadata,
with no profiles, credentials or preview rows. Preview still authorizes each
request and queries current warehouse rows. [Design and acceptance in #4035](https://github.com/dunay2/dvt/issues/4035#issuecomment-7328892444).

Eligible execution reads a private copy of the profile bytes used in its identity.
Managed profiles resolve outside the workspace by path segments, after `realpath`.
A child named `..profiles` is still workspace-controlled: a leading pair of dots
alone is not a parent-directory segment. The workspace itself and every real child
are rejected; external managed directories retain their existing support.

```mermaid
flowchart LR
  P[Configured profiles] --> R[Resolve real workspace and profile paths]
  R --> S[Compare relative path segments]
  S -->|Workspace itself or any child| X[Unavailable profiles]
  S -->|External directory| V[Existing profile validation]
```

After shared work or a retained lookup, source and context are checked again.
Changed or unreadable inputs produce an unavailable analysis, never stale success.
Only valid eligible native results are retained. Original `analyzedAt` and `analysisSha256`
are preserved. Isolated caller copies prevent corruption of later reads. Entry
and serialized-result-byte limits bound retention; eviction causes fresh work.
Invalid, unavailable and rejected work releases its pending entry.

## Conservative eligibility

Every snapshot file is examined, including ownerless files and project
dependencies. SQL may contain complete literal `ref` and `source` expressions,
using the existing semantic-region recognizer. For [#4581](https://github.com/dunay2/dvt/issues/4581),
model SQL under `models/` may also declare one standalone literal
`config(materialized='view')` or `config(materialized='table')`. Both values
are fixed by the hashed SQL. Changes to the materialization create a new
revision. Multiple declarations, other arguments, computed values and
configuration outside the model directory still require native analysis.
Other files and managed profiles
must contain no Jinja. Python, blocks, macros, unknown expressions and incomplete
delimiters bypass reuse while retaining full native analysis support.

YAML can decode backslash escapes into Jinja delimiters after this raw-source
check. Therefore `.yml` and `.yaml` files (case-insensitive), including managed
profiles, bypass reuse whenever they contain a backslash. This deliberately
conservative rule covers keys and values without adding a YAML parser or claiming
to validate decoded configuration. Plain YAML remains eligible; escaped YAML
retains normal native analysis support. SQL uses the bounded expression policy above.

Eligibility is not dependency analysis or SQL validation: the native manifest
remains authoritative. Volatile Jinja context can alter parse-time attributes;
see [dbt project parsing](https://docs.getdbt.com/reference/parsing). Eligible
static compilation uses the same bounded evidence mechanism. Dynamic inputs
always execute natively; a miss still uses an isolated native process with full
parsing. Warehouse results are never retained here: every Preview queries current
rows after its current authority, producer and connection checks.

## Observation and validation

Numeric request/snapshot/process/projection durations, source counts, operation,
status and reuse disposition go to the existing logger. SQL, profiles, environment
values, credentials and private context fingerprints do not. Timing values are
diagnostics, not pass thresholds.
The `restored` disposition records a verified disk hit and zero native process time.

Tests cover repeated/concurrent requests, scope/root separation, secondary-file,
profile and environment changes, in-flight drift, dynamic bypass, operation and
selector separation, shared static compilation,
failures/recovery, bounded retention and caller mutation. Composition and route
tests preserve independent authority, including successful reads followed by
revocation. Real proof uses an isolated synthetic project and the native runner:
cold/warm, concurrent fresh-instance calls and a relevant source change. Compare
actual process counts, identities and measured durations before and after.

Adapter tests are grouped by process, identity, snapshot and diagnostics behavior;
reuse tests separate concurrency, invalidation and compilation. The same assertions
and native process interactions remain required. Authorization, Preview selection
and execution admission remain with their existing application owners.

## Logical dbt references from the worksheet and Canvas

ADR-0060 keeps file ownership separate from graph authoring. For an imported
project, ProjectDbtGraphFromFiles reads the native manifest. A source's public
name and source name identify it. Its declared database, schema and identifier
describe its physical location. A model's physical alias is independent of its
name and unique ID. These values do not confer connection access.

```text
Canvas IDs → selected origin → GenerateDbtWorkspaceArtifacts → SQL and YAML
dbt files → native manifest → ProjectDbtGraphFromFiles → worksheet choices
worksheet → CreateWorksheetDbtModel → structural validation → guarded file write
```

GenerateDbtWorkspaceArtifacts groups tables by logical source and rejects
conflicting definitions. The [identifier](https://docs.getdbt.com/reference/resource-properties/identifier)
can change without rewriting consumers. Models can configure a physical alias.
CreateWorksheetDbtModel accepts one SELECT with literal
[ref](https://docs.getdbt.com/reference/dbt-jinja-functions/ref) and
[source](https://docs.getdbt.com/reference/dbt-jinja-functions/source)
calls at relation positions. The adapter recognizes only the existing literal
subset. The PostgreSQL AST proves each position. The application requires
one matching resource per call in the current authorized project projection,
rejects self references and preserves the calls in the new file. Ordinary
worksheet execution still expects PostgreSQL. Dynamic expressions and macros
remain with native dbt file authoring. No graph or file is written on refusal.
