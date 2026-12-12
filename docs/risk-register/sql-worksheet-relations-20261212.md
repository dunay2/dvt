---
id: R-20261212-SQL-WORKSHEET-RELATIONS
title: SQL worksheet unresolved relation diagnostics and explicit repair
status: Mitigating
date: 2026-12-12
owners:
  - API
  - Web
severity: Medium
probability: Low
---

# Unresolved relation diagnostics

The new `undefined_table` code extends a closed enum persisted with execution
history. Deploy the updated readers and API together. During rollback retain
compatible history readers for scopes with new failures. Historical
`query_failed` entries keep their original code. A new execution is necessary
to obtain a provider position for those queries.

The wrong schema can produce a valid but misleading result. The application
keeps the database search path unchanged and limits choices to matching
physical sources on the selected connection. No edit is offered for ambiguous
tokens or stale statements. Editing is explicit and undoable. PostgreSQL still
authorizes the next SELECT. The adapter stores a safe diagnostic without
provider text.

See [#4273](https://github.com/dunay2/dvt/issues/4273) and the
[worksheet evidence](../evidence/ED-20261212-sql-worksheet-relation-recovery.md).
