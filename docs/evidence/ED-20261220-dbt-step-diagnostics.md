---
title: Recover native dbt observations from the terminal Run step
status: draft
date: 2026-12-20
owners:
  - API
  - Web
  - '@dvt/temporal-dbt-plugin'
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/dbt-project/DbtStepEvidence.v1.ts
  - packages/@dvt/contracts/src/schema-packs/run-events.ts
  - packages/@dvt/contracts/src/contracts/dbt-project/dbtStepBinding.ts
  - packages/@dvt/temporal-dbt-plugin/src/diagnostics/streamDbtEvents.ts
  - packages/@dvt/temporal-dbt-plugin/src/diagnostics/dbtAttemptEvidence.ts
  - apps/temporal-worker/src/runtime/dbtDiagnosticPublisher.ts
  - packages/@dvt/artifacts/src/contentAddressed/resolveContentAddressedArtifactRuntime.ts
  - apps/api/src/application/services/readDbtStepEvidence.ts
  - apps/api/src/infrastructure/dbt/DbtStepEvidenceReader.ts
  - apps/api/src/entrypoints/http/readDbtStepEvidenceRoute.ts
  - apps/web/src/app/views/runs/DbtStepEvidenceDialog.tsx
  - apps/web/cypress/e2e/dbt/dbt-test-diagnostics-live.cy.ts
evidence:
  tests:
    - pnpm --filter @dvt/contracts test
    - pnpm --filter @dvt/contracts schema:verify
    - pnpm validate:contracts
    - pnpm golden:validate
    - pnpm --filter @dvt/adapter-temporal test
    - pnpm --filter @dvt/artifacts test
    - pnpm --filter @dvt/adapter-postgres test
    - pnpm --filter @dvt/state-store exec vitest run
    - pnpm --filter @dvt/engine exec vitest run test -t 'StepCompleted|StepFailed|RunEvent|StepStarted'
    - pnpm --filter @dvt/temporal-dbt-plugin exec vitest run --config vitest.config.ts
    - pnpm --filter dvt-temporal-worker exec vitest run --config vitest.config.ts
    - pnpm --filter dvt-temporal-worker exec vitest run --config vitest.config.ts test/host/runTemporalWorkerHost.test.ts
    - pnpm --filter dvt-temporal-worker exec vitest run --config vitest.config.ts test/host/dvtPostgres.service.integration.test.ts
    - pnpm --filter dvt-api test:unit test/application/services/readDbtStepEvidence.test.ts test/entrypoints/http/getRunEventsRoute.test.ts test/entrypoints/http/registerProtectedRuntimeRoutes.test.ts test/entrypoints/http/protectedRuntimeRouteDependencies.test.ts test/modules/resolveContentAddressedArtifactRuntime.test.ts
    - pnpm --filter @dvt/web test:unit:run src/app/services/runs src/app/views/runs src/app/services/composition/appServices.test.ts
    - pnpm --filter @dvt/web test:presentation:run src/app/views/RunsView.test.tsx src/app/views/runs src/app/queries/runEventFeedQuery.test.tsx
    - pnpm --filter @dvt/web test:presentation:run src/app/views/runs/DbtStepEvidenceDialog.test.tsx
    - node scripts/run-selected-closure-live-proof.cjs --spec apps/web/cypress/e2e/dbt/dbt-test-diagnostics-live.cy.ts
---

# Native dbt evidence on a terminal step

[Design and responsibility review](https://github.com/dunay2/dvt/issues/2474#issuecomment-7887759562)
applies ADR-0003 and ADR-0060. The temporal dbt plugin consumes structured
events while the process runs. The existing worker publishes one bounded
content-addressed observation per returned attempt. The canonical
[terminal event](../architecture/components/engine/contracts/engine/RunEvents.v1.md)
optionally carries its reference, never stdout or a business output.
`ReadDbtStepEvidence` authenticates the existing Run events action and
matches the protected step and attempt before the UI can present it.

## Observations

- Chrome, Temporal, PostgreSQL and dbt Core 1.12.8 with dbt-postgres 1.11.0
  produced model success and one failing assertion on
  `run_01a293cc-dc02-73b8-af8b-afb57813cc35`. Sequence 6 returned identical
  evidence on reopen, full reload and after fixing the project and observing
  a passing test in `run_01a293cd-94e3-71f3-af04-a5a581e3ef7f`. The user opened
  both outcomes from the existing event list. No direct log access was needed.
- The worker materialized and queried three PostgreSQL views under a private
  profile. Each step had a distinct evidence hash. The legacy PostgreSQL
  worker service proof passed with the current source contract. Windows ran
  17 host cases. The two Linux signal cases passed separately in an isolated
  container, including a real forced shutdown error and readiness withdrawal.
- The plugin tests cover progressive JSON events, invalid and oversized lines,
  a verbose child exceeding 10 MB, warnings, interruption of a real process,
  distinct attempts and persistence failure for either terminal outcome.
  A cancellation before the activity returns cannot fabricate a terminal
  receipt. There is no independent event feed or new telemetry exporter.
- The API rejects unreadable, malformed, altered and cross-scope observations.
  The web tests cover both languages, keyboard focus recovery and stale identity.
  The data test count is diagnostic metadata. Retrieval of failed data rows
  requires a separate data grant and is outside this diagnostic contract.
- Golden validation used an isolated migrated database. Five golden cases
  passed and the suite retains its existing excluded retry case 10.
  The unit invocations use their existing integration gates. Native proofs
  above exercise the affected deployments separately.

## Compatibility

Readers must accept missing diagnostic fields before enabling the writer.
Older events stay readable without manufacturing evidence. A failed
diagnostic write records unavailability without retrying dbt. Retention and
access use the [artifact boundary](../architecture/components/lineage-worker/artifact-lineage-extraction-component.md).
See the [disclosure risk](../risk-register/dbt-step-diagnostics-20261220.md).
