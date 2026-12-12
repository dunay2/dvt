---
id: R-20261207-POSTGRES-MODEL-TYPE-FIDELITY
title: Model results can lose native PostgreSQL precision
status: Mitigating
date: 2026-12-07
owners:
  - PostgreSQL Projection
  - Canvas Model Authoring
severity: High
probability: Low
---

# PostgreSQL type modifiers and preview values

A catalog lookup that drops typmod can lose a decimal scale or a character
bound. Converting a timestamp to a JavaScript Date can silently discard
microseconds even when the query returned the correct value. Obtain each
field's native descriptor on the authorized connection and preserve PostgreSQL
temporal text when reading sample rows. Compare planned output types with the
actual CTAS catalog and compare values, multiplicity and specified ordering in
a disposable PostgreSQL database.

The output digest is evaluated after casts. A physical source that changes
after a model is saved can otherwise lose values before that check sees the
result. Current workloads retain the bound physical Read types and validate
them under relation locks before materialization. Bindings inside external dbt
SQL depend on the authorized descriptor path.

If publication disagrees with the physical schema or a preview changes a
native value, retain the input, expected descriptor and actual output as a
regression in the [native proofs](../evidence/ED-20261207-postgres-model-type-fidelity.md).

A measure filter can accidentally change the rows seen by other aggregates if it
is lowered as a relation filter. A CASE fallback can also change the result of a
sum for a group with no qualifying values. Keep the predicate on the aggregate
measure and compare zero and NULL separately in the [aggregate proof](../evidence/ED-20261211-model-sql-aggregate-measures.md).

Ranking windows must preserve the distinction between peer gaps and dense
ranking. Keep the two standard Substrait function identities and compare
their PostgreSQL output types and ordered peer results in the
[ranking proof](../evidence/ED-20261210-model-sql-ranking-windows.md).

For `LAG`, a first row in a partition or a previous row with a NULL value must
produce NULL. Preserve the operand's type and verify row ordering and nullable
output in the [native LAG proof](../evidence/ED-20261210-model-sql-lag.md).

PostgreSQL `SUM(bigint)` returns a nullable numeric value. Preserve a decimal
aggregate path for SQL authoring and keep previously saved integer SUM semantics.
The [grouped sum proof](../evidence/ED-20261210-model-sql-monthly-sum.md) covers an
all-NULL group, an exact sum beyond signed int64, and the monthly result.

PostgreSQL sums of integer and bigint inputs produce distinct output types.
Preserve the catalogue result for `sum:i32` and compare integer literals to
decimal sums only through exact widenings. The
[HAVING proof](../evidence/ED-20261212-postgres-grouped-having.md) checks native
type IDs, filtering after aggregation and the visibility of hidden measures.

Substrait profile updates can make persisted plans incompatible even when SQL
behavior is unchanged. Check the exact spec and generated binding, retain the
profile mismatch diagnostic and reverify the admitted SQL with PostgreSQL.
The [0.110.0 evidence](../evidence/ED-20261211-substrait-0-110-profile.md) records
the producer, consumer and fixture checks. Verify the shared relation
reader's ADR-0064 reference with `pnpm traceability:adr0` before promotion.

An unbounded lower `ROWS` frame must retain the current row as its upper
bound. PostgreSQL's default `RANGE` frame can include additional peers,
and an unbounded upper bound can include later rows. The
[cumulative frame evidence](../evidence/ED-20261212-cumulative-postgres-rows.md)
checks exact numeric results, partition boundaries, and ordered row parity.
