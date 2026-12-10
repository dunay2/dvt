---
title: PostgreSQL Model SQL LAG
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
  - packages/@dvt/postgres-projection/test/modelSqlSource.windows.test.ts
  - apps/api/test/integration/sqlReadProof
evidence:
  tests:
    - pnpm --filter '@dvt/contracts' test
    - pnpm --filter '@dvt/postgres-projection' test
    - pnpm --filter dvt-api test:integration:ci modelSqlSource.test.ts
    - pnpm verify:prepush
---

# PostgreSQL Model SQL LAG

[Issue #4155](https://github.com/dunay2/dvt/issues/4155) extends the
`CompileCanvasModelSql` query governed by ADR-0064. PostgreSQL's one-argument
`lag` reads the previous row in the partition and produces a nullable value
of the input type. The pinned Substrait arithmetic extension defines the same
overload. [PostgreSQL window functions](https://www.postgresql.org/docs/16/functions-window.html) · [Substrait v0.101.0 arithmetic](https://github.com/substrait-io/substrait/blob/v0.101.0/extensions/functions_arithmetic.yaml)

```mermaid
flowchart LR
    Source["SQL target with LAG and OVER"] --> Bind["Resolve the operand, ordering and partitions"]
    Bind --> Canonical["Substrait ProjectRel with a nullable LAG result"]
    Canonical --> Output["PostgreSQL projection and editable SQL"]
```

The bounded source profile admits the single-argument form with a typed field
and the existing default-frame and named-window bindings. SQL projection must
check the operand type against the result declared by the canonical window.
The source and projection proofs use PostgreSQL's parser and compare native
result types, ordered values and SQL reopened from the proposed plan.

The native suite passed all 106 cases on PostgreSQL 16. The LAG control returned
NULL, 2250 and 7300 for the three ordered rows before restarting at NULL in
another partition. A preceding NULL operand stayed NULL. PostgreSQL reported
the expected bigint and double precision output types.
