/**
 * @file scripts/planning-db/export-integrity.cjs
 * @ownedConcern Verify the semantic content of the four offline Planning DB projections.
 * @baseline ADR-0061: Git retains derived content while Planning DB owns definitions.
 * @decision Hash the canonical payload independently of YAML wrapping, key order and line endings.
 * @consequence Offline checks detect accidental edits. Only the live comparison establishes currency.
 * @version 1.0.0
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');

const dbGovernanceSurfaceCatalogPath = 'tools/planning-db/state/db-governance-surfaces.json';
const governanceUnitManifestPath = 'docs/planning/status/system-governance-unit-index.units.yaml';
const governanceUnitNavigationPath =
  'docs/planning/status/system-governance-unit-index-20260501.md';
const planStoreNavigationPath =
  'docs/planning/status/system-governance-planstore-file-ownership-20260501.md';
const canonicalArtifactPaths = [
  dbGovernanceSurfaceCatalogPath,
  governanceUnitManifestPath,
  governanceUnitNavigationPath,
  planStoreNavigationPath,
];

function parseContent(name, text) {
  if (name === governanceUnitManifestPath) return yaml.load(text);
  if (name === dbGovernanceSurfaceCatalogPath) return JSON.parse(text);
  return text.replace(/\r\n?/gu, '\n');
}

function normalized(value) {
  return require('@dvt/crypto').jcsCanonicalize(value);
}

function projectionDigest(artifacts) {
  const values = canonicalArtifactPaths.map((name) => [name, artifacts[name]]);
  return require('@dvt/crypto').sha256HexUtf8(normalized(values));
}

function readProjection(root, name) {
  const file = path.join(root, name);
  if (!fs.existsSync(file)) return null;
  return parseContent(name, fs.readFileSync(file, 'utf8'));
}

function readVerifiedManifest(root) {
  const files = Object.fromEntries(
    canonicalArtifactPaths.map((name) => [name, readProjection(root, name)])
  );
  const { projectionSha256, ...manifest } = files[governanceUnitManifestPath] ?? {};
  files[governanceUnitManifestPath] = manifest;
  if (projectionSha256 !== projectionDigest(files)) {
    throw new Error(
      'Planning DB projections are missing or inconsistent. Inspect pnpm planning:db:export:check and regenerate the whole set with pnpm planning:db:export --output-root .'
    );
  }
  return manifest;
}

function byId(manifest) {
  return new Map((manifest.units ?? []).map((unit) => [unit.id, unit]));
}

function changedKeys(before, after) {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return [...keys]
    .filter(
      (key) =>
        !Object.hasOwn(before, key) ||
        !Object.hasOwn(after, key) ||
        normalized(before[key]) !== normalized(after[key])
    )
    .sort();
}

function describeUnitChange(git, id, unit) {
  if (!git.has(id)) return 'DB only: ' + id;
  const keys = changedKeys(git.get(id), unit);
  return keys.length ? id + ' (' + keys.join(', ') + ')' : null;
}

function unitDifferences(previous, current) {
  const git = byId(previous);
  const db = byId(current);
  const definitions = [...db]
    .map(([id, unit]) => describeUnitChange(git, id, unit))
    .filter(Boolean);
  const retired = [...git.keys()].filter((id) => !db.has(id)).map((id) => 'Git only: ' + id);
  return [...definitions, ...retired];
}

function compareProjections(root, expected) {
  const report = { missing: [], changed: [], units: [] };
  for (const name of canonicalArtifactPaths) {
    const actual = readProjection(root, name);
    if (actual === null) {
      report.missing.push(name);
      continue;
    }
    if (normalized(actual) === normalized(expected[name])) continue;
    report.changed.push(name);
    if (name === governanceUnitManifestPath) report.units = unitDifferences(actual, expected[name]);
  }
  return { ...report, ok: !report.missing.length && !report.changed.length };
}

module.exports = {
  canonicalArtifactPaths,
  dbGovernanceSurfaceCatalogPath,
  governanceUnitManifestPath,
  governanceUnitNavigationPath,
  planStoreNavigationPath,
  projectionDigest,
  compareProjections,
  readVerifiedManifest,
  parseContent,
};
