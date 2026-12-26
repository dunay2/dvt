---
id: R-20261226-TEMPORAL-WORKER-ACTIVITY-SLOTS
title: Remote activity capacity across shared Temporal queues
status: Mitigating
date: 2026-12-26
owners:
  - Temporal
  - Contracts
severity: Medium
probability: Medium
---

# Remote activity capacity across shared Temporal queues

## Risk

An oversized worker can exhaust external connections. A small pool can
delay activities across several Runs. Mixed deployments can make queue
capacity hard to estimate. The old mapper exposed process options derived
from an individual plan and had no production consumer.

## Mitigation

The deployment parser validates a positive integer before worker startup.
The worker uses a single value for remote activity admission and operational
reporting. The workflow controls the number of admitted steps per Run.
The service test verifies configured capacity before dispatch and reads
the published row back from PostgreSQL.

## Rollout and detection

Drain and restart each worker with its intended configuration. Verify
`/readyz` and the configured capacity gauge per process. Inspect queue wait
and activity intervals separately to assess saturation (#2665). To revert
a tuning change, restore the previous deployment value and restart. An
absent value selects the pinned SDK default of 100.
[Verification](../evidence/ED-20261226-temporal-worker-activity-slots.md).
