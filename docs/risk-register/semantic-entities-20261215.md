---
id: R-20261215-SEMANTIC-ENTITIES
title: Stale or misattributed semantic entity definitions
status: Mitigating
date: 2026-12-15
owners:
  - API
  - Web
severity: High
probability: Low
---

# Concurrent edits and source changes

An editor could overwrite another revision, replay a save after a lost response
or accept a mapping after a source changed. A name match alone cannot establish
the identity of a source or a business attribute.

## Controls

- Check workspace permissions before reads and writes. Derive ownership and
  revision authors from the authenticated principal. Scope the query cache by
  principal, tenant, project and environment.
- Store immutable successors with unique entity revisions and scoped intent
  IDs. Reject a replay if the author or payload changed.
- Verify source ID, fingerprint and columns on acceptance. Lock the verified
  graph revision for the insert. A missing mapping requires explicit review.
- A declared business key remains a user assertion. It carries no guarantee
  of uniqueness in warehouse data.

The [acceptance evidence](../evidence/ED-20261215-semantic-entities.md)
covers the first manual increment. Monitor conflict responses and retain
accepted revisions during rollback.
