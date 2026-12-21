---
id: R-20261221-POSTGRES-ROUNDED-SHARE
title: Intermediate decimal rounding can move a PostgreSQL percentage across a tie
status: Mitigating
date: 2026-12-21
owners:
  - PostgreSQL Projection
  - Canvas Model Authoring
severity: High
probability: Low
---

# Precision and peer groups in percentage calculations

A scale imposed before rounding can change a result by a cent. Replacing
an implicit ordered frame with a cumulative ROWS frame can also exclude a
peer. Removing the explicit NULLIF changes a zero total into a query error.

## Response

Require the typed divisor guard and a direct subtotal. Use native intermediate
precision in the registered PostgreSQL scalar. Verify the final precision,
preserve peers and test zero totals separately. Publish contracts, readers
and projection together. Earlier readers must fail closed on the new
signature while retaining the stored document. Restore a compatible reader
before retrying an edit. Any move to a standard numeric composition needs
the same [round-trip evidence](../evidence/ED-20261221-postgres-rounded-share.md)
and continued support for existing plans.
