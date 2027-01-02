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
- Source aliases can disagree with compiled package exports. Verify the
  scoped Substrait facade against the package export and run the complete
  dependency guard, including the negative cases for private imports.
- A logical alias can identify a different physical relation. Reject malformed
  identifiers before preview or publication. Use the same physical identifier
  for projection and protected coverage. Reject the logical alias when the
  two differ. Confirm that new worksheet models
  appear under the same Git path before and after a Canvas save.
- A stalled cursor must never publish a partial batch. Verify portal closure,
  read-only transactions, bounded fetches and the client deadline. If either
  PostgreSQL reader regresses, hold publication and revert the shared reader
  and both consumers together.
- A rebind can leave the old table in the saved logical plan. Check the
  catalog identity against the selected source and refresh every matching
  physical occurrence in the execution copy. Keep the final closure check
  and reject stale revisions. Roll back the projection change if either
  preview or publication resolves an unauthorized relation.
- Check the published commit against the version manifest before creating a
  release. If validation fails, withhold publication and correct the candidate
  through the same review route. Revert manifests and lock together if needed.

- The December 28 promotion exposed missing contract provenance. A wrong ADR
  could assign authority to the wrong layer. Check each link against its
  accepted decision, compare the code below each header with the previous
  revision and require the traceability gate before promotion.

- The December 31 build exposed missing returns after package checks passed.
  Run the root compiler with `noImplicitReturns` and check absence cases in
  dbt admission and PostgreSQL projection before the next promotion.

See the [integration evidence](../evidence/ED-20261216-release-dependencies.md).
