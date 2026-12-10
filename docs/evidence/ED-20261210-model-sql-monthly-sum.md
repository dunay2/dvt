---
title: PostgreSQL Model SQL grouped sums and monthly variation
status: Accepted
date: 2026-12-10
owners:
  - '@dvt/contracts'
  - '@dvt/postgres-projection'
planning_type: evidence
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/planner
  - packages/@dvt/postgres-projection/src
  - apps/api/test/integration/sqlReadProof
evidence:
  tests:
    - pnpm --filter '@dvt/contracts' test
    - pnpm --filter '@dvt/postgres-projection' test
    - pnpm --filter dvt-api test:integration:ci modelSqlSource.test.ts
    - pnpm verify:prepush
---

# PostgreSQL Model SQL grouped sums and monthly variation

[Issue #4156](https://github.com/dunay2/dvt/issues/4156) extends the existing
`CompileCanvasModelSql` query under ADR-0064. A PostgreSQL bigint is widened
exactly to decimal before the standard Substrait decimal SUM. The declared
result is nullable decimal(38,0). Existing checked integer SUM plans keep
their canonical result type.

```mermaid
flowchart LR
    Source["SQL with bigint SUM and grouping keys"] --> Aggregate["Substrait AggregateRel and decimal SUM"]
    Aggregate --> Comparison["LAG and decimal subtraction"]
    Comparison --> RoundTrip["PostgreSQL values, native types and editable SQL"]
```

An admitted `substr(text, 1, n)` uses standard `left(text, n)` for a constant
non-negative length. Group keys bind against the same source scope and use
canonical expression equality. Decimal subtraction retains the scale-zero
result of the monthly calculation. The native oracle exercises both original
queries, a value beyond int64, an all-NULL group, and round-trip SQL.

The PostgreSQL 16 oracle passed 108 cases. The grouped sum produced
`18446744073709551614` and NULL, both with native numeric metadata. The
monthly calculation retained four ordered rows, the first NULL comparison,
the March decrease of 16550 and the April increase of 20950.
