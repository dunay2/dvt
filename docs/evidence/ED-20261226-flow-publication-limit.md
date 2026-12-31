---
title: Reviewed publication limits for a protected Flow
status: final
date: 2026-12-26
owners:
  - Contracts
  - API
  - Web
arc_level: ARC-2
breaking: true
code_refs:
  - packages/@dvt/contracts/src/contracts/planner/TransformationFlowPreview.v1.ts
  - packages/@dvt/contracts/src/schema-packs/plan-preview-request.ts
  - apps/api/src/entrypoints/http/previewPlanRouteParser.ts
  - apps/api/src/application/services/PreviewPlanUseCase.ts
  - apps/web/src/app/views/canvas/CanvasOutputPicker.tsx
  - apps/web/src/app/views/canvas/canvasDvtPreviewProjection.ts
  - apps/web/src/app/views/canvas/canvasRunSelection.ts
  - apps/web/src/app/services/plans/planViewMapper.ts
evidence:
  tests:
    - pnpm --dir packages/@dvt/contracts exec vitest run test/validation.test.ts test/plan-preview-provenance.contract.test.ts
    - pnpm --dir apps/api test:unit previewPlanRoute.inputPolicy.test.ts PreviewPlanUseCase resolveAuthorizedDvtPreviewSelection postgresPlanPublications
    - pnpm --dir apps/api test:integration:ci test/integration/dvtProtectedPreview.integration.test.ts
    - pnpm --dir apps/web test:unit:run canvasInteractionStore.test.ts canvasRunSelection.test.ts canvasPlanReadiness.test.ts canvasDvtSinkPreview.test.ts canvasPlanAction.dvtProtectedPreview.test.ts canvasFlowExecutionAction.test.ts canvasExecutionSelectionRecovery.test.ts useCanvasInspectorListOrder.test.ts
    - pnpm --dir apps/web exec vitest run --config vitest.presentation.config.ts CanvasViewport.test.tsx --maxWorkers=2
    - node scripts/run-selected-closure-live-proof.cjs --spec apps/web/cypress/e2e/canvas/canvas-dvt-flow-publication-live.cy.ts,apps/web/cypress/e2e/canvas/canvas-dvt-terminal-transform-preview-live.cy.ts
    - pnpm validate:contracts
    - pnpm golden:validate
---

# Reviewed publication limits for a protected Flow

[Decision for #3207](https://github.com/dunay2/dvt/issues/3207#issuecomment-8000512371)
and [operational workload](../contracts/planner/dvt-operational-workload-v1.md).
The review binds the selected roots and limit to the proposed plan. The
existing planner writes the same limit into the configuration of every step.
An unchanged root set with a different limit requires a fresh Preview.

## Verification

- Contract and parser tests reject an omitted policy, unbounded admission,
  extra fields, invalid limits and a policy on an external graph request.
- The protected PostgreSQL integration test persists different plan identities
  for the same three roots at limits one and two. The UI checks the workload
  limit on every mapped step before enabling StartRun.
- Native Chrome used the live API, Temporal and PostgreSQL with three worker
  slots. The sequential case and the case changing only the limit each started
  one Run, reopened the result and verified three receipts against physical
  rows. Cancel kept the previous plan. Confirming the new limit disabled
  execution until a fresh plan was available.
- The separate [interval proof](https://github.com/dunay2/dvt/issues/4357#issuecomment-8094704852)
  covers observed worker overlap. This browser proof verifies the reviewed
  policy, persisted identity and results.
- The layout cleanup groups the identity of a card or list in typed parameters.
  The ordering tests and component tests cover scope changes and removal of
  obsolete entries. [Layout decision](https://github.com/dunay2/dvt/issues/3766#issuecomment-8081321495).

[Rollout and risk](../risk-register/flow-publication-limit-20261226.md).
