---
id: R-20261226-NATIVE-CANCELLATION-RECEIPTS
title: Missing confirmed publications on native cancellation
status: Mitigating
date: 2026-12-26
owners:
  - Temporal
severity: High
probability: Medium
---

# Missing confirmed publications on native cancellation

## Risk

Cancellation can interrupt a layer after one destination has committed.
Dropping the receipt hides the publication from the Run. Replaying a
previous workflow history against changed activity commands may diverge.

## Mitigation

Drain the layer and publish only completed results in order before the
native cancellation finalizer. A pending attempt requires its real receipt.
A retry must confirm the same token. A missing marker blocks further work.

## Rollout and detection

Drain active workflows before switching worker generations. Compare the
Temporal activity results with StepCompleted and the target markers.
Escalate discrepancies under #2679 and preserve the original Run identity.
See the [verification](../evidence/ED-20261226-native-cancellation-receipts.md).
