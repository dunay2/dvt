---
id: R-20261214-RAVEN-ETL-QA
title: Canvas refresh and verified publication compatibility
status: Mitigating
date: 2026-12-14
owners:
  - API
  - Web
severity: Medium
probability: Low
---

# Canvas refresh and verified publication compatibility

Deploy readers of the optional target count and the new diagnostic codes before
the corresponding producers. Retain the compatible readers on rollback while
history contains the new values. The previous verified-existing receipt stored
its target count as rows written. Readers normalize that outcome only. Counting
the target does not establish row-level content equality. Historic runs without
artifact references retain their warning.

A new revision can arrive while a different edit is pending. A dirty working
set must retain its revision check. The clean-session refresh must not replace
local changes or authorize a new write. The SQL comparison is scoped to the
principal, project, environment, Canvas and model. Losing this volatile copy
removes the comparison option without changing the saved model.

See [issue 4302](https://github.com/dunay2/dvt/issues/4302) and the
[ETL evidence](../evidence/ED-20261214-raven-etl-qa.md).
