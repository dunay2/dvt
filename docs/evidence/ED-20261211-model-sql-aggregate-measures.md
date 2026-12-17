---
title: PostgreSQL Model SQL aggregate measures
status: Accepted
date: 2026-12-11
owners:
  - '@dvt/contracts'
  - '@dvt/substrait-analysis'
  - '@dvt/postgres-projection'
planning_type: evidence
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/planner/DvtSubstraitSupportedCapabilities.v1.ts
  - packages/@dvt/postgres-projection/src/sqlSource/groupedMeasure.ts
  - packages/@dvt/postgres-projection/src/sqlSource/sumCaseOperand.ts
  - packages/@dvt/substrait-analysis/src/schemaAggregate.ts
evidence:
  tests:
    - pnpm --filter '@dvt/contracts' test
    - pnpm --filter '@dvt/substrait-analysis' test
    - pnpm --filter '@dvt/postgres-projection' test
    - pnpm --filter dvt-api test:integration:ci modelSqlSource.test.ts
    - pnpm verify:prepush
---

# PostgreSQL Model SQL aggregate measures

[#4156](https://github.com/dunay2/dvt/issues/4156) extends the existing
`CompileCanvasModelSql` query. The [Model SQL source profile](../architecture/components/adapters/postgres-model-sql-source.md)
defines the admitted shapes. The PostgreSQL oracle compares native types,
rows, multiplicity and specified ordering for the original SQL, the physical
projection and the saved SQL compiled again. The fixture runs against both an
empty dataset and a dataset with duplicates and nulls.

```mermaid
flowchart LR
    Sql[PostgreSQL SELECT] --> Bind[Bind aggregate arguments and input predicates]
    Bind --> Measure[Substrait aggregate measure and optional filter]
    Bind --> Case[Substrait IfThen with typed numeric branches]
    Case --> Measure
    Measure --> Projection[Project editable and physical PostgreSQL SQL]
    Projection --> Oracle[Compare both round trips with PostgreSQL]
```

`COUNT(*)` retains the established row-count representation. `COUNT(field)`
uses the standard `count:any` overload and excludes null values. A measure
filter uses the incoming row scope. Other measures in the same group still
see their original input. Native SQL verifies empty groups, zero counts,
NULL sums and the explicit zero in a searched CASE.

The Oracle cases include a combined filtered count and conditional bigint sum
from the advanced SQL report. `SUM(bigint)` stays decimal in the canonical
document. Existing analytic windows and the monthly query remain in the native
round-trip suite.
