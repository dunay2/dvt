---
id: R-20261226-PROTECTED-PUBLICATION-TOPOLOGY
title: Missing or cyclic dependencies between publications
status: Mitigating
date: 2026-12-26
owners:
  - API
  - Temporal
  - Web
severity: High
probability: Medium
---

# Missing or cyclic dependencies between publications

## Risk

A downstream model may consume an earlier version of an omitted island
table. A cycle prevents execution. A modified step can hide a predecessor
from the reviewed plan.

## Mitigation

Resolve protected branches against one saved Flow. Reject omitted producers
and duplicate destinations. The planner checks cycles, and the admission
service compares the physical predecessors against ordered plan steps before
dispatch. The worker checks the same identities and confirms their markers
under PostgreSQL locks.

## Rollout and detection

Deploy matching API, client, contracts and workers together. Drain older
workers before using dependent publications. Review the displayed dependencies
and inspect rejected selections and stale inputs. Each committed destination
has its own receipt. A failed downstream step leaves prior commits intact.
For rollback, drain active Runs and restore the matching deployment.
[Verification](../evidence/ED-20261226-protected-publication-topology.md).
