/**
 * @file scripts/planning-db/export-projections.cjs
 * @ownedConcern Render the portable manifest, catalog and navigation from one read snapshot.
 * @baseline ADR-0061: component definitions are authored in Planning DB.
 * @decision Project only the public fields of the authority, never the operational history.
 * @consequence Regenerating the same content yields the same semantic digest.
 * @version 1.0.0
 */
'use strict';

const yaml = require('js-yaml');
const { validateManifest } = require('../check-governance-unit-coverage.cjs');
const {
  dbGovernanceSurfaceCatalogPath,
  governanceUnitManifestPath,
  governanceUnitNavigationPath,
  planStoreNavigationPath,
  projectionDigest,
} = require('./export-integrity.cjs');

const listFields = [
  'responsibilities',
  'nonGoals',
  'reasonsToChange',
  'publicApi',
  'owns',
  'excludes',
  'invariants',
  'transitions',
  'consumers',
  'governance',
  'fowlerSignals',
];

function projectLists(definition) {
  const entries = [];
  for (const field of listFields) {
    const value = definition[field] ?? [];
    if (!Array.isArray(value))
      throw new Error('Invalid ' + field + ' for ' + definition.componentId);
    if (value.length || field === 'owns') entries.push([field, value]);
  }
  return Object.fromEntries(entries);
}

function governanceUnitFromDefinition(definition) {
  const unit = {
    id: definition.componentId,
    name: definition.name,
    parent: definition.parentComponentId ?? undefined,
    level: definition.level,
    status: definition.status,
    childrenRequired: definition.childrenRequired,
    ownedConcern: definition.ownedConcern,
    dddOwner: definition.dddOwner,
    cqRails: definition.cqRails,
    ...projectLists(definition),
  };
  return Object.fromEntries(Object.entries(unit).filter(([, value]) => value != null));
}

function manifestFromDefinitions(definitions) {
  const units = definitions.map(governanceUnitFromDefinition);
  const rootUnit = units.find((unit) => unit.level === 'system')?.id;
  const manifest = { version: 1, rootUnit, units };
  const { errors } = validateManifest(manifest, []);
  if (errors.length) throw new Error('Invalid Planning DB hierarchy: ' + errors.join('\n'));
  return manifest;
}

function renderGovernanceUnitNavigation({ rootUnit, units }, lastReviewed) {
  const domains = units.filter((unit) => unit.parent === rootUnit);
  const domainLines = domains.map(
    (definition) => `- \`${definition.id}\` — ${definition.name} (\`${definition.status}\`)`
  );

  return `---
title: System Governance Unit Index
status: Review
owner: Architecture / Docs / Delivery
last_reviewed: ${lastReviewed}
planning_type: status
---

# System Governance Unit Index

> Generated from Planning DB authority. Do not edit this projection by hand.

This page is navigation only. Current architecture ownership, hierarchy, status,
relations and design scope must be consulted in the Planning DB before making an
architecture or design decision.

## Mandatory Queries

\`\`\`bash
pnpm planning:db:query units --parent-unit SYS-DVT --no-refresh
pnpm planning:db:query component-metadata --component <COMPONENT-ID> --no-refresh
pnpm planning:db:query architecture-designs
pnpm planning:db:query architecture-scopes
pnpm planning:db:query filesystem-coverage --no-refresh
\`\`\`

Publish derived human-review projections only when explicitly requested:

\`\`\`bash
pnpm planning:db:export --output-root .
\`\`\`

Ordinary documentation build and serve commands consume the last explicit
publication and do not regenerate it.

## Root Navigation

${domainLines.join('\n')}
`;
}

function renderPlanStoreNavigation({ units }, lastReviewed) {
  const planStoreDefinitions = units.filter((unit) => /^SYS-PLANSTORE(?:-|$)/u.test(unit.id));
  if (planStoreDefinitions.length === 0) {
    throw new Error('Cannot publish PlanStore navigation without SYS-PLANSTORE authority.');
  }
  const componentLines = planStoreDefinitions.map(
    (definition) => `- \`${definition.id}\` — ${definition.name} (\`${definition.status}\`)`
  );

  return `---
title: System Governance Plan-Store Navigation
status: Review
owner: Architecture / Docs / Delivery
last_reviewed: ${lastReviewed}
planning_type: status
---

# System Governance Plan-Store Navigation

> Generated from Planning DB authority. Do not edit this projection by hand.

This page intentionally contains no file inventory or copied totals. Query the
current DB read models and generated Git ownership projection instead.

## Mandatory Queries

\`\`\`bash
pnpm planning:db:query units --component SYS-PLANSTORE --no-refresh
pnpm planning:db:query component-tree --parent-unit SYS-PLANSTORE --no-refresh
pnpm planning:db:query files --domain SYS-PLANSTORE --limit 1000 --no-refresh
pnpm planning:db:query filesystem-coverage --no-refresh
\`\`\`

## Component Navigation

${componentLines.join('\n')}
`;
}

function projectArtifacts({
  governanceComponentEffectiveDefinitions,
  dbGovernanceSurfaces,
  lastReviewed,
}) {
  const manifest = manifestFromDefinitions(governanceComponentEffectiveDefinitions);
  if (!dbGovernanceSurfaces.length)
    throw new Error('Cannot export an empty Planning DB surface catalog.');
  const artifacts = {
    [governanceUnitManifestPath]: manifest,
    [dbGovernanceSurfaceCatalogPath]: { schemaVersion: 1, surfaces: dbGovernanceSurfaces },
    [governanceUnitNavigationPath]: renderGovernanceUnitNavigation(manifest, lastReviewed),
    [planStoreNavigationPath]: renderPlanStoreNavigation(manifest, lastReviewed),
  };
  manifest.projectionSha256 = projectionDigest(artifacts);
  return artifacts;
}

function renderArtifact(name, value) {
  if (name === dbGovernanceSurfaceCatalogPath) return JSON.stringify(value, null, 2) + '\n';
  if (name !== governanceUnitManifestPath) return value;
  const header =
    '---\n# Generated from Planning DB. Do not edit by hand. See pnpm planning:db:export:check.\n';
  return header + yaml.dump(value, { lineWidth: 100, noRefs: true, sortKeys: false });
}

module.exports = { projectArtifacts, renderArtifact };
