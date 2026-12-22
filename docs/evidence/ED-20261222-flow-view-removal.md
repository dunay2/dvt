---
title: Remove a confirmed project Flow view
status: draft
date: 2026-12-22
owners:
  - API
  - Web
  - '@dvt/contracts'
arc_level: ARC-2
breaking: false
code_refs:
  - apps/api/src/entrypoints/http/workspaceFilesRequestScope.ts
  - apps/api/src/entrypoints/http/workspaceFilesRoutes.ts
  - apps/api/test/infrastructure/workspaceFiles/LocalWorkspaceFileHistoryRepository.test.ts
  - apps/web/src/app/views/canvas/flowViews/FlowViewDialogs.tsx
  - apps/web/src/app/views/canvas/flowViews/useFlowViews.ts
  - apps/api/src/application/services/deleteFlowViewUseCase.ts
  - apps/api/test/application/services/deleteFlowViewUseCase.test.ts
  - apps/api/test/entrypoints/http/deleteFlowViewRoutes.test.ts
  - apps/web/cypress/support/projectViewRemoval.ts
  - apps/web/src/app/services/workspace/workspaceFiles.api.ts
  - packages/@dvt/contracts/src/contracts/canvas/FlowView.v1.ts
  - packages/@dvt/contracts/test/canvas/FlowView.v1.test.ts
evidence:
  tests:
    - pnpm --filter @dvt/contracts build
    - pnpm --filter @dvt/contracts typecheck
    - pnpm --filter @dvt/contracts test
    - pnpm --filter @dvt/contracts schema:verify
    - pnpm validate:contracts
    - pnpm golden:validate
    - node scripts/compare-hashes.cjs
    - pnpm --dir apps/api test:unit test/entrypoints/http/workspaceFilesRoutes.test.ts test/entrypoints/http/deleteFlowViewRoutes.test.ts test/application/services/deleteFlowViewUseCase.test.ts test/infrastructure/workspaceFiles test/entrypoints/http/workspaceFileHistoryRoutes.test.ts test/application/services/saveWorkspaceFileContentUseCase.test.ts --no-file-parallelism
    - pnpm --dir apps/api test:unit test/app.test.ts
    - pnpm --dir apps/api lint
    - pnpm --dir apps/api typecheck
    - pnpm --filter @dvt/web test:unit:run flowView modelVersion canvasViewportBounds appServices
    - pnpm --filter @dvt/web test:presentation:run FlowViewExplorer ProjectDefinitionAction ProjectFlowRemoval CanvasGraphSurface modelVersion AppServicesContext
    - pnpm --dir apps/web exec vitest run --config vitest.workspace-services.config.ts
    - pnpm --filter @dvt/web test:architecture:run workspacePortDecomposition workspaceServicesVitestLane codeMonacoEditableAccess canvasStartupBootstrapPublication canvasDraftLifecycle CanvasShell canvasAuthoringRuntime canvasProjectCanvas cypress.supportCapabilities
    - pnpm --filter @dvt/web typecheck --incremental --tsBuildInfoFile 'F:/segundodvt/dvt/.dvt/tmp/raven-coordination-20261221/webcheck.tsbuildinfo'
    - pnpm --filter @dvt/web lint
    - pnpm --filter @dvt/web test:e2e:native -- --browser chrome --spec 'cypress/e2e/canvas/canvas-model-session.cy.ts'
---

# Remove a confirmed project Flow view

## Boundary

[Issue 4490](https://github.com/dunay2/dvt/issues/4490#issuecomment-7943643138)
defines the selection and confirmation rules. The
[Files boundary](../architecture/components/web/code-workbench-workspace-files-component.md)
owns the working copy. `DeleteFlowView` requires file read and save grants in
one workspace scope. The shared V1 contract binds the name to a flat path and
checks the stored view against the tenant, project and environment.
The command rejects other file families before reading them. The repository
checks the confirmed digest again under the existing write lock.

## Exercise

The HTTP tests exercise the real local repository. Missing permissions,
malformed paths, stale content, malformed JSON and a different document
scope leave files intact. The storage test reopens the Git revision after
removal. Browser tests in Chrome use a controlled project to check the
read-only state, cancellation, confirmation and reload. The underlying
Flow stays in the catalogue. Browser tests cover the user interaction.
Repository tests cover the physical file and Git history.

The contract suite passed 1,237 tests. The schema and contract validators
passed. Five implemented golden paths passed with zero hash mismatches.
The golden runner skips its pre-existing deprecated failure-injection retry
case. That case supplies no evidence for view deletion.

[Concurrent edit risk](../risk-register/flow-view-removal-20261222.md)
describes the conflict response.
