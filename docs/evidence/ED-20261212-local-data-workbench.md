---
title: Docker LOCAL data workbench and exact generation preview
status: draft
date: 2026-12-12
owners:
  - API and Web / Local Data
arc_level: ARC-2
breaking: false
code_refs:
  - apps/api/src/entrypoints/http/localDataRoutes.ts
  - apps/api/src/infrastructure/duckdb/duckDbGenerationPage.ts
  - apps/web/src/app/views/localData/LocalDataView.tsx
  - packages/@dvt/contracts/src/contracts/local-data/LocalDataWorkbench.v1.ts
evidence:
  tests:
    - apps/api/test/integration/postgresLocalDataAcquisition.proof.ts
    - apps/api/test/infrastructure/DuckDbGenerationStore.test.ts
    - pnpm verify:prepush
---

# Docker LOCAL data workbench and exact generation preview

The [implementation plan](https://github.com/dunay2/dvt/issues/3515#issuecomment-7642605407)
and [LOCAL data contract](../contracts/data-access-modes.md#source-local-generation-reads)
govern the public adapters. Planning DB design `GH-3515-LOCAL-DATA-WORKBENCH`
ties the UI to the existing capture and preview owners. The Docker boot
design `GH-3395-LOCAL-API-DOCKER` keeps the current runtime composition and
the private-creation preload.

The first native RED check ran the exact-generation pagination test on the
baseline and failed because the reader was absent. The native GREEN run on
Linux passed 37 tests covering transactional storage, authorization metadata
and composition. This includes reading a pinned generation after a refresh
changes its head, empty results and rejection above the page size limit.

The public HTTP proof uses real PostgreSQL and DuckDB with a non-superuser,
non-RLS-bypass source role. Its authorization audit and grant repository are
explicit fixtures. It covers the command, metadata and page adapters and
counts provider cursor pulls before and after the LOCAL preview. The
[persistence risk record](../risk-register/local-generation-persistence-20261017.md)
documents the pilot limits and pending retention work.

The Docker integration suite passed 31 cases. The new HTTP case captured 55
rows, returned the last five in the selected version, exposed `no-store`,
rechecked scope after revocation and observed zero additional source pulls
during paging and catalogue access. The initial full run found a test factory
that retained a reference to a closed store after reopening DuckDB. Rebinding
the fixture to the reopened runtime preserved the underlying assertions.

The isolated browser proof used the built Linux API, a private named volume,
real PostgreSQL and a local OIDC issuer. The Spanish workbench captured the
first 100 rows, displayed page 2 with exact bigint `9007199254741044` and
`NULL`, refreshed the sample explicitly and captured all 120 source rows.
The browser network recorded one capture request and two exact-generation
reads for the first two pages. This tests the admitted capture profile and
source preview. Canvas transformation coverage remains in #3395.

After restarting the Linux API and reconnecting the same volumes, the panel
listed both saved datasets. Reopening the complete 120-row capture returned its
first page without a new capture request. The browser reported zero errors and
zero warnings on that run. The sidebar uses the unmodified official dark-mode
mark from the [DuckDB design manual](https://duckdb.org/design/manual/).
