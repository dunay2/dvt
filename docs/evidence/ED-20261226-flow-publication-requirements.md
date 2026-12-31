---
title: Mandatory Flow publication prerequisites
status: final
date: 2026-12-26
owners:
  - Contracts
  - API
  - Web
  - Temporal
arc_level: ARC-2
breaking: true
code_refs:
  - packages/@dvt/contracts/src/contracts/planner/WorkspaceGraphAuthoringDraft.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/DvtOperationalWorkload.v1.ts
  - packages/@dvt/contracts/src/contracts/engine/DvtPostgresRunBindings.v1.ts
  - apps/api/src/application/services/postgres/postgresPublicationTopology.ts
  - apps/api/src/application/services/postgres/postgresPlanPublications.ts
  - apps/api/src/application/services/postgres/DvtPostgresRunExecutionContextPreparer.ts
  - packages/@dvt/temporal-dvt-postgres-plugin/src/DvtPostgresStepActivity.ts
  - apps/web/src/app/views/canvas/canvasDraftAuthoring.ts
  - apps/web/src/app/views/canvas/canvasDraftLifecycleSnapshot.ts
  - packages/@dvt/contracts/src/contracts/planner/DvtPublicationRequirements.v1.ts
  - apps/web/src/app/views/canvas/CanvasFlowRequirements.tsx
  - apps/web/src/app/views/canvas/canvasRequirementPolicy.ts
  - apps/web/src/app/views/canvas/flowVersions/flowRevision.ts
evidence:
  tests:
    - pnpm --dir packages/@dvt/contracts exec vitest run --maxWorkers=4
    - pnpm --dir apps/api test:unit postgresRunSelection.test.ts postgresPlanPublications.test.ts RunExecutionContextBindingUseCase.dvt.test.ts
    - pnpm --dir apps/web test:unit:run canvasDraftLifecycleSnapshot.test.ts canvasDraftAuthoring.test.ts canvasProjectCanvasLifecycle.test.ts canvasGraphLifecycle.test.ts canvasDefinitionRemoval.test.ts canvasDraftDefinitionRemoval.test.ts canvasModelDefinitionUsage.test.ts
    - pnpm --dir apps/web test:canvas-presentation:run CanvasViewport.test.tsx
    - pnpm --dir apps/web test:canvas-architecture:run CanvasViewport.architecture.test.ts canvasInteractionCommandSurface.architecture.test.ts canvasGraphLifecycle.architecture.test.ts
    - pnpm --dir packages/@dvt/temporal-dvt-postgres-plugin exec vitest run --config vitest.config.ts
    - pnpm --dir apps/api test:integration:ci test/integration/dvtProtectedPreview.integration.test.ts
    - pnpm --dir apps/temporal-worker exec vitest run test/host/dvtDependentPublication.integration.test.ts --reporter=verbose --maxWorkers=1
    - pnpm validate:contracts
    - pnpm golden:validate
    - pnpm --dir apps/web test:unit:run flowRevision.test.ts canvasDraftLifecycleSnapshot.test.ts
    - pnpm --dir apps/web test:canvas-presentation:run CanvasFlowRequirements.test.tsx
    - node scripts/run-selected-closure-live-proof.cjs --spec apps/web/cypress/e2e/canvas/canvas-dvt-flow-publication-live.cy.ts
---

# Mandatory Flow publication prerequisites

[Design and acceptance](https://github.com/dunay2/dvt/issues/4363#issuecomment-8099724509)
under GH-4363-PUBLICATION-REQUIREMENTS. The saved Flow declares a required
publication by visible node ID. The editor preserves the declaration when
building the next draft. PreviewPlan rejects incomplete selections and
CompilePlan orders the combined dependencies. StartRun compares the exact
requirements with the authorized draft before reading credentials.

The PostgreSQL activity checks every dependency and forwards only physical
inputs to the publisher. An explicit requirement on an existing input
changes the plan identity but keeps a single dependency. An independent
prerequisite introduces no SQL reference or source token.

## Verification

The protected preview tests cover missing predecessors, mixed cycles,
selection order and the physical overlap case. The admission tests reject
omitted or invented requirements. The PostgreSQL and Temporal fixture
requires TF before the total even though the total reads only GC. Success
publishes the GC row after both confirmations. Failure preserves the prior
total and prevents the dependent step from starting.

A removal regression covers both the graph command and the saved definition
catalog. A surviving consumer blocks removal of its predecessor. Removing
the consumer drops only its own rule. A joint removal is independent of
selection order. The remaining draft passes contract validation. The viewport
test checks React Flow admission before incident edges can be removed.

When saving an existing Flow, the active projection supplies the complete
publication policy. Removing the last rule or stage clears it from both the
active document and its project entry. The snapshot test starts from a saved
project with two Flows and validates the result against the draft contract.
It also checks that the other Flow is preserved.

Restoring a reviewed Git revision applies its requirements and stages with
its graph. The revision can remove both fields. The project keeps the current
access policy, environment and document kind. The test restores a version
without a consumer and then restores the version with that consumer and its
prerequisites. Invalid references still reject the replacement.

## Optional stages

[Design](https://github.com/dunay2/dvt/issues/4363#issuecomment-8105461983) under
GH-4363-FLOW-PUBLICATION-STAGES. The checked cases cover the saved order,
duplicate or foreign IDs, the active mirror, preserving mandatory rules when
removing a stage, and rejecting a stale effective prerequisite before
credentials. The protected preview compares the ordered and free selections
and checks that a stage does not introduce a table read.
[Browser proof](https://github.com/dunay2/dvt/issues/4363#issuecomment-8105613172)
uses the live protected Flow publication spec on isolated PostgreSQL.

## Rollout

Drain active runs and deploy the contracts, API, worker and editor together
before saving a Flow with requirements. Strict consumers must understand
the new fields. Check the bound plan digest and terminal events before
enabling the first such Flow. For rollback, stop new admissions, drain
affected runs and keep the matching readers for those revisions.

[Risk](../risk-register/flow-publication-requirements-20261226.md)
and [operational contract](../contracts/planner/dvt-operational-workload-v1.md#mandatory-publication-prerequisites).
