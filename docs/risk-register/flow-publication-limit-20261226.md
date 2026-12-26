---
id: R-20261226-FLOW-PUBLICATION-LIMIT
title: Protected Flow publication policy and plan identity
status: Mitigating
date: 2026-12-26
owners:
  - Contracts
  - API
  - Web
severity: High
probability: Medium
---

# Protected Flow publication policy and plan identity

## Risk

A stale preview can expose a different admission limit from the one the
operator selected. A mixed installation can reject a protected request
during rollout. Concurrent independent publications can increase database
load and leave individually committed results when a sibling fails.

## Mitigation

The protected request requires an explicit policy bounded by the selected
root count. The planner records the effective limit per step. The UI checks
the selection signature and each step before StartRun. The default is one
publication at a time. The deployment owns worker slots separately.
Each destination retains its own predecessor check and receipt.

## Rollout and detection

Deploy the contracts, API and web client together. Reload open clients and
prepare a new preview before execution. Inspect the displayed limit, plan
identity and individual receipts. If load increases, select one at a time
and review the new plan. For deployment rollback, restore the matching
client and API together after draining active Runs.
[Verification](../evidence/ED-20261226-flow-publication-limit.md).
