---
title: Save and review a complete project Flow
status: draft
date: 2026-12-22
owners:
  - API
  - Web
  - '@dvt/contracts'
arc_level: ARC-2
breaking: true
code_refs:
  - packages/@dvt/contracts/src/contracts/canvas/FlowDocument.v1.ts
  - packages/@dvt/contracts/src/contracts/canvas/FlowLayout.v1.ts
  - packages/@dvt/contracts/src/contracts/planner/WorkspaceGraphAuthoringDraft.v1.ts
  - packages/@dvt/contracts/test/canvas/FlowDocument.v1.test.ts
  - apps/api/src/infrastructure/workspaceFiles/NativeFlowGit.ts
  - apps/api/src/infrastructure/workspaceFiles/nativeGitTree.ts
  - apps/api/test/infrastructure/workspaceFiles/LocalWorkspaceFileHistoryRepository.test.ts
  - apps/api/src/entrypoints/http/workspaceFilesRequestScope.ts
  - apps/web/src/app/views/canvas/canvasProjectDraftWrite.ts
  - apps/web/src/app/views/canvas/flowVersions/flowRevision.ts
  - apps/web/src/app/views/canvas/flowVersions/FlowRevisionPreview.tsx
  - apps/web/src/app/views/canvas/flowVersions/useFlowReview.ts
  - apps/web/src/app/views/canvas/flowVersions/FlowVersionDialog.test.tsx
  - apps/web/cypress/support/projectFlowVersion.ts
evidence:
  tests:
    - pnpm --filter @dvt/contracts build
    - pnpm --filter @dvt/contracts typecheck
    - pnpm --filter @dvt/contracts test --maxWorkers=3
    - pnpm --filter @dvt/contracts schema:verify
    - pnpm validate:contracts
    - pnpm golden:validate
    - node scripts/compare-hashes.cjs
    - pnpm --dir apps/api test:unit LocalWorkspaceFileHistoryRepository.test.ts workspaceFileHistoryRoutes.test.ts workspaceFilesRoutes.test.ts workspaceGraphDraftRoutes.test.ts LocalWorkspaceFileRepository.test.ts test/app.test.ts --maxWorkers=2
    - pnpm --dir apps/api test:unit LocalWorkspaceFileHistoryRepository.test.ts
    - pnpm --dir apps/api typecheck
    - pnpm --dir apps/api lint
    - pnpm --dir apps/web test:unit:run flowRevision.test.ts canvasFlowRevisionCommand.test.ts canvasProjectCanvasLifecycle.test.ts canvasProjectFlowRemoval canvasDraftAuthoring canvasShellPropsBuilder canvasProjectRemoval modelVersion canvasProjectSnapshot workspaceFiles.api workspacePortsApi --maxWorkers=3
    - pnpm --dir apps/web test:presentation:run FlowVersionDialog.test.tsx ModelVersions.test.tsx CanvasExplorer.test.tsx ProjectFlowRemoval.test.tsx CanvasShell.graphSurface.test.tsx CanvasShell.contextualDialogs.test.tsx CanvasViewport.test.tsx CanvasWorkspaceModelTabs.test.tsx --maxWorkers=2
    - pnpm --dir apps/web test:architecture:run useCanvasDraftLifecycle canvasDraft canvasShell queryKeyPolicy canvasExplorer CanvasViewport CanvasController CanvasAuthoring workspacePorts --maxWorkers=2
    - pnpm --dir apps/web exec vitest run --config vitest.workspace-services.config.ts
    - pnpm --dir apps/web typecheck
    - pnpm --dir apps/web lint
    - pnpm --dir apps/web test:e2e:native --spec cypress/e2e/canvas/canvas-model-session.cy.ts
---

# Save and review a complete project Flow

## Decision and ownership

[Issue 4507](https://github.com/dunay2/dvt/issues/4507#issuecomment-7951479615) replaces the two explorer lists
with one row for each Flow. The
[Canvas command catalogue](../architecture/components/web/graph/canvas-workbench-command-query-catalog.md)
owns selection and project saves. The
[workspace files component](../architecture/components/web/code-workbench-workspace-files-component.md)
owns Git history and commits. The editor uses the same guarded project write
for selection, removal, saving and confirmation of a revision. The layout
is data on the Flow document. Its visual options have no execution authority.

## Acceptance

1. Save a Flow with a distinctive name, card placement and camera. Choose a
   commit message. Inspect the Git object for that Flow and the confirmed
   project revision. Rename the Flow and check the same history.
2. Open a revision. Inspect the graph and its connection list. Discard it,
   then verify the project and branch are unchanged. Reopen, confirm and
   reload. Check the positions, zoom, source and model, and the absence of a
   run request.
3. Exercise a stale revision, a foreign workspace, an invalid edge, a missing
   permission, a pending local edit and a producer used in another Flow.
   Confirm that the write is rejected. Simulate an interrupted Git commit
   after the project save. Retry Git using the confirmed revision only.

The repository tests run real Git in temporary directories. The browser
suite uses a controlled workspace API. Those two checks prove different
parts of the journey. The golden comparison preserves the existing skip
for the unimplemented retry fixture.

## Rollout

Deploy the contract, API and web application together. The project Git
envelope is version 2. A scoped single-Flow object carries its complete
workspace in version 1. The old layout collection and its dedicated HTTP
delete action are retired. There is no migration or physical cleanup of
user files or previous Git objects. An old presentation file cannot stand
in for a graph. The existing model envelope remains version 1.

See the [concurrent replacement risk](../risk-register/native-flow-versions-20261222.md).
