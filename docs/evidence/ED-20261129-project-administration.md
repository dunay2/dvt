---
title: Scoped project administration and repository binding
status: draft
date: 2026-11-29
owners:
  - API
  - Web
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/workspace/ProjectWorkspace.v1.ts
  - packages/@dvt/contracts/src/contracts/workspace/ProjectGitHubBinding.v1.ts
  - apps/api/src/application/services/updateProjectDescriptionUseCase.ts
  - apps/api/src/application/services/ProjectGitHubConfiguration.ts
  - apps/web/src/app/views/projects/ProjectManagementDetail.tsx
evidence:
  tests:
    - pnpm --filter @dvt/contracts exec vitest run test/project-workspace-contract.test.ts
    - pnpm --filter dvt-api exec vitest run test/entrypoints/http/projectDescriptionRoute.test.ts test/entrypoints/http/projectGitHubRoutes.test.ts
    - pnpm --filter @dvt/web exec vitest run src/app/views/projects
    - pnpm --filter @dvt/web test:e2e:native --browser chrome --spec cypress/e2e/shell/project-onboarding.cy.ts
    - pnpm verify:prepush
---

# Scoped project administration and repository binding

The protected Projects screen preserves catalog selection in browser history.
Each file read or edit uses the selected active environment. Description and
GitHub repository binding instead use the project identity, including tenant,
and require an explicit project grant for writes.

Optional metadata is negotiated on the project catalog. Clients requesting the
original catalog continue to receive the original strict response shape.
Existing project rows start with an empty description and an initial revision.
A concurrent edit is reported to its author with their draft still available.

The GitHub App reads installations allowed by the operator for that tenant and
verifies the repository and branch before recording their identity. The scoped
file history remains independently available. PostgreSQL tests exercise revision
conflicts and the browser tests exercise tenant selection, permissions, navigation
and form state.

[Implementation and exact execution results](https://github.com/dunay2/dvt/issues/4020).
