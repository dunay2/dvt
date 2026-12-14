---
id: R-20261214-RAVEN-ETL-QA
title: Canvas refresh and verified publication compatibility
status: Mitigating
date: 2026-12-14
owners:
  - API
  - Web
severity: Medium
probability: Low
---

# Canvas refresh and verified publication compatibility

Deploy readers of the optional target count and the new diagnostic codes before
the corresponding producers. Retain the compatible readers on rollback while
history contains the new values. The previous verified-existing receipt stored
its target count as rows written. Readers normalize that outcome only. Counting
the target does not establish row-level content equality. Historic runs without
artifact references retain their warning.

A new revision can arrive while a different edit is pending. A dirty working
set must retain its revision check. The clean-session refresh must not replace
local changes or authorize a new write. The SQL comparison is scoped to the
principal, project, environment, Canvas and model. The comparison now reads an immutable
origin linked to the confirmed model revision. It can contain sensitive
literals. Never include it in graph reads, audit metadata or execution inputs.
Deploy the database schema and compatible readers before the worksheet
sender. Old saves have no original text. A missing or corrupt digest hides
comparison and leaves the executable plan unchanged. A deleted model loses
its origin during the graph save. Roll back the sender first and preserve
the table while protected readers still serve existing references.

See [issue 4302](https://github.com/dunay2/dvt/issues/4302) and the
[ETL evidence](../evidence/ED-20261214-raven-etl-qa.md).

## Q11 numeric fidelity

Implicit widening before a set or aggregate changes result types. Losing scale
can corrupt a total even if row counts match. Guard both boundaries with exact
signatures and checked decimal precision. Compare the source and both projected
queries in PostgreSQL before promotion. Older clients without the new arithmetic
signatures cannot edit such plans. Roll forward the contracts and projector
together and retain the original worksheet when refusing a conversion.

## Shared queries and scalar controls

Duplicating a shared source can change cost and evaluation. Allow only earlier
definitions in the same plan, keep a separate identity per consumer and render
one SQL declaration for each shared definition. Check the physical namespace
after rebinding. Refuse unproved scalar cardinality to prevent multiplying the
outer rows. A left join keeps the empty scalar result nullable.

Roll out the pinned contract profile, analysis and PostgreSQL projector together.
Before rollback retain original worksheet text and inventory documents with
references. Earlier readers must refuse unsupported documents. Never substitute
a partially expanded tree or drop one of the outputs.

## Projection reuse

Forwarding an input with missing or reordered fields could change the result
or expose a hidden column. Check the complete ordered mapping and publication
availability after dialect admission. Keep ordering metadata and bind the
result schema independently. Rollback restores the previous SQL rendering
without migrating saved model identities.
