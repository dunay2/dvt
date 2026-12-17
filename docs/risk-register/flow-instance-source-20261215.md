---
id: R-20261215-FLOW-INSTANCE-SOURCE
title: Incorrect PostgreSQL source after a shared model changes
status: Mitigating
date: 2026-12-15
owners:
  - API
  - Web
severity: High
probability: Low
---

# A shared revision may invalidate a local input

An instance can read the wrong table if one consumer silently falls back to
the definition or reuses SQL from an earlier preview.

## Controls

- Resolve the source by ID in the protected graph. Require a single named
  Read and the same PostgreSQL connection. An unresolved binding cannot
  supply SQL. Keep the original definition unchanged.
- Compare fields against the current read schema. Reject duplicate mappings,
  missing fields, incompatible types and nullability. A compatible physical
  type cannot prove that the two columns use the same business unit.
- Preserve the dependency gate. Recheck the authorized revision on admission.
  Concurrent edits after admission require a new preview for subsequent runs.
- Watch for rejected projections after a model revision. Repair aliases or
  explicitly restore inheritance in the inspector. Before rolling readers
  back, export affected drafts and restore inheritance with the current
  writer. An older strict schema can reject the optional property.

[Acceptance evidence](../evidence/ED-20261215-flow-instance-source.md)
covers the single-output pilot.
