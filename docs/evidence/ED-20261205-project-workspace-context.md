---
title: Explicit project workspace selection and environment creation
status: draft
date: 2026-12-05
owners:
  - API
  - Web
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/workspace/ProjectWorkspace.v1.ts
  - apps/api/src/application/services/createProjectEnvironmentUseCase.ts
  - apps/api/src/infrastructure/auth/projectEnvironmentRecord.ts
  - apps/web/src/app/components/shell/ShellWorkspaceScopeSelector.tsx
  - apps/web/src/app/views/projects/ProjectEnvironmentCreation.tsx
evidence:
  tests:
    - pnpm --filter @dvt/contracts exec vitest run test/project-workspace-contract.test.ts
    - pnpm --filter dvt-api test:unit projectEnvironmentRoute projectOnboardingRoutes projectDescriptionRoute
    - pnpm --filter dvt-api test:unit embeddedProjectOnboardingRepository
    - pnpm --filter @dvt/web test:presentation:run TopAppBar.test.tsx ShellWorkspaceScopeSelector.test.tsx ProjectCreationDialog.test.tsx
    - node scripts/run-selected-closure-live-proof.cjs --spec apps/web/cypress/e2e/shell/active-project-creation-live.cy.ts
    - pnpm verify:prepush
---

# Explicit project workspace selection and environment creation

The project catalog preserves the inspected project independently from the active
workspace. The header opens only destinations admitted by the workspace context.
The profile action identifies its project and environment before activation.

Existing callers of project creation retain `dev` as the initial environment.
PostgreSQL persists project environments with a foreign key to project identity
and backfills existing memberships. Environment registration and its initial
grant commit together after authorization is checked under lock. Replaying a
registered environment for the same principal returns its existing receipt.

The tests cover explicit scope confirmation, invalid routes, revoked grants,
concurrent retries, and reloading a workspace on its newly created environment.
The issue records the exact verification results. [Issue #4068](https://github.com/dunay2/dvt/issues/4068).
