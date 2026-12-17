---
id: R-20261214-DBT-FILE-SEEDS
title: Accidental replacement of dbt seed data
status: Mitigating
date: 2026-12-14
owners:
  - API
  - Web
  - '@dvt/temporal-dbt-plugin'
severity: High
probability: Low
---

# Accidental replacement of dbt seed data

A seed can replace rows at its bound destination. Loading an upstream CSV
implicitly when preparing a model could overwrite an existing table.

## Controls

- Require an explicit selection. Keep source nodes and unrequested seeds
  out of executable closure. Display the project revision and destination
  before the user starts a run.
- Recheck file authority, permission scope and target on the server.
  Reject a selector with no matching identity or multiple candidates.
  Reject fallback selection for a seed in the worker.
- Review the run events, step identity and target rows on an isolated
  connection using the [execution proof](../evidence/ED-20261214-dbt-file-seeds.md).

## Response

Suspend further loads to the affected destination and retain plan and run
identifiers. Check the recorded project revision and destination with the
data owner. Recover the previous contents from a verified database backup
or an approved previous CSV. Rolling back application code cannot restore
overwritten rows.
