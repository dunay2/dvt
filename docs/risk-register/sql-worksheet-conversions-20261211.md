---
id: R-20261211-SQL-WORKSHEET-CONVERSIONS
title: SQL worksheet conversion diagnostics require aligned API and Web
status: Mitigating
date: 2026-12-11
owners:
  - API
  - Web
severity: Medium
probability: Low
---

# SQL worksheet conversion diagnostics rollout

An older reader using the strict failure-code contract may reject the new
conversion failure, including when reading execution history. Deploy the API
and Web from the same revision and keep the current reader wherever the new
records are visible. Previously recorded failure codes stay readable.

PostgreSQL can include the rejected value in an error. Classify `22P02`
using SQLSTATE and persist a controlled message. The UI localizes the stable
code. Native execution and history tests exercise the rejected JOIN.

See the [ARC evidence](../evidence/ED-20261211-worksheet-conversion-diagnostics.md)
and [issue #4200](https://github.com/dunay2/dvt/issues/4200).
