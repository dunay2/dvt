---
id: R-20261226-FLOW-PUBLICATION-REQUIREMENTS
title: Publishing before a required predecessor succeeds
status: Mitigating
date: 2026-12-26
owners:
  - Contracts
  - API
  - Web
  - Temporal
severity: High
probability: Medium
---

# Publishing before a required predecessor succeeds

## Risk

Two outputs can use independent input tables while the second must wait for
the first. Losing the requirement during editing or admitting a stale plan
could publish an invalid result. Treating the prerequisite as a physical
input could also introduce a false table dependency.

## Mitigation

Check visible publication identities in the saved Flow. Reject missing
prerequisites and cycles before admission. Bind the explicit requirement
to the plan digest and check it again against the authorized revision.
The worker checks the dependency set and uses tokens only for physical reads.

The optional stage order in #4363 introduces an additional risk when an
editor clears a stage or a stale plan omits one. Keep mandatory conditions
independent, rederive the union from the confirmed Flow and reject an
incomplete selection. Check the stage and mandatory cases separately.

## Rollout and detection

Drain active runs before deploying the strict contracts and consumers
together. Compare step completion events with the required order. Verify
that a predecessor failure leaves the prior dependent target intact.
Stop admissions and preserve the affected plan and receipts for #4363
if a dependent step starts early.

[Evidence](../evidence/ED-20261226-flow-publication-requirements.md)
