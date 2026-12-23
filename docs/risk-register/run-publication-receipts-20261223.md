---
id: R-20261223-RUN-PUBLICATION-RECEIPTS
title: Attributing an output to another step or attempt
status: Mitigating
date: 2026-12-23
owners:
  - Contracts
  - API
  - Web
severity: High
probability: Medium
---

# Attributing an output to another step or attempt

## Risk

Selecting the last event can hide a confirmed sibling or expose a different
attempt. A terminal workflow snapshot can trail the event log. A later Run
can replace the table between consultation and sampling.

## Mitigation

Verify each event against the scoped Run, attempt, stored plan and step.
Reject duplicate destinations and incomplete counts. Read final receipts
even if the snapshot lags. Use the matched target and token for each
explicit sample. Discard stale responses. Preserve failed or cancelled
status alongside confirmed results.

## Rollout and detection

Deploy matching contract, API and Web builds. Reopen a known Run and compare
its confirmed targets with the recorded StepCompleted events. If they differ,
suspend sampling, reconcile plan and receipt identities and roll back the
client and API as a pair. Never republish to repair missing evidence.
See [acceptance evidence](../evidence/ED-20261223-run-publication-receipts.md).
