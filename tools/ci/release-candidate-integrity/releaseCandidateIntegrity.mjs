/** Validate one release commit against the exact upstream tree and its publication policy. */
import { assessChangelog, extractLatestRelease } from './releaseChangelog.mjs';
import { assessRepositoryMergePolicy } from './releaseMergePolicy.mjs';

export { extractLatestRelease, normalizeReleaseEntryIdentity } from './releaseChangelog.mjs';
export { assessRepositoryMergePolicy } from './releaseMergePolicy.mjs';

const STRICT_SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/u;

function canonicalJson(value) {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

function withoutProperty(value, property) {
  const copy = { ...(value ?? {}) };
  delete copy[property];
  return copy;
}

function parseVersion(version) {
  const match = String(version ?? '').match(STRICT_SEMVER);
  return match ? match.slice(1).map(BigInt) : null;
}

function compareVersions(left, right) {
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) {
      return left[index] - right[index];
    }
  }
  return 0;
}

function checkCandidateFiles(candidate, record) {
  const actualFiles = new Set(candidate.changedFiles ?? []);
  const expectedFiles = new Set(candidate.expectedChangedFiles ?? []);
  const unexpectedFiles = [...actualFiles].filter((filePath) => !expectedFiles.has(filePath));
  const missingFiles = [...expectedFiles].filter((filePath) => !actualFiles.has(filePath));
  const changedFileEntries = candidate.changedFileEntries ?? [];

  record(
    candidate.candidateParentSha === candidate.expectedBaseSha,
    'Candidate parent SHA does not match the exact current main SHA.'
  );
  record(
    candidate.mergeBaseSha === candidate.expectedBaseSha,
    'Candidate merge base does not match the exact current main SHA.'
  );
  record(candidate.commitCount === 1, 'Release candidate must contain exactly one commit.');
  record(
    unexpectedFiles.length === 0,
    `Found unexpected candidate file(s): ${unexpectedFiles.join(', ')}`
  );
  record(
    missingFiles.length === 0,
    `Missing generated candidate file(s): ${missingFiles.join(', ')}`
  );
  for (const filePath of actualFiles) {
    const entries = changedFileEntries.filter((entry) => entry.path === filePath);
    record(
      entries.length === 1 &&
        entries[0].status === 'M' &&
        entries[0].oldMode === '100644' &&
        entries[0].newMode === '100644',
      `Release artifact ${filePath} must be one regular file modification without a mode change.`
    );
  }
}

function describeVersions([manifest, pkg, changelog]) {
  return `manifest=${manifest ?? 'missing'}, package=${pkg ?? 'missing'}, changelog=${changelog ?? 'missing'}.`;
}

function checkVersionOrder(parsedCandidateVersion, parsedBaseVersion, record) {
  if (!parsedCandidateVersion || !parsedBaseVersion) return;
  record(
    compareVersions(parsedCandidateVersion, parsedBaseVersion) > 0,
    'Release candidate version must be greater than base version.'
  );
  record(
    parsedCandidateVersion[0] === 0n,
    'Release candidate must remain on the pre-1.0 development line.'
  );
}

function checkVersions(candidate, baseRelease, latestRelease, record) {
  const candidateVersions = [
    candidate.manifest?.['.'],
    candidate.packageJson?.version,
    latestRelease.version,
  ];
  const baseVersions = [
    candidate.baseManifest?.['.'],
    candidate.basePackageJson?.version,
    baseRelease.version,
  ];
  const distinctCandidateVersions = new Set(candidateVersions.filter(Boolean));
  const distinctBaseVersions = new Set(baseVersions.filter(Boolean));
  const parsedCandidateVersion = parseVersion(candidate.packageJson?.version);
  const parsedBaseVersion = parseVersion(candidate.basePackageJson?.version);
  record(
    baseVersions.every(Boolean) && distinctBaseVersions.size === 1,
    `Base release versions do not match: ${describeVersions(baseVersions)}`
  );
  record(
    candidateVersions.every(Boolean) && distinctCandidateVersions.size === 1,
    `Release versions do not match: ${describeVersions(candidateVersions)}`
  );
  record(
    Boolean(parsedCandidateVersion),
    'Release candidate version must be strict major.minor.patch SemVer.'
  );
  record(
    Boolean(parsedBaseVersion),
    'Base release version must be strict major.minor.patch SemVer.'
  );
  checkVersionOrder(parsedCandidateVersion, parsedBaseVersion, record);
}

function checkMetadata(candidate, record) {
  record(
    canonicalJson(withoutProperty(candidate.packageJson, 'version')) ===
      canonicalJson(withoutProperty(candidate.basePackageJson, 'version')),
    'Release candidate package.json may change only version.'
  );
  record(
    canonicalJson(withoutProperty(candidate.manifest, '.')) ===
      canonicalJson(withoutProperty(candidate.baseManifest, '.')),
    'Release Please manifest may change only the governed root version.'
  );
}

export function assessReleaseCandidateIntegrity(candidate) {
  const violations = [...(candidate.configurationViolations ?? [])];
  const record = (condition, message) => {
    if (!condition) {
      violations.push(message);
    }
  };
  const changelogOptions = {
    changelogType: candidate.changelogType,
    repository: candidate.repository,
  };
  const latestRelease = extractLatestRelease(candidate.changelog, changelogOptions);
  const baseRelease = extractLatestRelease(candidate.baseChangelog, {
    changelogType: 'auto',
    repository: candidate.repository,
  });
  checkCandidateFiles(candidate, record);
  checkVersions(candidate, baseRelease, latestRelease, record);
  checkMetadata(candidate, record);
  violations.push(...assessChangelog(candidate, latestRelease));
  violations.push(...assessRepositoryMergePolicy(candidate.repositoryPolicy));

  return {
    valid: violations.length === 0,
    version: latestRelease.version,
    entryCount: latestRelease.entries.length,
    violations,
  };
}
