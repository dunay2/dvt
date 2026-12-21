---
id: R-20261220-DBT-STEP-DIAGNOSTICS
title: Disclosure or misattribution of native dbt diagnostics
status: Mitigating
date: 2026-12-20
owners:
  - API
  - '@dvt/temporal-dbt-plugin'
severity: High
probability: Low
---

# Native dbt diagnostic exposure

Raw provider messages can contain SQL, credentials, data or local paths.
Linking an observation by step name alone could show a different tenant or
attempt and lead to an incorrect diagnosis.

## Controls

- Retain only validated event codes, categories, times and counters. Bound
  each line at 8 KiB, the collection at 100 events and the uncompressed
  object at 64 KiB. Surface omissions and truncation.
- Issue no arbitrary artifact request from a browser. Resolve one Run event
  after scope authorization. Validate digest, byte length, shape and exact
  plan, Run, step, logical and activity attempt. Keep responses private.
- Keep diagnostic storage optional for step semantics. Historical reads fail
  closed if the object is absent. Never repeat warehouse work to obtain logs.

## Stored test rows

An audit table is mutable and can contain sensitive values. A current row
can misrepresent an earlier failure. Restrict capture to an opted-in
PostgreSQL test, approved fields and types, matching invocation markers and
a bounded read. Numeric identifiers can still be sensitive. Project owners
must select appropriate fields. Retain the private sample under the same
artifact storage policy. Do not copy it to the terminal event or ordinary
diagnostics. Reauthorize data and log access on each explicit read and
reject changed workspace connections. Credential rotation behind a stable
alias remains an operator responsibility.

If a binding is suspect, revoke its data access and suspend capture before
reviewing exposed identifiers. Never regenerate history from a live table.
Repeat the [historical row proof](../evidence/ED-20261220-dbt-failed-test-rows.md)
after remediation.

## Native unit tests

A dependency that identifies the model under test could turn a fixture
assertion into a warehouse write. Keep that edge for lineage only.
Require an explicit unit-test selection, match both the model and YAML
against the compiled revision and validate the native test identity again
on the worker. Return counts without input or expected values. Do not
route fixtures to the data-test sample reader. On a selection mismatch,
stop admitting the affected plan and repeat the [publication check](../evidence/ED-20261220-dbt-unit-tests.md)
before restarting.

## Explicit dbt commands

A selector broader than the compiled file or a stale receipt could
publish another model or incorrectly certify a source. Bind the command,
resource and revision at preview and recheck the selected identities on
Run. Restrict native selectors and reject a generic graph for these
operations. Check the invocation, exact physical relation and bounded
native facts. On divergence suspend new selections, retain the evidence
reader, and run the [native command proof](../evidence/ED-20261220-dbt-native-commands.md)
before reopening admission.

## Approved local package installation

A matching local path in a dbt lock cannot attest to the current macro
bytes. Verify operator approval of the name, version and content, resolve
only validated local declarations in isolation and compare the inventory
again when publishing. Conflicting locks or files require review. Removing
an approval stops subsequent installations. Existing imports retain their
own execution controls. See the [package installation proof](../evidence/ED-20261220-dbt-approved-packages.md).

## Compiled standalone analyses

An empty successful selection can mislead readers, and a delayed response
can expose SQL from a retired scope. Match one literal manifest selector,
the current project and file revision, dependencies and the verified
target. Retire results on authority changes. Native macros still evaluate
with the configured profile. Restrict its privileges and use reviewed
projects. See the [protected analysis read proof](../evidence/ED-20261220-dbt-standalone-analysis.md).

## SQL from a model preview

A stale preview can display SQL for a different file or parameter set.
Match the selected identity, the saved revision, the execution target
and the current file read grants. The preview carries SQL in memory
only. A parameterized step needs a private structured capture to retain
event identifiers. Keep file logging and printing disabled and discard
provider text. See the [protected model preview exercise](../evidence/ED-20261220-dbt-model-preview-sql.md).

## Python dependencies in a PostgreSQL selection

A native parse can accept a Python model on the PostgreSQL profile.
The compiled code could then leak into SQL diagnostics.
Treating parse success as execution readiness would allow a dependent
build to begin materializing data before it fails. Check the original
manifest lineage before compilation and keep independent SQL available.
Suppress Python content in compiled SQL. Reproduce the
[protected admission exercise](../evidence/ED-20261221-dbt-python-postgres-admission.md)
after changes to imports, projections or selection.

## Historical project identity

Using current project files to label an earlier Run can attribute a failure
to the corrected model. Applying the request schema to the retained plan
also loses parameterized selections. Keep the requested and stored
declarations distinct. Reject mixed authoring evidence, foreign ownership
and plan substitution. Expose only the selected binding and the approved
file fingerprint. Repeat the
[bilingual Run exercise](../evidence/ED-20261221-dbt-run-file-revision.md)
after changes to the status reader or its public projection.

## Response

Suspend publishing through the affected worker deployment, keep compatible
readers and retain canonical events. Restrict compromised storage and
review affected identities before restoring access. Reproduce the
[scoped reload and refusal cases](../evidence/ED-20261220-dbt-step-diagnostics.md)
before re-enabling capture.
