---
id: R-20261210-DBT-CANVAS-ROW-PREVIEW
title: A dbt preview can outlive its project revision or connection
status: Mitigating
date: 2026-12-10
owners:
  - dbt Project Analysis
  - Canvas Model Authoring
severity: High
probability: Low
---

# dbt preview revision and connection

A preview request can race with a file edit or a working context change. The
API checks the visible revision before compilation, accepts only the current native
artifact, verifies the governed connection and runs a bounded read-only transaction.
The browser compares the captured context before accepting the response.

Use the [preview execution evidence](../evidence/ED-20261210-dbt-canvas-row-preview.md)
to investigate stale results. Compilation reuse uses the existing bounded native
cache and its profile, runtime and source fingerprints. The cache stores compilation
artifacts, and the PostgreSQL sample reads current rows.
