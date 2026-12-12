---
title: PostgreSQL cumulative ROWS in the Substrait model source profile
status: draft
date: 2026-12-12
owners:
  - '@dvt/postgres-projection'
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/postgres-projection/src/postgresWindowFrame.ts
  - packages/@dvt/postgres-projection/src/sqlSource/windowTargets.ts
  - packages/@dvt/postgres-projection/src/substrait-profile/windowFrame.ts
  - packages/@dvt/postgres-projection/src/relationalSql/windows.ts
evidence:
  tests:
    - packages/@dvt/postgres-projection/test/modelSqlSource.windows.test.ts
    - apps/api/test/integration/sqlReadProof/modelSqlSource.test.ts
    - pnpm verify:prepush
---

# PostgreSQL cumulative ROWS in the Substrait model source profile

The [source profile](../architecture/components/adapters/postgres-model-sql-source.md)
binds cumulative `ROWS` through the same ordered SUM and COUNT profiles that
already admit typed preceding offsets. This realizes Q07 in
[#4155](https://github.com/dunay2/dvt/issues/4155) without a new relation or
function identity.

[PostgreSQL 16](https://www.postgresql.org/docs/16/sql-expressions.html#SYNTAX-WINDOW-FUNCTIONS)
defines the frame from the first row in the partition through the current
row. The pinned [Substrait window representation](https://substrait.io/expressions/window_functions/#frame-bounds)
uses a native `Unbounded` lower bound and `CurrentRow` upper bound. The
projection preserves `ROWS` and the declared ordering in both executable
and editable SQL.

The RED source test rejected the explicit PostgreSQL frame on the baseline
with the preceding-offset diagnostic. The candidate binds the native bounds.
The native test compares a named window inside a CTE and a set operation,
including partition resets, NULL operands, numeric sums above signed int64
and a rejected `UNBOUNDED FOLLOWING` upper bound.

The original Q07 also requires accepting the scale-zero decimal produced by
its grouped SUM. The executable window expression checks that the result fits
the canonical precision and exposes the ordinary PostgreSQL `numeric` column
descriptor. The editable projection preserves the authored aggregate call.
Native proof checks overflow rejection and compares Q07 before and after the
editable SQL round trip.
