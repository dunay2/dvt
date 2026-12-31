---
id: R-20261222-NATIVE-FLOW-VERSIONS
title: Replacing the wrong Flow or losing concurrent edits
status: Mitigating
date: 2026-12-22
owners:
  - Web
  - API
severity: High
probability: Low
---

# Replacing the wrong Flow or losing concurrent edits

A revision can refer to an earlier name, another project, or a graph that
predates a dependent Flow. A current screen can also lag behind the saved
project while a reviewer reads the Git history.

Bind the version to the authorized workspace, document ID and commit.
Open it in a separate read-only graph. Confirm against the project revision
seen on entry. Require a synchronized working set and preserve the current
permissions, environment and sibling graphs. Block the removal of a producer
with remaining consumers. On conflict, refresh and review again.

A project save can succeed before Git becomes unavailable. Report both
outcomes and retry the Git operation against the confirmed revision. If a
newer revision has intervened, reopen the Flow and review it first. To undo
a confirmed change, inspect a previously committed version and confirm it
as the new project state. An uncommitted state has no Git recovery guarantee.

[Acceptance and rollout](../evidence/ED-20261222-native-flow-versions.md)
cover the independent project and Git boundaries.
