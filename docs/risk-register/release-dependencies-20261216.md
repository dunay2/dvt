---
id: R-20261216-RELEASE-DEPENDENCIES
title: Incompatible runtime and tooling versions in Raven 0.25.0
status: Mitigating
date: 2026-12-16
owners:
  - '@dvt/adapter-temporal'
  - CI Governance
severity: High
probability: Low
---

# Incompatible runtime and tooling versions in Raven 0.25.0

A partial SDK update can leave the Temporal client and worker on different
releases. The test runner can also load mismatched internal packages through
workspace overrides. Separate setup-node pins can produce different runtimes
in the shared action and the release integrity workflow.

## Controls

- Update all Temporal consumers together and test the worker and adapter.
- Compare direct package integrity against the individual dependency proposals.
  Install from the frozen lock and check shared Vitest overrides, lint and types.
- Verify contract schemas and golden paths. Keep the existing workflow
  permissions, release route restrictions and candidate checks.
- A passing package upgrade can hide drift between an accepted decision and
  the release tree. Check both directions of ADR traceability against actual
  owners, including the StartRun binding. If an attribution is wrong, correct
  the header and governed path together and rerun the gate without adding
  exceptions.
- Check the published commit against the version manifest before creating a
  release. If validation fails, withhold publication and correct the candidate
  through the same review route. Revert manifests and lock together if needed.

See the [integration evidence](../evidence/ED-20261216-release-dependencies.md).
