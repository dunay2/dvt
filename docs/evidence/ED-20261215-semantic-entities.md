---
title: Manual semantic entities in Raven
status: draft
date: 2026-12-15
owners:
  - '@dvt/contracts'
  - API
  - Web
arc_level: ARC-2
breaking: false
code_refs:
  - packages/@dvt/contracts/src/contracts/entities/EntityModel.v1.ts
  - apps/api/src/application/services/entityModelService.ts
  - apps/api/src/application/services/entitySources.ts
  - apps/api/src/infrastructure/postgres/PostgresEntityModelStore.ts
  - apps/api/src/entrypoints/http/entityModelRoutes.ts
  - apps/web/src/app/views/entities/EntitiesView.tsx
evidence:
  tests:
    - packages/@dvt/contracts/test/entity-model.contract.test.ts
    - apps/api/test/integration/entityModel.test.ts
    - apps/web/src/app/Root.shellChrome.test.tsx
    - apps/web/src/app/shell/shellNavigationModel.test.ts
    - pnpm verify:prepush
---

# Manual semantic entities in Raven

[The workbench request](https://github.com/dunay2/dvt/issues/3365#issuecomment-7719102316)
uses [the proposed authority](https://github.com/dunay2/dvt/issues/3360#issuecomment-7566337841)
and the [command and query rules](../architecture/command-query-rail-governance.md).
The first increment implements one explicit key per definition and an optional
one-to-one mapping from its attributes to a subset of a saved source's columns.

## Command and query boundary

```text
Factory → /entities → EntityModelPort → authenticated workspace scope
  GET /workspace/entities → GetEntityModel → current definitions + eligible saved sources
  POST /workspace/entities → AcceptEntityIdentity → immutable revision or refusal
```

The Semantic Entity Modeling context owns both operations. The existing
workspace read and write decisions apply to the authenticated tenant, project
and environment. The query requires read permission. It reads the latest
revision of each entity and uses GetWorkspaceGraphDraft to resolve source
definitions. It exposes column names and a fingerprint of the reference and
schema. A missing connection or ambiguous source cannot supply a new binding.

Acceptance requires both permissions. The server validates the complete
definition, key membership, mapping and the revision of the graph used to
verify a binding. The product PostgreSQL store inserts a unique successor
for the expected revision. The creating principal owns the definition.
Every revision records the authenticated author. The same scoped intent,
author and payload return the original receipt. Stale edits and conflicting
replays leave accepted data unchanged. The editor keeps the draft on rejection.

## Verification and rollout

The browser exercise used an explicit manual definition and a saved
18-column source. The composite order and line key survived SQL navigation,
rename and reload. The integration suite uses a disposable PostgreSQL schema
to race two editors and verify access, scope and replay boundaries.

Deploy the additive product table and API before the web version. A rollback
can revert the UI and API while retaining the revision table. Canvas stores no
entity definitions. This increment does not infer uniqueness, run a data scan
or implement the relationship graph in [#3383](https://github.com/dunay2/dvt/issues/3383).

See [the risk entry](../risk-register/semantic-entities-20261215.md).
