#!/usr/bin/env node
/**
 * Owned concern: validate feature mechanization manifests and real implementation diffs.
 * Why: reject malformed authority before acquiring complete source evidence.
 * Corner: valid authority retains every current binding and implementation policy.
 */

const fs = require('node:fs');
const { readSourceCodeFacts } = require('./lib/source-code-facts.cjs');
const path = require('node:path');
const { FeatureMechanizationGitDiffReader } = require('./lib/feature-mechanization-git-diff.cjs');
const {
  FeatureMechanizationSurfaceMatcher,
} = require('./lib/feature-mechanization-surface-matcher.cjs');
const { sha256HexUtf8 } = require('@dvt/crypto');
const {
  extractFeatureMechanizationManifests,
} = require('./lib/feature-mechanization-manifest.cjs');
const {
  readFeatureMechanizationManifestRowsFromDb,
  assertFeatureMechanizationAuthorityFresh,
  withPlanningDbClient,
} = require('./lib/feature-mechanization-db-reader.cjs');
const {
  createCurrentComponentFilesReadModelComponent,
} = require('./planning-db/queries/current-component-files-query.cjs');
const {
  prepareReleaseStage,
  readReleaseStage,
  selectStageResponsibilities,
} = require('./lib/feature-mechanization-release-stage.cjs');

const repoRoot = path.resolve(__dirname, '..');
const defaultScanRoot = path.join(repoRoot, 'docs', 'planning', 'proposals', 'mandatory');
const allowedMechanizationStatuses = new Set(['closed', 'implemented', 'declared']);
const allowedRailTypes = new Set(['command', 'query']);

function toPosix(filePath) {
  return filePath.replace(/\\/g, '/');
}

class FeatureImplementationGuard {
  constructor(manifestEntries, options = {}) {
    this.manifestEntries = manifestEntries.filter(
      (entry) =>
        entry?.manifest &&
        typeof entry.manifest === 'object' &&
        entry.manifest.mechanizationStatus !== 'declared'
    );
    this.changedFiles = Array.from(new Set((options.changedFiles || []).map(toPosix))).sort();
    this.deletedFiles = new Set((options.deletedFiles || []).map(toPosix));
    this.currentFiles = Array.from(new Set((options.currentFiles || []).map(toPosix))).sort();
    this.addedLinesByPath = this.normalizePathMap(options.addedLinesByPath || {});
    this.fileContentsByPath = this.normalizePathMap(options.fileContentsByPath || {});
    this.retirementOwnerManifestEntries = null;
  }

  validate() {
    const errors = [];
    this.surfaceMatcher = new FeatureMechanizationSurfaceMatcher(this.manifestEntries);
    this.retirementOwnerManifestEntries = null;

    this.validateAllowedImplementationSurfaces(errors);
    this.validateForbiddenImplementationSurfaces(errors);
    this.validateDeclaredSymbols(errors);
    this.validateCypressDraftBoundary(errors);

    return { errors };
  }

  normalizePathMap(pathMap) {
    const normalized = new Map();
    for (const [filePath, value] of Object.entries(pathMap)) {
      normalized.set(toPosix(filePath), value);
    }
    return normalized;
  }

  validateAllowedImplementationSurfaces(errors) {
    const allowedPatterns = this.surfaceMatcher.collectSurfacePatterns(
      'allowedImplementationSurfaces'
    );

    for (const filePath of this.changedFiles) {
      if (this.isPermittedRetirement(filePath)) {
        continue;
      }

      if (
        allowedPatterns.some((pattern) => this.surfaceMatcher.matchesSurface(filePath, pattern))
      ) {
        continue;
      }

      errors.push(
        `${filePath} is outside allowedImplementationSurfaces for selected feature mechanization manifests.`
      );
    }
  }

  validateForbiddenImplementationSurfaces(errors) {
    for (const filePath of this.changedFiles) {
      if (this.isPermittedRetirement(filePath)) {
        continue;
      }

      const forbiddenPatterns = this.surfaceMatcher.collectSurfacePatterns(
        'forbiddenImplementationSurfaces',
        this.surfaceMatcher.findMostSpecificManifestEntriesAllowingFile(filePath)
      );
      const matchingPattern = forbiddenPatterns.find((pattern) =>
        this.surfaceMatcher.matchesSurface(filePath, pattern)
      );
      if (!matchingPattern) {
        continue;
      }

      errors.push(
        `${filePath} matches forbiddenImplementationSurfaces pattern ${matchingPattern.raw}.`
      );
    }
  }

  isPermittedRetirement(filePath) {
    if (!this.deletedFiles.has(filePath)) {
      return false;
    }

    const owningManifestEntries = this.findRetirementOwnerManifestEntries();
    if (owningManifestEntries.length === 0) {
      return false;
    }

    return this.surfaceMatcher
      .collectSurfacePatterns('forbiddenImplementationSurfaces', owningManifestEntries)
      .some(
        (pattern) =>
          this.surfaceMatcher.matchesSurface(filePath, pattern) &&
          !this.currentFiles.some((currentFile) =>
            this.surfaceMatcher.matchesSurface(currentFile, pattern)
          )
      );
  }

  findRetirementOwnerManifestEntries() {
    if (this.retirementOwnerManifestEntries) {
      return this.retirementOwnerManifestEntries;
    }

    const owningFeatureIds = new Set();
    for (const changedFile of this.changedFiles) {
      if (this.deletedFiles.has(changedFile)) {
        continue;
      }

      for (const entry of this.surfaceMatcher.findMostSpecificManifestEntriesAllowingFile(
        changedFile
      )) {
        owningFeatureIds.add(entry.manifest.featureId);
      }
    }

    this.retirementOwnerManifestEntries = this.manifestEntries.filter((entry) =>
      owningFeatureIds.has(entry.manifest.featureId)
    );
    return this.retirementOwnerManifestEntries;
  }

  validateDeclaredSymbols(errors) {
    const declaredSymbols = this.collectDeclaredSymbols();

    for (const filePath of this.changedFiles) {
      if (this.deletedFiles.has(filePath)) continue;
      if (!this.isCodeFile(filePath) || this.isTestFile(filePath)) continue;
      const addedLines = this.addedLinesByPath.get(filePath) || [];
      const fileContent = this.fileContentsByPath.get(filePath);
      const python = filePath.endsWith('.py');
      if (python && typeof fileContent !== 'string')
        throw new Error('Python declaration validation requires complete candidate source');
      const currentSymbols =
        typeof fileContent === 'string'
          ? new Set(
              readSourceCodeFacts({ path: filePath, content: fileContent })
                .declarations.filter((fact) => fact.topLevel)
                .map((fact) => fact.name)
            )
          : null;
      const candidates = python
        ? [...currentSymbols]
        : this.extractAddedCodeSymbols(filePath, addedLines);
      for (const symbolName of candidates) {
        if (currentSymbols && !currentSymbols.has(symbolName)) {
          continue;
        }

        if (declaredSymbols.has(`${filePath}#${symbolName}`)) {
          continue;
        }

        errors.push(
          `${filePath} adds code symbol ${symbolName} that is not declared in feature mechanization symbols.`
        );
      }
    }
  }

  validateCypressDraftBoundary(errors) {
    for (const filePath of this.changedFiles) {
      if (!this.isCypressFile(filePath)) {
        continue;
      }

      const fileContent =
        this.fileContentsByPath.get(filePath) ||
        (this.addedLinesByPath.get(filePath) || []).join('\n');

      if (this.hasWorkspaceGraphDraftIntercept(fileContent)) {
        errors.push(`${filePath} must not use cy.intercept() for /workspace/graph/draft.`);
      }

      if (this.hasDirectWorkspaceGraphDraftPut(fileContent)) {
        errors.push(
          `${filePath} must not issue direct PUT to /workspace/graph/draft; use the UI flow.`
        );
      }
    }
  }

  collectDeclaredSymbols() {
    const declaredSymbols = new Set();

    for (const entry of this.manifestEntries) {
      for (const symbol of entry.manifest.symbols || []) {
        if (!isNonEmptyString(symbol?.name) || !isNonEmptyString(symbol?.path)) {
          continue;
        }

        declaredSymbols.add(`${toPosix(symbol.path)}#${symbol.name}`);
      }
    }

    return declaredSymbols;
  }

  extractAddedCodeSymbols(filePath, addedLines) {
    if (!this.isCodeFile(filePath) || this.isTestFile(filePath)) return [];
    if (filePath.endsWith('.py'))
      throw new Error('Python declaration validation requires complete candidate source');
    // Diff fragments select candidates; complete source facts confirm them in validateDeclaredSymbols.
    return [
      ...new Set(
        readSourceCodeFacts({ path: filePath, content: addedLines.join('\n') }, { fragment: true })
          .declarations.filter((fact) => fact.topLevel)
          .map((fact) => fact.name)
      ),
    ].sort();
  }

  isCodeFile(filePath) {
    return /\.(?:cjs|mjs|js|jsx|ts|tsx|py)$/.test(filePath);
  }

  isTestFile(filePath) {
    return (
      /\.(?:test|spec)\.(?:cjs|mjs|js|jsx|ts|tsx|py)$/.test(filePath) ||
      /(?:^|\/)test_[^/]+\.py$/.test(filePath) ||
      /(^|\/)(?:__tests__|test|tests|[^/]+-tests)\//.test(filePath)
    );
  }

  isCypressFile(filePath) {
    return /(^|\/)cypress\//.test(filePath) || /\.cy\.(?:js|jsx|ts|tsx)$/.test(filePath);
  }

  hasWorkspaceGraphDraftIntercept(fileContent) {
    return /cy\.intercept\s*\([\s\S]{0,600}workspace\/graph\/draft/.test(fileContent);
  }

  hasDirectWorkspaceGraphDraftPut(fileContent) {
    const positionalPutPattern =
      /cy\.request\s*\(\s*['"`]PUT['"`]\s*,\s*['"`][^'"`]*workspace\/graph\/draft\b/i;
    const objectMethodBeforeUrlPattern =
      /cy\.request\s*\(\s*\{[\s\S]{0,800}method\s*:\s*['"`]PUT['"`][\s\S]{0,800}(?:url|path|pathname)\s*:\s*['"`][^'"`]*workspace\/graph\/draft\b/i;
    const objectUrlBeforeMethodPattern =
      /cy\.request\s*\(\s*\{[\s\S]{0,800}(?:url|path|pathname)\s*:\s*['"`][^'"`]*workspace\/graph\/draft\b[\s\S]{0,800}method\s*:\s*['"`]PUT['"`]/i;

    return (
      positionalPutPattern.test(fileContent) ||
      objectMethodBeforeUrlPattern.test(fileContent) ||
      objectUrlBeforeMethodPattern.test(fileContent)
    );
  }
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function isNonEmptyArray(value) {
  return Array.isArray(value) && value.length > 0;
}

function listMarkdownFiles(directoryPath) {
  if (!fs.existsSync(directoryPath)) {
    return [];
  }

  const entries = fs.readdirSync(directoryPath, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const entryPath = path.join(directoryPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...listMarkdownFiles(entryPath));
      continue;
    }

    if (entry.isFile() && entry.name.endsWith('.md')) {
      files.push(entryPath);
    }
  }

  return files.sort();
}

function readFeatureMechanizationDocs(scanRoot = defaultScanRoot) {
  return listMarkdownFiles(scanRoot).map((filePath) => ({
    path: toPosix(path.relative(repoRoot, filePath)),
    content: fs.readFileSync(filePath, 'utf8'),
  }));
}

function pushMissingObjectField(errors, owner, field, value) {
  if (!isNonEmptyString(value)) {
    errors.push(`${owner} missing ${field}.`);
  }
}

function pushMissingArrayField(errors, owner, field, value) {
  if (!isNonEmptyArray(value)) {
    errors.push(`${owner} missing ${field}.`);
  }
}

function validateCommandQueryRails(manifest, sourcePath, errors) {
  pushMissingArrayField(
    errors,
    `${sourcePath} feature ${manifest.featureId}`,
    'commandQueryRails',
    manifest.commandQueryRails
  );

  for (const [index, rail] of (manifest.commandQueryRails || []).entries()) {
    const owner = `${sourcePath} feature ${manifest.featureId} commandQueryRails[${index}]`;
    pushMissingObjectField(errors, owner, 'name', rail?.name);
    pushMissingObjectField(errors, owner, 'dddOwner', rail?.dddOwner);
    if (manifest.mechanizationStatus === 'declared') {
      for (const field of ['designId', 'applicationPort', 'adapterSurface', 'authorizationScope'])
        pushMissingObjectField(errors, owner, field, rail?.[field]);
      for (const field of ['unitTests', 'negativeTests'])
        pushMissingArrayField(errors, owner, field, rail?.[field]);
    }

    if (rail?.referenceOnly !== undefined && rail.referenceOnly !== true) {
      errors.push(`${owner} referenceOnly must be true when declared.`);
    }

    if (rail?.referenceOnly === true) {
      pushMissingObjectField(errors, owner, 'authorityRef', rail.authorityRef);
    }

    if (!allowedRailTypes.has(rail?.type)) {
      errors.push(
        `${owner} has invalid type ${rail?.type || '<missing>'}; expected command or query.`
      );
    }
  }
}

function validateRedGreenCycles(manifest, sourcePath, errors) {
  if (manifest.mechanizationStatus === 'declared') {
    if (!Array.isArray(manifest.redGreenCycles) || manifest.redGreenCycles.length)
      errors.push(`${sourcePath}: declared mechanization must have empty redGreenCycles.`);
    return;
  }
  pushMissingArrayField(
    errors,
    `${sourcePath} feature ${manifest.featureId}`,
    'redGreenCycles',
    manifest.redGreenCycles
  );

  for (const [index, cycle] of (manifest.redGreenCycles || []).entries()) {
    const owner = `${sourcePath} feature ${manifest.featureId} redGreenCycles[${index}]`;
    pushMissingObjectField(errors, owner, 'id', cycle?.id);
    pushMissingObjectField(errors, owner, 'redTest', cycle?.redTest);
    pushMissingObjectField(errors, owner, 'expectedFailure', cycle?.expectedFailure);
    pushMissingArrayField(errors, owner, 'patchSurfaces', cycle?.patchSurfaces);
    pushMissingObjectField(errors, owner, 'greenTest', cycle?.greenTest);
  }
}

function validateSymbols(manifest, sourcePath, errors) {
  if (manifest.mechanizationStatus === 'declared') {
    if (!Array.isArray(manifest.symbols) || manifest.symbols.length)
      errors.push(`${sourcePath}: declared mechanization must have empty symbols.`);
    return;
  }
  const commandQueryRails = Array.isArray(manifest.commandQueryRails)
    ? manifest.commandQueryRails
    : [];
  const permitsEmptySymbols =
    manifest.mechanizationStatus === 'closed' &&
    commandQueryRails.length > 0 &&
    commandQueryRails.every((rail) => rail?.status === 'retired' || rail?.status === 'deprecated');

  if (!permitsEmptySymbols) {
    pushMissingArrayField(
      errors,
      `${sourcePath} feature ${manifest.featureId}`,
      'symbols',
      manifest.symbols
    );
  }

  for (const [index, symbol] of (manifest.symbols || []).entries()) {
    const owner = `${sourcePath} feature ${manifest.featureId} symbols[${index}]`;
    pushMissingObjectField(errors, owner, 'name', symbol?.name);
    pushMissingObjectField(errors, owner, 'path', symbol?.path);
    pushMissingObjectField(errors, owner, 'dddOwner', symbol?.dddOwner);
    pushMissingArrayField(errors, owner, 'cqRails', symbol?.cqRails);
    pushMissingArrayField(errors, owner, 'fowlerSignals', symbol?.fowlerSignals);
    pushMissingObjectField(errors, owner, 'architectureGuard', symbol?.architectureGuard);
    pushMissingObjectField(errors, owner, 'cypressCoverage', symbol?.cypressCoverage);
    pushMissingArrayField(errors, owner, 'unitTests', symbol?.unitTests);
  }
}

function validateFeatureMechanizationManifest(manifest, sourcePath) {
  const errors = [];

  if (!manifest || typeof manifest !== 'object') {
    return { errors: [`${sourcePath} feature mechanization manifest must be a YAML object.`] };
  }

  if (manifest.version !== 1) {
    errors.push(`${sourcePath} feature mechanization manifest must set version to 1.`);
  }

  pushMissingObjectField(errors, sourcePath, 'featureId', manifest.featureId);

  if (!allowedMechanizationStatuses.has(manifest.mechanizationStatus)) {
    errors.push(
      `${sourcePath} feature ${manifest.featureId || '<missing>'} must set mechanizationStatus to closed, implemented or declared.`
    );
  }

  if (manifest.mechanizationStatus === 'declared') {
    if (
      manifest.noHumanDecisionsRemaining !== false ||
      manifest.commandQueryRails?.some(
        (rail) => rail.status !== 'declared' || rail.referenceOnly || rail.authorityRef
      )
    )
      errors.push(
        `${sourcePath}: declared mechanization cannot claim closure or reference authority.`
      );
  } else if (manifest.noHumanDecisionsRemaining !== true) {
    errors.push(
      `${sourcePath} feature ${manifest.featureId || '<missing>'} must set noHumanDecisionsRemaining to true.`
    );
  }

  pushMissingObjectField(
    errors,
    `${sourcePath} feature ${manifest.featureId}`,
    'implementationPlan',
    manifest.implementationPlan
  );
  pushMissingArrayField(
    errors,
    `${sourcePath} feature ${manifest.featureId}`,
    'componentGuides',
    manifest.componentGuides
  );
  pushMissingArrayField(
    errors,
    `${sourcePath} feature ${manifest.featureId}`,
    'userStories',
    manifest.userStories
  );
  pushMissingArrayField(
    errors,
    `${sourcePath} feature ${manifest.featureId}`,
    'governingSources',
    manifest.governingSources
  );
  pushMissingArrayField(
    errors,
    `${sourcePath} feature ${manifest.featureId}`,
    'allowedImplementationSurfaces',
    manifest.allowedImplementationSurfaces
  );
  pushMissingArrayField(
    errors,
    `${sourcePath} feature ${manifest.featureId}`,
    'forbiddenImplementationSurfaces',
    manifest.forbiddenImplementationSurfaces
  );
  pushMissingArrayField(
    errors,
    `${sourcePath} feature ${manifest.featureId}`,
    'domainObjects',
    manifest.domainObjects
  );
  pushMissingArrayField(
    errors,
    `${sourcePath} feature ${manifest.featureId}`,
    'fowlerSignals',
    manifest.fowlerSignals
  );
  pushMissingArrayField(
    errors,
    `${sourcePath} feature ${manifest.featureId}`,
    'architectureGuards',
    manifest.architectureGuards
  );
  pushMissingArrayField(
    errors,
    `${sourcePath} feature ${manifest.featureId}`,
    'cypressFlows',
    manifest.cypressFlows
  );
  pushMissingArrayField(
    errors,
    `${sourcePath} feature ${manifest.featureId}`,
    'completionGate',
    manifest.completionGate
  );

  if (
    isNonEmptyArray(manifest.governingSources) &&
    !manifest.governingSources.includes('docs/architecture/command-query-rail-governance.md')
  ) {
    errors.push(
      `${sourcePath} feature ${manifest.featureId} must cite command-query rail governance.`
    );
  }

  if (
    isNonEmptyArray(manifest.governingSources) &&
    !manifest.governingSources.includes(
      'docs/architecture/fowler-opportunity-planning-governance.md'
    )
  ) {
    errors.push(
      `${sourcePath} feature ${manifest.featureId} must cite Fowler opportunity planning governance.`
    );
  }

  if (
    isNonEmptyArray(manifest.completionGate) &&
    !manifest.completionGate.some((command) => command === 'pnpm verify:prepush')
  ) {
    errors.push(
      `${sourcePath} feature ${manifest.featureId} completionGate must include pnpm verify:prepush.`
    );
  }

  validateCommandQueryRails(manifest, sourcePath, errors);
  validateRedGreenCycles(manifest, sourcePath, errors);
  validateSymbols(manifest, sourcePath, errors);
  if (Object.hasOwn(manifest, 'responsibilityBindings'))
    errors.push(
      sourcePath +
        ': source responsibility bindings belong to architecture components, not feature manifests.'
    );

  return { errors };
}

function validateFeatureMechanizationDocs(docs, options = {}) {
  const errors = [];
  const manifests = [];
  const requiredFeatureIds = new Set(options.requiredFeatureIds || []);

  for (const doc of docs) {
    for (const extracted of extractFeatureMechanizationManifests(doc.content, doc.path)) {
      if (extracted.parseError) {
        errors.push(
          `${extracted.sourcePath} feature mechanization manifest parse error: ${extracted.parseError}`
        );
        continue;
      }

      manifests.push(extracted);
      errors.push(
        ...validateFeatureMechanizationManifest(extracted.manifest, extracted.sourcePath).errors
      );
    }
  }

  for (const featureId of requiredFeatureIds) {
    if (!manifests.some((entry) => entry.manifest?.featureId === featureId)) {
      errors.push(`Required feature ${featureId} has no feature mechanization manifest.`);
    }
  }

  return {
    errors,
    manifestEntries: manifests,
    manifestCount: manifests.length,
    features: manifests
      .map((entry) => entry.manifest?.featureId)
      .filter((featureId) => typeof featureId === 'string'),
  };
}

function validateFeatureMechanizationManifestEntries(manifestEntries, options = {}) {
  const errors = [];
  const manifests = [];
  const requiredFeatureIds = new Set(options.requiredFeatureIds || []);

  for (const entry of manifestEntries || []) {
    manifests.push(entry);
    errors.push(...validateFeatureMechanizationManifest(entry.manifest, entry.sourcePath).errors);
  }

  for (const featureId of requiredFeatureIds) {
    if (!manifests.some((entry) => entry.manifest?.featureId === featureId)) {
      errors.push(`Required feature ${featureId} has no feature mechanization manifest.`);
    }
  }

  return {
    errors,
    manifestEntries: manifests,
    manifestCount: manifests.length,
    features: manifests
      .map((entry) => entry.manifest?.featureId)
      .filter((featureId) => typeof featureId === 'string'),
  };
}

function validateFeatureImplementationManifests(manifestEntries, options = {}) {
  return new FeatureImplementationGuard(manifestEntries, options).validate();
}

function normalizeDbFeatureMechanizationManifestRows(rows) {
  function stableJsonStringify(value) {
    if (Array.isArray(value)) {
      return `[${value.map(stableJsonStringify).join(',')}]`;
    }

    if (value && typeof value === 'object') {
      return `{${Object.keys(value)
        .sort()
        .map((key) => `${JSON.stringify(key)}:${stableJsonStringify(value[key])}`)
        .join(',')}}`;
    }

    return JSON.stringify(value);
  }

  function mergeManifestArrayValues(leftValue, rightValue) {
    const mergedValues = [];
    const seenValues = new Set();

    for (const value of [
      ...(Array.isArray(leftValue) ? leftValue : []),
      ...(Array.isArray(rightValue) ? rightValue : []),
    ]) {
      const key = stableJsonStringify(value);
      if (seenValues.has(key)) {
        continue;
      }

      seenValues.add(key);
      mergedValues.push(value);
    }

    return mergedValues;
  }

  function mergeFeatureMechanizationManifest(leftManifest, rightManifest) {
    const mergedManifest = { ...leftManifest };

    for (const [fieldName, fieldValue] of Object.entries(rightManifest)) {
      if (Array.isArray(fieldValue)) {
        mergedManifest[fieldName] = mergeManifestArrayValues(mergedManifest[fieldName], fieldValue);
        continue;
      }

      if (
        mergedManifest[fieldName] === undefined ||
        mergedManifest[fieldName] === null ||
        mergedManifest[fieldName] === ''
      ) {
        mergedManifest[fieldName] = fieldValue;
      }
    }

    return mergedManifest;
  }

  const bySourceAndFeature = new Map();
  const byScope = new Map();

  for (const row of rows || []) {
    const sourcePath = toPosix(row.source_path || row.sourcePath || '');
    const manifest = row.raw_manifest || row.rawManifest;
    const featureId = manifest?.featureId;
    if (!sourcePath || !featureId || !manifest || typeof manifest !== 'object') {
      continue;
    }

    const scope = ['allowedImplementationSurfaces', 'forbiddenImplementationSurfaces'].map(
      (field) =>
        Array.isArray(manifest[field]) ? [...new Set(manifest[field])].sort() : manifest[field]
    );
    // A prospective rail must never inherit a sibling's implementation authority.
    const key = JSON.stringify([sourcePath, featureId, manifest.mechanizationStatus]);
    const scopeKey = `${key}#${stableJsonStringify(scope)}`;
    if (!byScope.has(scopeKey))
      byScope.set(scopeKey, {
        sourcePath,
        featureKey: key,
        scope: {
          allowedImplementationSurfaces: manifest.allowedImplementationSurfaces,
          forbiddenImplementationSurfaces: manifest.forbiddenImplementationSurfaces,
        },
      });
    if (bySourceAndFeature.has(key)) {
      const existingEntry = bySourceAndFeature.get(key);
      existingEntry.manifest = mergeFeatureMechanizationManifest(existingEntry.manifest, manifest);
      continue;
    }

    bySourceAndFeature.set(key, {
      sourcePath,
      manifest,
    });
  }

  return Array.from(byScope.values(), ({ sourcePath, featureKey, scope }) => ({
    sourcePath,
    manifest: { ...bySourceAndFeature.get(featureKey).manifest, ...scope },
  })).sort((left, right) =>
    `${left.sourcePath}#${left.manifest.featureId}#${left.manifest.mechanizationStatus}`.localeCompare(
      `${right.sourcePath}#${right.manifest.featureId}#${right.manifest.mechanizationStatus}`
    )
  );
}

async function readFeatureMechanizationManifestsFromDb(options = {}) {
  const changedFeatureDocs =
    options.changedFeatureMechanizationSourcePaths ||
    readChangedFeatureMechanizationSourcePaths({
      baseRef: options.baseRef,
      changedFiles: options.changedFiles,
    });
  const currentSourceHashes =
    options.currentSourceHashes || readCurrentSourceHashes(changedFeatureDocs);
  const rows = await readFeatureMechanizationManifestRowsFromDb({
    ...options,
    currentSourceHashes,
  });
  return normalizeDbFeatureMechanizationManifestRows(rows);
}

function implementationSourceHashes(reader, diff, rows) {
  const knownSources = new Set(rows.map((row) => row.source_path));
  const currentFiles = new Set(diff.currentFiles);
  const hashes = new Map();
  for (const file of diff.changedFiles) {
    if (!currentFiles.has(file) || !file.endsWith('.md')) continue;
    const content = reader.readSource(file);
    if (knownSources.has(file) || hasManifestFence(file, content))
      hashes.set(file, sha256HexUtf8(content));
  }
  return hashes;
}

function hasManifestFence(file, content) {
  return isFeatureMechanizationSourcePath(file) && /```feature-mechanization\b/u.test(content);
}

async function checkStageContinuation(stage, hashes, rows, entries, client) {
  const diff = stage.continuation.read();
  const futureHashes = implementationSourceHashes(stage.continuation, diff, rows);
  for (const file of hashes.keys())
    futureHashes.set(file, sha256HexUtf8(stage.continuation.readSource(file)));
  assertFeatureMechanizationAuthorityFresh(rows, futureHashes);

  const implementation = validateFeatureImplementationManifests(entries, diff);
  const reader = createCurrentComponentFilesReadModelComponent({ gitReader: stage.continuation });
  const source = await reader.readCurrentComponentFiles(client);
  const errors = [...implementation.errors, ...source.errors];
  if (errors.length) throw new Error('Continuation failed: ' + errors.join('; '));

  const checkpointFiles = new Set(stage.checkpoint.readCurrentFiles());
  const historical = [];
  for (const [file, hash] of hashes) {
    if (futureHashes.get(file) === hash) continue;
    if (!checkpointFiles.has(file) || sha256HexUtf8(stage.checkpoint.readSource(file)) !== hash)
      throw new Error('Staged authority source differs from its reviewed checkpoint: ' + file);
    historical.push(file);
  }
  return historical;
}

async function readImplementationEvidence(options = {}) {
  if (options.releaseStage && options.requiredFeatureIds?.length)
    throw new Error('Staged release evidence requires the complete feature scope.');
  const reader = options.gitReader || new FeatureMechanizationGitDiffReader(options);
  const stage = options.releaseStage && prepareReleaseStage(reader, options.releaseStage);
  const gitReader = stage ? stage.candidate : reader;
  const diff = gitReader.read();
  return withPlanningDbClient({ ...options, readOnlySnapshot: true }, async (client) => {
    const rows = await readFeatureMechanizationManifestRowsFromDb({ client });
    const hashes = implementationSourceHashes(gitReader, diff, rows);
    if (!stage) assertFeatureMechanizationAuthorityFresh(rows, hashes);
    const manifestEntries = normalizeDbFeatureMechanizationManifestRows(rows);
    const manifestValidation = validateFeatureMechanizationManifestEntries(manifestEntries, {
      requiredFeatureIds: options.requiredFeatureIds,
    });
    const requiredFeatureIds = new Set(options.requiredFeatureIds || []);
    for (const entry of manifestEntries) {
      if (
        entry.manifest.mechanizationStatus === 'declared' &&
        requiredFeatureIds.has(entry.manifest.featureId)
      )
        manifestValidation.errors.push(`${entry.manifest.featureId} is declared, not implemented.`);
    }
    if (manifestValidation.errors.length)
      return { diff, manifestEntries, manifestValidation, sourceErrors: [] };
    const historicalSources = stage
      ? await checkStageContinuation(stage, hashes, rows, manifestEntries, client)
      : [];
    const selection = stage && selectStageResponsibilities(stage.base, gitReader);
    const model = await createCurrentComponentFilesReadModelComponent({
      gitReader,
    }).readCurrentComponentFiles(client, { includeResponsibility: selection?.includes });
    return {
      diff,
      manifestEntries,
      manifestValidation,
      sourceErrors: model.errors,
      releaseStage: stage && { ...stage.identity, historicalSources, deferred: selection.deferred },
    };
  });
}

function isFeatureMechanizationSourcePath(sourcePath) {
  const normalizedPath = toPosix(sourcePath);
  return (
    normalizedPath.startsWith('docs/planning/proposals/mandatory/') &&
    normalizedPath.endsWith('.md')
  );
}

function hasFeatureMechanizationManifestFence(sourcePath) {
  const absolutePath = path.join(repoRoot, sourcePath);
  return (
    fs.existsSync(absolutePath) &&
    /```feature-mechanization\b/.test(fs.readFileSync(absolutePath, 'utf8'))
  );
}

function readChangedFeatureMechanizationSourcePaths(options = {}) {
  const changedFiles =
    options.changedFiles ||
    new FeatureMechanizationGitDiffReader({ baseRef: options.baseRef }).readChangedFiles();

  return changedFiles
    .map(toPosix)
    .filter(isFeatureMechanizationSourcePath)
    .filter(hasFeatureMechanizationManifestFence)
    .sort();
}

function readCurrentSourceHashes(sourcePaths) {
  const sourceHashes = new Map();

  for (const sourcePath of sourcePaths) {
    const absolutePath = path.join(repoRoot, sourcePath);
    if (!fs.existsSync(absolutePath)) {
      continue;
    }

    sourceHashes.set(sourcePath, sha256HexUtf8(fs.readFileSync(absolutePath, 'utf8')));
  }

  return sourceHashes;
}

function parseArgs(argv) {
  const requiredFeatureIds = [];
  let scanRoot = defaultScanRoot;
  let implementation = false;
  let baseRef = process.env.GIT_BASE || 'origin/main';

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--implementation') {
      implementation = true;
      continue;
    }

    if (arg === '--base') {
      const requestedBaseRef = argv[index + 1];
      if (!requestedBaseRef) {
        throw new Error('--base requires a Git ref.');
      }
      baseRef = requestedBaseRef;
      index += 1;
      continue;
    }

    if (arg === '--feature') {
      const featureId = argv[index + 1];
      if (!featureId) {
        throw new Error('--feature requires a feature id.');
      }
      requiredFeatureIds.push(featureId);
      index += 1;
      continue;
    }

    if (arg === '--scan-root') {
      const requestedScanRoot = argv[index + 1];
      if (!requestedScanRoot) {
        throw new Error('--scan-root requires a path.');
      }
      scanRoot = path.resolve(repoRoot, requestedScanRoot);
      index += 1;
      continue;
    }

    throw new Error(`Unknown argument: ${arg}`);
  }

  return {
    baseRef,
    implementation,
    requiredFeatureIds,
    scanRoot,
  };
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`[docs:feature-mechanization] ${error.message}`);
    process.exitCode = 1;
    return;
  }

  if (args.implementation) {
    const requiredFeatureIds = new Set(args.requiredFeatureIds);
    let manifestEntries;
    let result;
    let evidence;
    try {
      evidence = await readImplementationEvidence({
        baseRef: args.baseRef,
        requiredFeatureIds: args.requiredFeatureIds,
        releaseStage: readReleaseStage(),
      });
      manifestEntries = evidence.manifestEntries;
      result = evidence.manifestValidation;
    } catch (error) {
      const nestedMessages = Array.isArray(error?.errors)
        ? error.errors
            .map((nestedError) => nestedError?.message || nestedError?.code || nestedError?.name)
            .filter(Boolean)
        : [];
      const message =
        [error?.message, error?.code, ...nestedMessages].filter(Boolean).join('; ') ||
        String(error);
      result = {
        errors: [`[db-first] Could not read feature mechanization manifests from DB: ${message}`],
        manifestEntries: [],
        manifestCount: 0,
        features: [],
      };
      console.error('[docs:feature-mechanization] FAILED: ' + result.errors.join('; '));
      process.exitCode = 1;
      return;
    }

    const allErrors = [...result.errors];
    if (result.errors.length === 0) {
      const selectedManifestEntries =
        requiredFeatureIds.size === 0
          ? manifestEntries
          : manifestEntries.filter((entry) => requiredFeatureIds.has(entry.manifest.featureId));
      const diff = evidence.diff;
      const implementationResult = validateFeatureImplementationManifests(
        selectedManifestEntries,
        diff
      );

      allErrors.push(...implementationResult.errors);
      allErrors.push(...evidence.sourceErrors);
    }

    if (allErrors.length > 0) {
      console.error('[docs:feature-mechanization] FAILED');
      for (const error of allErrors) {
        console.error(`- ${error}`);
      }
      process.exitCode = 1;
      return;
    }

    if (evidence.releaseStage)
      console.log(
        '[docs:feature-mechanization] verified staged release ' +
          JSON.stringify(evidence.releaseStage)
      );
    console.log(`[docs:feature-mechanization] OK (${result.manifestCount} DB manifest(s))`);
    return;
  }

  const result = validateFeatureMechanizationDocs(readFeatureMechanizationDocs(args.scanRoot), {
    requiredFeatureIds: args.requiredFeatureIds,
  });
  const allErrors = [...result.errors];

  if (allErrors.length > 0) {
    console.error('[docs:feature-mechanization] FAILED');
    for (const error of allErrors) {
      console.error(`- ${error}`);
    }
    process.exitCode = 1;
    return;
  }

  console.log(
    `[docs:feature-mechanization] OK (${result.manifestCount} manifest(s): ${result.features.join(', ') || 'none'})`
  );
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`[docs:feature-mechanization] ${error instanceof Error ? error.message : error}`);
    process.exitCode = 1;
  });
}

module.exports = {
  FeatureImplementationGuard,
  FeatureMechanizationGitDiffReader,
  extractFeatureMechanizationManifests,
  normalizeDbFeatureMechanizationManifestRows,
  readChangedFeatureMechanizationSourcePaths,
  readFeatureMechanizationDocs,
  readFeatureMechanizationManifestsFromDb,
  readImplementationEvidence,
  validateFeatureImplementationManifests,
  validateFeatureMechanizationDocs,
  validateFeatureMechanizationManifestEntries,
  validateFeatureMechanizationManifest,
};
