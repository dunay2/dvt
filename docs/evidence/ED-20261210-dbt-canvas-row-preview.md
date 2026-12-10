---
title: Live preview for Canvas dbt model cards
status: pending
date: 2026-12-10
owners:
  - Canvas Model Authoring
  - dbt Project Analysis
arc_level: ARC-2
breaking: false
code_refs:
  - apps/api/src/application/services/previewSelectedDbtRows.ts
  - apps/web/src/app/views/canvas/useCanvasDbtDataSample.ts
  - packages/@dvt/contracts/src/contracts/dbt-project/DbtSelectedModelAnalysis.v1.ts
evidence:
  tests:
    - pnpm ci:full
---

# Live preview for Canvas dbt model cards

[#4109](https://github.com/dunay2/dvt/issues/4109) extends `AnalyzeSelectedDbtModel` under
ADR-0060 and reuses the native compilation path from design `GH-4035-DBT-COMPILE-PERSISTENCE`.
The card requests up to 20 rows by default. The API caps the request at 50 and binds it
to the current tenant, project, environment, file Canvas and dbt model identity. The
API reads native result columns from PostgreSQL even when the dbt files omit types.

```mermaid
flowchart LR
  Card[dbt card] --> Query[Selected Model analysis query]
  Query --> Identity[Current revision and scoped authority]
  Identity --> Compile[Native dbt compile with exact artifact reuse]
  Compile --> Target[Verify current PostgreSQL target]
  Target --> Sample[Read-only bounded sample]
  Sample --> Grid[Canvas Data grid]
```

The sample uses the same compilation and SQL admission as typed file-model producers.
The existing native analyzer can reuse eligible artifacts across requests and process
restarts. Rows are read again on each sample request. The source revision and verified
connection are checked before the sample. An active context change discards pending rows.

The supported version pair for the PostgreSQL CI provider is dbt Core 1.12.8 and
dbt-postgres 1.11.0. [dbt Core](https://pypi.org/project/dbt-core/1.12.8/),
[dbt-postgres](https://pypi.org/project/dbt-postgres/1.11.0/).
