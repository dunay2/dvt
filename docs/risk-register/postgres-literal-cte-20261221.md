---
id: R-20261221-POSTGRES-LITERAL-CTE
title: Local values can obscure external input authority
status: Mitigating
date: 2026-12-21
owners:
  - PostgreSQL Projection
  - Canvas Model Authoring
severity: High
probability: Low
---

# Literal CTE inputs in connected models

Treating every Read as a warehouse input blocks a calendar or a validity
table built from constants. Ignoring every virtual Read could accept a
forged binding or hide a physical dependency from the publication check.

Require the literal row contract for each local operand. Retain the
same source ID from authorization through field publication. Exclude only
validated local unions from the operational set count. Verify the selected
graph and the saved revision before publication. Reject lossy fallback casts.
See the [negative cases and the real JOIN](../evidence/ED-20261221-postgres-literal-cte.md).

## Response

Roll out contracts, projections and both application consumers together.
If an older build cannot read a connected literal plan, prevent writes and
retain its original document. Restore a compatible build before reopening
and verifying the saved digest. Never replace a missing binding with a
default connection or retry publication as an untracked SQL statement.
