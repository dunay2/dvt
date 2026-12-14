#!/usr/bin/env node
/**
 * Owned concern: validate governance unit hierarchy and exact file ownership.
 *
 * Validate the system governance unit manifest.
 */

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');

const {
  repoRoot,
  unitManifestPath: defaultManifestPath,
} = require('./governance-generated-paths.cjs');
const { readVerifiedManifest } = require('./planning-db/export-integrity.cjs');

const allowedLevels = new Set([
  'system',
  'domain',
  'workspace',
  'module',
  'component',
  'source',
  'symbol',
]);
const allowedStatuses = new Set([
  'canonical',
  'review',
  'drift',
  'legacy',
  'coverage-required',
  'superseded',
]);
const allowedOwnerLevels = new Set(['component', 'source']);
const parentLevelByLevel = new Map([
  ['domain', new Set(['system'])],
  ['workspace', new Set(['system', 'domain'])],
  ['module', new Set(['domain', 'workspace'])],
  ['component', new Set(['system', 'domain', 'workspace', 'module', 'component'])],
  ['source', new Set(['component'])],
  ['symbol', new Set(['source'])],
]);

const canonicalComponentSemanticFields = [
  'ownedConcern',
  'publicApi',
  'invariants',
  'transitions',
  'consumers',
];

function toPosix(filePath) {
  return filePath.replace(/\\/g, '/');
}

function getTrackedFiles() {
  const output = execFileSync('git', ['ls-files'], {
    cwd: repoRoot,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map(toPosix)
    .sort();
}

function readManifest(manifestPath = defaultManifestPath) {
  if (path.resolve(manifestPath) === defaultManifestPath) return readVerifiedManifest(repoRoot);
  const raw = fs.readFileSync(manifestPath, 'utf8');
  return yaml.load(raw);
}

function escapeRegexCharacter(character) {
  return /[|\\{}()[\]^$+?.]/.test(character) ? `\\${character}` : character;
}

function globToRegExp(pattern) {
  const normalizedPattern = toPosix(pattern);
  let source = '^';

  for (let index = 0; index < normalizedPattern.length; index += 1) {
    const current = normalizedPattern[index];
    const next = normalizedPattern[index + 1];

    if (current === '*' && next === '*') {
      source += '.*';
      index += 1;
      continue;
    }

    if (current === '*') {
      source += '[^/]*';
      continue;
    }

    if (current === '?') {
      source += '[^/]';
      continue;
    }

    source += escapeRegexCharacter(current);
  }

  source += '$';
  return new RegExp(source);
}

function unitPath(unit, byId) {
  const chain = new Set();
  for (let current = unit; current; current = byId.get(current.parent)) {
    if (chain.has(current.id))
      throw new Error(`CURRENT-COMPONENT-AUTHORITY: Cyclic parent chain for ${unit.id}.`);
    chain.add(current.id);
    if (current.parent && !byId.has(current.parent)) {
      throw new Error(
        `CURRENT-COMPONENT-AUTHORITY: Missing parent ${current.parent} for ${current.id}.`
      );
    }
  }
  return [...chain].reverse();
}

function ownershipRule(unit, byId) {
  const includes = unit.owns.map(globToRegExp);
  const excludes = (unit.excludes ?? []).map(globToRegExp);
  return {
    unit,
    ancestors: new Set(unitPath(unit, byId).slice(0, -1)),
    matches: (file) =>
      includes.some((re) => re.test(file)) && !excludes.some((re) => re.test(file)),
  };
}

function buildOwnerCandidateMatcher(units) {
  const byId = new Map(units.map((unit) => [unit.id, unit]));
  const rules = units
    .filter((unit) => unit.status !== 'superseded' && unit.owns?.length)
    .map((unit) => ownershipRule(unit, byId));

  return (filePath) => {
    const file = toPosix(filePath);
    const matches = rules.filter((rule) => rule.matches(file));
    return matches
      .filter(
        (candidate) =>
          !matches.some((other) => other !== candidate && other.ancestors.has(candidate.unit.id))
      )
      .map((rule) => rule.unit);
  };
}

function ownershipConflict(filePath, matches) {
  return `Tracked file ${filePath} has multiple owning governance units: ${matches.map((unit) => unit.id).join(', ')}.`;
}

// Index writers require an unambiguous owner. Diagnostic reads retain every candidate.
function buildOwnerMatcher(units) {
  const match = buildOwnerCandidateMatcher(units);
  return (filePath) => {
    const candidates = match(filePath);
    if (candidates.length > 1) throw new Error(ownershipConflict(filePath, candidates));
    return candidates;
  };
}

function findOwnerMatches(filePath, units) {
  return buildOwnerCandidateMatcher(units)(filePath);
}

function isStringList(patterns) {
  return (
    patterns === undefined ||
    (Array.isArray(patterns) &&
      patterns.every((pattern) => typeof pattern === 'string' && pattern.trim()))
  );
}

function validatePatterns(unit, errors) {
  for (const field of ['owns', 'excludes']) {
    if (!isStringList(unit[field])) {
      errors.push(`Unit ${unit.id} ${field} must be an array of nonempty patterns.`);
    }
  }
}

function validateOwnerLevel(unit, errors) {
  if (!unit.owns?.length) {
    if (unit.excludes?.length)
      errors.push(`Unit ${unit.id} excludes files but has no owns patterns.`);
    return;
  }
  if (!allowedOwnerLevels.has(unit.level)) {
    errors.push(
      `Unit ${unit.id} owns files but has level ${unit.level}; ownership belongs to component or source units.`
    );
  }
}

function validateCanonicalFields(unit, errors) {
  if (unit.level !== 'component' || unit.status !== 'canonical') return;
  for (const field of canonicalComponentSemanticFields) {
    const value = unit[field];
    const missing = Array.isArray(value) ? value.length === 0 : !value?.trim?.();
    if (missing) errors.push(`Unit ${unit.id} is canonical but missing ${field}.`);
  }
}

function validateUnitShape(unit, unitById, errors) {
  if (!allowedLevels.has(unit.level)) {
    errors.push(`Unit ${unit.id} has invalid level ${unit.level || '<missing>'}.`);
  }
  if (!allowedStatuses.has(unit.status)) {
    errors.push(`Unit ${unit.id} has invalid status ${unit.status || '<missing>'}.`);
  }
  validatePatterns(unit, errors);
  validateOwnerLevel(unit, errors);
  validateCanonicalFields(unit, errors);
  validateParent(unit, unitById, errors);
}

function validateParent(unit, unitById, errors) {
  if (unit.level === 'system') {
    if (unit.parent) errors.push(`System unit ${unit.id} must not have a parent.`);
    return;
  }
  if (!unit.parent) {
    errors.push(`Unit ${unit.id} must declare a parent.`);
    return;
  }
  const parent = unitById.get(unit.parent);
  if (!parent) {
    errors.push(`Unit ${unit.id} references missing parent ${unit.parent}.`);
    return;
  }
  const levels = parentLevelByLevel.get(unit.level);
  if (levels && !levels.has(parent.level)) {
    errors.push(
      unit.level === 'source'
        ? `source unit ${unit.id} must have a component parent.`
        : `${unit.level} unit ${unit.id} must have one of ${[...levels].join(', ')} as parent; found ${parent.level} parent ${parent.id}.`
    );
  }
}

function validateHierarchy(units, byId, errors) {
  const initial = errors.length;
  for (const unit of units) {
    try {
      unitPath(unit, byId);
    } catch (error) {
      errors.push(error.message);
    }
  }
  return errors.length === initial;
}

function validateFileOwnership(units, trackedFiles, errors) {
  const ownerMatcher = buildOwnerCandidateMatcher(units);

  for (const filePath of trackedFiles) {
    const matches = ownerMatcher(filePath);
    if (matches.length === 0) {
      errors.push(`Tracked file ${filePath} has no owning governance unit.`);
      continue;
    }

    if (matches.length > 1) errors.push(ownershipConflict(filePath, matches));
  }
}

function indexUnits(units, errors) {
  const unitById = new Map();
  for (const unit of units) {
    if (!unit?.id) {
      errors.push('Manifest contains a unit without id.');
      continue;
    }
    if (unitById.has(unit.id)) errors.push(`Duplicate unit id ${unit.id}.`);
    unitById.set(unit.id, unit);
  }
  return unitById;
}

function validateRoot(rootUnit, unitById, errors) {
  if (!rootUnit) errors.push('Manifest must declare rootUnit.');
  else if (!unitById.has(rootUnit))
    errors.push(`Manifest rootUnit ${rootUnit} is not present in units.`);
  else if (unitById.get(rootUnit).level !== 'system')
    errors.push('Manifest rootUnit must be the system unit.');
  const roots = [...unitById.values()].filter((unit) => unit.level === 'system');
  if (roots.length !== 1) errors.push('Manifest must contain exactly one system unit.');
}

function hasOwnerPatterns(unit) {
  return isStringList(unit.owns) && isStringList(unit.excludes);
}

function validateManifest(manifest, trackedFiles = getTrackedFiles()) {
  if (!manifest || typeof manifest !== 'object')
    return { errors: ['Manifest must be a YAML object.'] };
  if (!Array.isArray(manifest.units) || !manifest.units.length)
    return { errors: ['Manifest must contain at least one unit.'] };
  const errors = [];
  const unitById = indexUnits(manifest.units, errors);
  validateRoot(manifest.rootUnit, unitById, errors);
  const units = [...unitById.values()];
  for (const unit of units) validateUnitShape(unit, unitById, errors);
  const wellFormed = units.every(hasOwnerPatterns);
  if (wellFormed && validateHierarchy(units, unitById, errors))
    validateFileOwnership(units, trackedFiles, errors);
  return { errors };
}

function main() {
  const manifestPath = process.argv[2]
    ? path.resolve(repoRoot, process.argv[2])
    : defaultManifestPath;
  const manifest = readManifest(manifestPath);
  const result = validateManifest(manifest);

  if (result.errors.length > 0) {
    console.error('[docs:governance:unit-coverage] FAILED');
    for (const error of result.errors) {
      console.error(`- ${error}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log('[docs:governance:unit-coverage] OK');
}

if (require.main === module) {
  main();
}

module.exports = {
  buildOwnerMatcher,
  buildOwnerCandidateMatcher,
  isStringList,
  unitPath,
  findOwnerMatches,
  globToRegExp,
  readManifest,
  validateManifest,
};
