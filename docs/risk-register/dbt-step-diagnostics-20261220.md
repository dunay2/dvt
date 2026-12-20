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

## Response

Suspend publishing through the affected worker deployment, keep compatible
readers and retain canonical events. Restrict compromised storage and
review affected identities before restoring access. Reproduce the
[scoped reload and refusal cases](../evidence/ED-20261220-dbt-step-diagnostics.md)
before re-enabling capture.
