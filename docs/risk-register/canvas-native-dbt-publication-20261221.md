---
id: R-20261221-CANVAS-NATIVE-DBT-PUBLICATION
title: Native model publication can overwrite edits or bind the wrong dbt source
status: Mitigating
date: 2026-12-21
owners:
  - API
  - Web
severity: High
probability: Low
---

# Protect the reviewed model and its files

A new draft or a manual change to the imported YAML can make a previously
reviewed SQL projection obsolete. Two dbt resources with the same model
name can also conflict even when their paths differ.

Require graph and file permissions in one environment. Check the graph
owner under the project lock. Resolve the saved native projection, verify
its identity and match each imported alias against its physical source.
Only the server may generate the native model path and dbt expressions.
Compare the existing SQL owner, marker and schema digest, protect the
configuration and require a matching source file read set and model
inventory in the same workspace batch.

On divergence, leave the original files available for review. Regenerate
the SQL after refreshing the draft, resolve any conflicting names or edits,
and explicitly publish again. Rolling back the feature leaves the dbt
files in the project for normal file and Git recovery. The graph remains
a Substrait document. See the [acceptance evidence](../evidence/ED-20261221-canvas-native-dbt-publication.md).
