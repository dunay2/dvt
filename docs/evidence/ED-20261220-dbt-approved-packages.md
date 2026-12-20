---
title: Install approved local dbt packages before import
status: draft
date: 2026-12-20
owners:
  - API
  - Web
  - '@dvt/contracts'
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/dbt-project/DbtProjectPackages.v1.ts
  - apps/api/src/application/services/dbt/InstallDbtProjectPackages.ts
  - apps/api/src/application/ports/dbtProjectPackages.ts
  - apps/api/src/application/services/dbt/dbtPackageContents.ts
  - apps/api/src/infrastructure/dbt/dbtPackageDeclarations.ts
  - apps/api/src/infrastructure/dbt/isolatedDbtPackageInstallation.ts
  - apps/api/src/infrastructure/dbt/dbtPackageLock.ts
  - apps/api/src/modules/dbtProjectImport/buildDbtPackageInstaller.ts
  - apps/api/src/entrypoints/http/dbtProjectImportRoutes.ts
  - apps/api/src/entrypoints/http/dbtProjectFileRouteAuthorization.ts
  - apps/web/src/app/components/dbtProjectImport/useDbtProjectImportController.ts
  - apps/web/src/app/components/dbtProjectImport/DbtPackageInstallation.tsx
  - apps/web/cypress/e2e/dbt/dbt-packages-live.cy.ts
evidence:
  tests:
    - pnpm --filter @dvt/contracts build
    - pnpm --filter @dvt/contracts exec vitest run
    - pnpm --filter @dvt/contracts typecheck
    - pnpm --filter @dvt/contracts schema:verify
    - pnpm validate:contracts
    - pnpm golden:validate
    - pnpm --filter dvt-api typecheck
    - pnpm --filter dvt-api test:unit test/application/services/dbt/InstallDbtProjectPackages.test.ts test/infrastructure/dbt/isolatedDbtPackageInstallation.test.ts test/entrypoints/http/dbtProjectImportRoutes.test.ts test/modules/buildDbtProjectImportRuntime.test.ts test/entrypoints/http/dbtProjectGraphRoutes.test.ts test/infrastructure/dbt/dbtProjectSourceSnapshot.test.ts test/entrypoints/http/dbtDependencyEditRoutes.test.ts test/entrypoints/http/dbtSelectedModelAnalysisRoutes.test.ts test/entrypoints/http/dbtYamlDescriptionEditRoutes.test.ts test/entrypoints/http/graphDbtModelCompilationRoutes.test.ts test/entrypoints/http/graphDbtWorkspaceArtifactPublicationRoutes.test.ts test/entrypoints/http/worksheetDbtModelRoutes.test.ts test/infrastructure/dbt/LocalDbtProjectImportInspector.test.ts test/infrastructure/workspaceFiles/LocalWorkspaceFileBatchMutationGateway.test.ts test/plugins/env.test.ts
    - pnpm --filter dvt-api test:unit test/application/services/dbt/InstallDbtProjectPackages.test.ts test/infrastructure/dbt/isolatedDbtPackageInstallation.test.ts
    - pnpm --filter @dvt/web typecheck
    - pnpm --filter @dvt/web test:unit:run src/app/services/dbtProject/dbtProjectImport.api.test.ts src/app/components/dbtProjectImport/dbtProjectImportPresentationModel.test.ts
    - pnpm --filter @dvt/web test:presentation:run src/app/components/dbtProjectImport src/app/services/AppServicesContext.test.tsx
    - null
    - pnpm --filter @dvt/web exec tsc -p tsconfig.eslint.json --noEmit
    - node scripts/run-selected-closure-live-proof.cjs --spec apps/web/cypress/e2e/dbt/dbt-packages-live.cy.ts
---

# Install approved local dbt packages before import

## Decision

[The package installation decision](https://github.com/dunay2/dvt/issues/4313#issuecomment-7889898921)
extends file-authoritative projects under ADR-0060. The explicit
`InstallDbtProjectPackages` command requires scoped file read and write
grants. A project can request a local package. Only an operator may
approve its name, exact version and digest. The installer uses a private
directory with a fixed native dbt invocation. It verifies the resolved
lock and contents before publishing regular files with revision checks
through the existing workspace batch port. The import action and graph
reads retain their existing authority.

## PostgreSQL and browser proof

Run the selected closure proof above with the local dbt runtime and a
disposable PostgreSQL lease. Scope this approval to the proof API process.

```powershell
$env:DVT_DBT_APPROVED_LOCAL_PACKAGES='[{"name":"raven_metrics","version":"1.0.0","sha256":"88ef2ff3ab87f17103effeea788a3218b3893a141a591deb3399fc1b038fb001"}]'
```

Chrome entered the project folder in the import dialog. A substituted
multiplier of 10 failed approval with HTTP 422. Restoring the reviewed
multiplier of 100 allowed native installation. A second request reported
`unchanged` with the same fingerprint as the published lock. Validation,
import and reopening Flow did not request another installation.

The downstream model calls `raven_metrics.cents` in a loop over two
measures and references a staging model reading the orders source.
The preview left the target absent. Both runs completed with two steps.
SQL reads returned the same three ordered rows each time.

| Order | Amount in cents | Fee in cents |
| ----- | --------------- | ------------ |
| 1     | 12550           | 200          |
| 2     | 9800            | 200          |
| 3     | 21275           | 200          |

The isolated receipts were `run_01a29483-42d7-77c5-9e26-1f49b5728187` and
`run_01a29484-9e5b-71ba-be7f-f2606bbee821`. The command also rejects missing
grants, unsupported source types, unapproved content, stale inventories
and lock conflicts. No approval is configured by default. Remote package
registries, transitive downloads and arbitrary dependency commands remain
outside this operation.

## Checks

Contract tests passed (1,161), with 25 schema assertions and the contract
validator. Fifteen API suites passed (150 tests) and the installer and
application suites passed again after separating lock verification (50).
The web adapter and presentation checks passed (13 and 12 tests). The
golden validator passed five active cases. Its legacy retry case remains
excluded under [#10](https://github.com/dunay2/dvt/issues/10).
