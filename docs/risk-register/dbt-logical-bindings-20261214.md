---
id: R-20261214-DBT-LOGICAL-BINDINGS
title: Logical dbt names and physical targets
status: Mitigating
date: 2026-12-14
owners:
  - API
  - Web
severity: Medium
probability: Low
---

# Logical dbt names and physical targets

A physical rename can disconnect a consumer if a file generator substitutes the
warehouse identifier for the logical resource name. A stale catalog can also
resolve a name in the wrong project. Strict readers can reject new response keys.

## Controls

- Resolve the worksheet's literal relation calls against the fresh, authorized
  projection within the existing publication lock. Reject ambiguous and self
  references. Keep dynamic templates in the native dbt file editor.
- Group Canvas source entries deterministically. Refuse duplicates and inconsistent
  physical locations. Keep file ownership and connection permissions unchanged.
- Deploy the API first. Only the `dbt-relation-bindings.v1` projection adds
  `modelAlias` and `sourceLocation`. Both the default and
  `governed-source-identity.v1` response retain their existing fields.

## Detection and recovery

Check the [round-trip evidence](../evidence/ED-20261214-dbt-logical-bindings.md)
and compare the compiled targets and manifest edges after changing a binding.
If clients fail to read a projection, roll back the web client before the API.
Keep project files intact and reparse with dbt. Runtime warehouse access and data
correctness still depend on the selected connection and physical tables.
