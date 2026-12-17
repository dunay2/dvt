---
title: PostgreSQL typed sums and HAVING in editable Canvas models
status: draft
date: 2026-12-12
owners:
  - '@dvt/contracts'
  - '@dvt/postgres-projection'
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/planner/DvtSubstraitSupportedCapabilities.v1.ts
  - packages/@dvt/postgres-projection/src/sqlSource/groupedHaving.ts
  - packages/@dvt/postgres-projection/src/sqlSource/groupedTargets.ts
  - packages/@dvt/postgres-projection/src/relationalSql/aggregates.ts
evidence:
  tests:
    - packages/@dvt/contracts/test/dvt-substrait-capability-catalog.contract.test.ts
    - apps/api/test/integration/sqlReadProof/modelSqlSource.test.ts
    - pnpm verify:prepush
---

# PostgreSQL typed sums and HAVING in editable Canvas models

The [source profile](../architecture/components/adapters/postgres-model-sql-source.md)
binds `HAVING` to an existing Substrait Filter over an Aggregate. An aggregate
used by the predicate has one canonical ordinal and can be omitted from the
SELECT outputs. The catalogue supplies the arithmetic `sum:i32` signature
and its `i64` result for both SQL and visual authoring.

[PostgreSQL 16](https://www.postgresql.org/docs/16/functions-aggregate.html)
returns bigint for integer sum and numeric for bigint sum. The
[standard Substrait sum](https://substrait.io/extensions/functions_arithmetic/#sum)
with i32 input preserves the nullable i64 result. The target uses the native
integer sum and keeps the existing exact numeric path for bigint.

The added native test rejected HAVING on the baseline. The candidate
preserves two qualifying groups, exact PostgreSQL type IDs and the result
after recompiling editable SQL. Groups with a negative or unknown sum are
excluded. The sum used only by HAVING is absent from the returned columns.

The original Q03 from [the analytical SQL bank](https://github.com/dunay2/dvt/issues/4153)
returns two rows in both compiled projections with identical names, types,
multiplicity and ordering. The implementation uses
[CompileCanvasModelSql](https://github.com/dunay2/dvt/issues/4156#issuecomment-7652725281)
and the existing protected input resolution.
