---
title: Protected PostgreSQL publication topology
status: final
date: 2026-12-26
owners:
  - Contracts
  - API
  - Web
  - Temporal
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/engine/DvtPostgresRunBindings.v1.ts
  - apps/api/src/application/services/postgres/postgresPublicationTopology.ts
  - apps/api/src/application/services/postgres/postgresPlanPublications.ts
  - apps/api/src/application/services/postgres/postgresRunSelection.ts
  - apps/api/src/application/services/PreviewPlanUseCase.ts
  - apps/web/src/app/components/planPreview/PlanPreviewSteps.tsx
  - packages/@dvt/temporal-dvt-postgres-plugin/src/DvtPostgresStepActivity.ts
evidence:
  tests:
    - pnpm --dir apps/api test:unit postgresPlanPublications.test.ts postgresRunSelection.test.ts PreviewPlanUseCase resolveAuthorizedDvtPreviewSelection getRunStatus
    - pnpm --dir apps/api test:integration:ci test/integration/dvtProtectedPreview.integration.test.ts
    - pnpm --dir packages/@dvt/contracts exec vitest run test/dvt-postgres-run-context.contract.test.ts test/validation.test.ts
    - pnpm --dir apps/web test:unit:run plansService.preview.test.ts canvasRunSelection.test.ts canvasPlanReadiness.test.ts
    - pnpm --dir apps/web exec vitest run --config vitest.presentation.config.ts PlanPreviewModal --maxWorkers=2
    - pnpm --dir packages/@dvt/temporal-dvt-postgres-plugin exec vitest run --config vitest.config.ts
---

# Protected PostgreSQL publication topology

[Flow decision](https://github.com/dunay2/dvt/issues/4357#issuecomment-8095343348)
and [cycle handling](https://github.com/dunay2/dvt/issues/4357#issuecomment-8095780410).
The domain uses the tuple of connection, schema and relation. Preview derives
dependencies for the selected publications and checks for missing producers
in the protected draft. The planner owns cycle detection and order. The
reviewed plan exposes step predecessors. StartRun rechecks the edges and
the authorized draft before reading credentials.

## Verification

- Two instances publish distinct island tables. A third model reads both
  through UNION ALL. The real planner and PostgreSQL plan store preserve
  both predecessor IDs and the same plan reference for reversed selection.
- An omitted island and a cycle both yield a selection rejection. Altered
  dependencies fail before connection access and dispatch.
- A hidden model definition may own the same destination as a visible
  instance. Only the resolved visible instance is required. The test removes
  the definition from the active placement list and checks both inclusion
  and omission. [Review](https://github.com/dunay2/dvt/pull/4527#discussion_r5061164628).
- Contract tests cover duplicate reads, schema, case and own-target identity.
  Client tests cover the mapped predecessors and the plan dialog.
- The worker verifies each managed input using the publication guard.
  The protected integration fixture deliberately lacks the executor capability.
  Its result verifies persisted plans. The real closure and loss of a receipt
  require separate execution evidence under #4357.

[Risk and rollout](../risk-register/protected-publication-topology-20261226.md).
