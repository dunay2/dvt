---
id: R-20261221-POSTGRES-ROUNDED-WINDOW
title: Widening a PostgreSQL average before rounding can alter a monetary value
status: Mitigating
date: 2026-12-21
owners:
  - PostgreSQL Projection
  - Canvas Model Authoring
severity: High
probability: Low
---

# Precision and version compatibility for moving averages

Casting the source to a scaled decimal can change PostgreSQL's native
intermediate result. Integer averaging can discard the fraction entirely.
Keep the field as bigint until the PostgreSQL average completes. Require a
bounded result scale and checked numeric output. A type argument is metadata
and must not displace the partition or ordering operands.

## Response

Roll out contracts, compiler and readers together. Older readers must reject
the private signature and preserve the original document. Restore a compatible
reader before retrying an edit. Keep existing versions readable during any
migration to standard extension support. Recheck the
[frame, lineage and precision evidence](../evidence/ED-20261221-postgres-rounded-window.md)
before changing the signature, input type or rounding boundary.
