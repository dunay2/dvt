---
id: R-20261116-READABLE-MODEL-SQL
title: SQL presentation must use complete authorized native evidence
status: Mitigating
date: 2026-11-16
owners:
  - API
  - Web
  - Adapters
severity: High
probability: Low
---

# Readable SQL inspection

For [#3786](https://github.com/dunay2/dvt/issues/3786), incomplete names, guessed
scalar meaning or hidden view behavior could turn an unsafe candidate into
apparently readable SQL. A stale UI result could also claim a different relation
or current permission. These are controlled design risks, not accepted debt.

Controls:

- Reuse the existing protected SQL query and whole-candidate simplifier. Preserve
  original bytes and canonical provenance; never change execution or publication.
- Check the existing metadata permission and exact scoped connection before
  credential access. Reject browser-provided SQL, columns and resolution facts.
- Observe complete names and a validated scalar subset in a bounded read-only
  native snapshot. Reject unsupported actual references before pruning; an
  unrelated field cannot remove known names from ambiguity checks.
- Certify native comparison, conversion and primitive I/O meaning on the original
  effective path. A provider-name flag or successful EXPLAIN alone is insufficient.
- Require exact database qualification and an acyclic catalog closure. Reject
  unknown dependencies, security options, RLS, FDW and uncertified inheritance.
  Never inline a view. Require complete definition admission for native plans.
- A [display-only projection](https://github.com/dunay2/dvt/issues/4510#issuecomment-7961781179)
  could be mistaken for a validated query. Limit it to direct columns of one
  physical view and bijective alias layers. Bind all references before fusion.
  Preserve only the admitted final materializer casts on direct columns.
  Reject filters, other expressions and external producers. Keep its explicit status
  out of preflight, paired plan identity and experiments. Verify zero planner
  calls, original bytes and native multiset, field and type equivalence.
- Preflight original SQL only after complete admission. Bounds and unsupported
  shapes return a typed retained result; no partial rewrite is published.
- Verify target, digest, relation and requested response mode in the Web adapter.
  Invalidate pending results on binding, graph, relation or visibility changes.
  Local variant selection performs no query or mutation.
- Preserve the native differential matrix and prove the actual composed consumer.
  Isolate negative-test DDL and dispose every proof database. Browser evidence
  must cover explicit generation and local original/derived selection.
- Preserve the actual native-keyboard consumer closure and its unique runtime
  ownership. Retain complete controlled and available baselines for helper
  changes, and all runtimes for support-registry changes. Do not reclassify a
  consumer or narrow execution to avoid its provider obligation.

The native snapshot is inspection evidence at request time. It does not promise
future warehouse DDL stability, authorization subscription or faster physical
execution. Deploy the additive API and its readable consumer together; an old
server rejects the explicit new option rather than inventing a fallback.

See the [ARC evidence](../evidence/ED-20261116-readable-model-sql.md) and governing
issue/PR for exact candidate validation and integration evidence.

## PostgreSQL plan comparison (#3116)

A comparison could associate two different model revisions, surface provider
literals or imply that a lower estimate proves a faster run. A final cast lost
during simplification could also change the published column type.

- Accept the comparison mode on the protected SQL projection query only.
  Recheck scope, connection, credential binding and database. Admit both SELECTs
  before planning in one timed, read-only transaction. Always roll back.
- Keep supported materializer casts in the outer target list. Require native
  scalar evidence and retain the whole candidate for unsupported shapes.
- Validate both SQL digests and the current model binding. Invalidate outdated
  requests. Bound the operator list and return only allowlisted estimates,
  fingerprints and context. If either plan fails, show unavailability.
- Label costs as estimates. Preserve the authoritative SQL and keep comparisons
  on demand. A rollback to the previous client stops comparison requests and
  requires no data migration.

See [comparison evidence](../evidence/ED-20261220-postgres-plan-comparison.md).

## Historical observations for a changed target

A stored estimate might outlive the permission or binding that admitted it.
Recover receipts only after current graph, producer and metadata authorization.
Bind the exact SQL, revision, scope, connection and private credential reference
through a digest. Validate the stored content hash before rendering. Exclude
provider expressions, rows and SQL text. Use a unique scoped request key so a
lost response cannot produce duplicate history. Reject a key used for a
different target. Display the observation time and allow explicit refresh.

The history query reads at most 20 observations for the active binding.
Failure to read the application table must surface as unavailable. Automatic
recording is allowed only after an explicit inspection with empty history.
Rollback retains this additive table for future recovery.

See [recovery evidence](../evidence/ED-20261220-postgres-plan-history.md).

## Bounded measurements, artifact integrity and statistical scope

An instrumented Preview can consume more database resources than its row
limit suggests. Require explicit measurement and current graph, metadata
and SQL authorization. Admit only simple physical two-input equality JOINs
with a direct composable projection. Use the same read-only snapshot for full
equivalence and both variants, with a 3 s statement timeout and a 30 s
measurement budget. Stop on mismatch or failure.

Store hashes and typed summaries in application storage. Keep statements
and semantic documents behind verified scoped artifact reads. A unique
reservation and a protected journal preserve each measured attempt and
prevent replay after response loss. A storage outage can leave a partial
receipt. Avoid automatic restart, which would measure a different snapshot.

Retain paired measurements and use empirical ranges only within supported
volumes. A small or absent difference in a bounded preview cannot justify
changing the production model. Observations from another context, engine
configuration or limit must stay out of the comparison.

See [measured Preview evidence](../evidence/ED-20261220-postgres-preview-experiment.md).
