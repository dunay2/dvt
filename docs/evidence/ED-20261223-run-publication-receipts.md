---
title: Confirmed PostgreSQL publications in a Run
status: final
date: 2026-12-23
owners:
  - Contracts
  - API
  - Web
arc_level: ARC-2
breaking: true
code_refs:
  - packages/@dvt/contracts/src/schema-packs/common.ts
  - apps/api/src/application/services/getRunStatusUseCase.ts
  - apps/api/src/application/services/runDvtPostgresPublicationEvidence.ts
  - apps/web/src/app/services/runs/runPublicationSample.ts
  - apps/web/src/app/views/runs/RunResultPanel.tsx
  - apps/web/src/app/views/canvas/canvasSinkRunEvidence.ts
evidence:
  tests:
    - pnpm --dir packages/@dvt/contracts test dvt-postgres-result-evidence.contract.test.ts execution-context.test.ts validation.test.ts
    - pnpm --dir apps/api test:unit getRunStatusUseCase runModelSelection.test.ts postgresRunSelection.test.ts previewPlanRoute
    - pnpm --dir apps/web test:unit:run runsApiSnapshotMapper.dvtPostgresEvidence.test.ts canvasSinkRunEvidence.test.ts canvasShellNodeProjection.sinkEvidence.test.ts runExecutionProvenance runModelNavigation runDetailNavigation runsApiSnapshotMapper
    - pnpm --dir apps/web exec vitest run --config vitest.presentation.config.ts RunStates.dvtPostgresPublication.test.tsx useRunPublicationSample.test.tsx RunStates.timelineTrust.test.tsx RunPublicationSampleTemplate.test.tsx Canvas.routeStates.smoke.test.tsx CanvasShell.graphSurface.test.tsx --maxWorkers=3
    - pnpm --dir packages/@dvt/temporal-dvt-postgres-plugin test
    - pnpm validate:contracts
---

# Confirmed PostgreSQL publications in a Run

[Decision for #3207](https://github.com/dunay2/dvt/issues/3207#issuecomment-7993534615).
ADR-0066 gives each destination an independent transaction. GetRunStatus
projects the current attempt's StepCompleted receipts in admitted plan
order. A receipt must match the workspace, Run, attempt, step, plan,
workload, projected SQL and physical destination. The read model preserves
the overall workflow status even when a sibling table is already committed.

## Acceptance

- Exercise prior and future attempts, sibling steps, altered artifacts and
  different scopes. An ambiguous set never authorizes a sample.
- Check failed and cancelled Runs with a lagging snapshot. Check a running
  Run with a completed step. Keep table and row counts per result.
- Verify that the requested table, connection and token reach the authorized
  sample port. Suppress stale replies after navigation, scope change or
  replacement. A stored receipt does not guarantee historical row access.
- These tests cover the query boundary and Web presentation. The live
  three-destination acceptance and worker interruption belong to #4357.

## Cutover

Deploy the contract, API and Web client together. Use `publications` even
for one result. Require both row counts on every receipt. Drop the scalar
snapshot reader and inferred counts. Keep existing immutable events intact.
If a receipt fails validation, withhold the result. See the
[attribution risk](../risk-register/run-publication-receipts-20261223.md).
