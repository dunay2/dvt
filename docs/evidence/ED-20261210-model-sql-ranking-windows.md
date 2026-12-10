---
title: PostgreSQL Model SQL ranking windows
status: Accepted
date: 2026-12-10
owners:
  - '@dvt/contracts'
  - '@dvt/postgres-projection'
planning_type: evidence
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/planner/DvtSubstraitSupportedCapabilities.v1.ts
  - packages/@dvt/postgres-projection/src/sqlSource/windowTargets.ts
  - packages/@dvt/postgres-projection/src/relationalSql/expressions.ts
evidence:
  tests:
    - pnpm --filter '@dvt/contracts' test
    - pnpm --filter '@dvt/postgres-projection' test
    - pnpm --filter dvt-api test:integration:ci modelSqlSource.test.ts
    - pnpm verify:prepush
---

# PostgreSQL Model SQL ranking windows

[Issue #4155](https://github.com/dunay2/dvt/issues/4155) extends the
`CompileCanvasModelSql` query governed by ADR-0064. PostgreSQL imports `RANK`
and `DENSE_RANK` using their pinned [Substrait extension
definitions](https://github.com/substrait-io/substrait/blob/v0.101.0/extensions/functions_arithmetic.yaml).

```mermaid
flowchart LR
    SQL["PostgreSQL rank or dense_rank"] --> Bind["Resolve partition and ordering fields"]
    Bind --> Canonical["Substrait ProjectRel with a ranking window"]
    Canonical --> Output["PostgreSQL SQL and editable model output"]
```

The standard signatures return nullable i64. Each function retains its own
identity so tied values advance by the size of the peer group for `RANK`,
or by one for `DENSE_RANK`. Model SQL supports the same default window frame
and named window bindings as the existing `ROW_NUMBER` path.

The PostgreSQL tests compare native results, types, nulls and order before
and after reopening SQL. Q16 of the warehouse corpus also includes peers
together with a separate row number sorted by a tie-break field.

The PostgreSQL 16 oracle passed 105 integration cases. The exact Q16 query
retained all six rows, column types and order through both projections.
