---
id: R-20261226-PUBLISHED-SOURCE-GUARD
title: Superseded inputs in a dependent PostgreSQL publication
status: Mitigating
date: 2026-12-26
owners:
  - Adapters
  - Temporal
severity: High
probability: Medium
---

# Superseded inputs in a dependent PostgreSQL publication

## Risk

Two Runs can publish different versions of the same stable table. A reader
using only a schema lock can consume the wrong version. A missing input can
otherwise be misclassified as a transient provider failure.

## Mitigation

The worker derives the expected tokens from authenticated Run bindings and
checks the step dependencies. PostgreSQL takes SHARE locks in a stable order
on those managed inputs, validates the marker, ownership and schema under the
lock and holds it through the destination transaction. A missing or replaced
source raises `STALE_PUBLICATION_SOURCE`. Existing source schema checks and
destination CAS remain authoritative.

An acknowledged or recovered publication can outlive the version of an
input. Replay checks the destination token, ownership, schema and row count
under its own lock. A retry of that committed token writes zero rows.

## Rollout and detection

Drain active workers and deploy the plugin and PostgreSQL adapter together.
The publication call requires an explicit source publication list. Watch
lock waits, statement timeouts and stale-source rejections. An operator can
review fresh sources in a new plan after a conflict. For a deployment
rollback, drain workers and restore the matching packages together.
[Verification](../evidence/ED-20261226-published-source-guard.md).
