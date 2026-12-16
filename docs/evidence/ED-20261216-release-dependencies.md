---
title: Raven 0.25.0 dependency integration
status: draft
date: 2026-12-16
owners:
  - '@dvt/adapter-temporal'
  - CI Governance
arc_level: ARC-2
breaking: false
code_refs:
  - package.json
  - pnpm-lock.yaml
  - apps/temporal-worker/package.json
  - packages/@dvt/adapter-temporal/package.json
  - packages/@dvt/contracts/package.json
  - packages/@dvt/contracts/src/contracts/canvas/WorksheetCanvasModelRequest.v1.ts
  - packages/@dvt/contracts/src/contracts/entities/EntityModel.v1.ts
  - packages/@dvt/contracts/src/contracts/local-data/LocalDataWorkbench.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/DbtFileExecutionGraph.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/WorkspaceInstancePublication.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/WorkspaceInstanceSource.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/WorkspaceNodeInstanceReference.v1.ts
  - apps/api/src/application/services/startRunRequestBinding.ts
  - traceability.config.json
  - apps/web/package.json
  - .github/actions/setup-node-pnpm/action.yml
  - .github/workflows/release.yml
evidence:
  tests:
    - packages/@dvt/adapter-temporal/test/activities.test.ts
    - pnpm install --frozen-lockfile
    - pnpm validate:contracts
    - pnpm golden:validate
    - pnpm test:contracts
    - pnpm traceability:adr0
    - pnpm verify:prepush
---

# Raven 0.25.0 dependency integration

[The release review](https://github.com/dunay2/dvt/issues/4380) combines the
eight dependency proposals and [the version proposal](https://github.com/dunay2/dvt/pull/3991)
using the [existing promotion route](../guides/pr-preflight-and-ci-triage.md#pull-request-targets).
The application commands, query scopes and serialized contracts remain unchanged.

## Verification

The combined lock resolved all 14 directly proposed npm packages with the
integrity values recorded on the corresponding Dependabot branches. The five
internal Vitest overrides follow 5.1.2. The Temporal worker, clients, activity
and workflow libraries resolve to one 1.27.0 SDK family.

The composite setup action and direct workflow steps use the same setup-node
commit. CodeQL initialization and analysis share the same commit. Only the
action pins changed in the workflows. The Release workflow still runs on a
push to main and checks its governance credential.

## Release traceability

The full comparison with main exposed six missing decision links and one
missing version on V1 contracts. The headers record their existing decisions
without changing the schemas. The reverse check also requires the binding in
[ADR-0072](../adr/ADR-0072-start-run-request-replay.md). StartRunRequestBinding
hashes the authorized principal, scope and command without the provisional run
ID. Include that service in the governed paths and verify the existing replay
tests, including receipt loss and changed requests. Keep the issue baseline
unchanged.

Keep the [dependency risk controls](../risk-register/release-dependencies-20261216.md)
with this candidate. Record the final release checks and published revision
on the governing issue.
