---
id: R-20261223-RUN-PUBLICATION-SET
title: Misbinding a PostgreSQL step to a sibling publication
status: Mitigating
date: 2026-12-23
owners:
  - Contracts
  - API
  - Temporal
severity: High
probability: Medium
---

# Misbinding a PostgreSQL step to a sibling publication

## Risk

Resolving a destination by position can attach the wrong predecessor or
receipt to a step. An older worker cannot interpret an immutable context
containing multiple publications. A reader of an independently scheduled
sibling table can consume a result from a previous Run.

## Mitigation

StartRun rejects mixed scope, connection, draft or selection, overlapping
targets and reads of selected destinations before dispatch. Tokens cover the
entire set. The activity resolves a step by ID and verifies the workload
against the immutable context. ADR-0066 still fences each transaction.
A failed sibling does not undo a confirmed table. Consumers must report
outcomes per step and distinguish partial failure from overall success.

## Rollout and detection

Drain existing Runs before deploying the matching worker and API. For a
rollback stop admission, reconcile confirmed effects and replace the pair
together. Never replay a previous context through another version or retry
a publication with an uncertain outcome as a new Run. Investigate binding
or receipt rejections against the admitted plan and publication records.
See [acceptance evidence](../evidence/ED-20261223-run-publication-set.md).
