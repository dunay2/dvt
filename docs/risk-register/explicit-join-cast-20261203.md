---
id: R-20261203-EXPLICIT-JOIN-CAST
title: Explicit scalar conversion can reject a warehouse value
status: Mitigating
date: 2026-12-03
owners:
  - Web
  - PostgreSQL Projection
severity: Medium
probability: Low
---

# JOIN operand conversion

Text to integer and bigint to integer can reject malformed or out-of-range data.
The inspector labels that behaviour before acceptance. The canonical Cast stores
the failure policy and the PostgreSQL target rejects unsupported policies and
types. Column discovery includes types outside the admitted conversion profile.

The preview renders the validated predicate without reading warehouse rows
or saving the model. Saving the condition retains the existing edit revision,
scope checks and explicit Model Apply. The [evidence](../evidence/ED-20261203-explicit-join-cast.md)
records coverage of the conversion directions, projection and rejection paths.
