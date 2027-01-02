/** Extract release identities and verify the append-only changelog contract. */
const RELEASE_HEADING = /^##\s+(?:\[(\d+\.\d+\.\d+)\]|(\d+\.\d+\.\d+))(?:\s|\(|$)/u;
const CHANGELOG_METADATA_SECTIONS = new Set(['new contributors']);
const GITHUB_PULL_REQUEST_TRAILER =
  /\s+by\s+@\S+\s+in\s+https:\/\/github\.com\/([^/\s]+\/[^/\s]+)\/pull\/(\d+)\s*$/iu;
const DEFAULT_COMMIT_TRAILER =
  /\(\[[0-9a-f]{7,40}\]\(https?:\/\/[^)\s]+\/commit\/([0-9a-f]{7,40})\)\)\s*$/iu;

function normalizeText(value) {
  return String(value).replace(/\r\n/gu, '\n').trimEnd();
}

function normalizeReleaseEntryTitle(line) {
  return String(line)
    .replace(/^[*-]\s+/u, '')
    .replace(DEFAULT_COMMIT_TRAILER, '')
    .replace(GITHUB_PULL_REQUEST_TRAILER, '')
    .replace(/\s+\(#\d+\)\s*$/u, '')
    .replace(/\*\*/gu, '')
    .replace(/^([^:]+):\s+/u, '$1:')
    .replace(/\s+/gu, ' ')
    .trim()
    .toLowerCase();
}

function pullRequestIdentity(line, repository) {
  const match = String(line).match(GITHUB_PULL_REQUEST_TRAILER);
  if (!match) return null;
  if (repository && match[1].toLowerCase() !== String(repository).toLowerCase()) return null;
  return `pr:${match[2]}`;
}

function releaseEntrySourceIdentity(line, { changelogType = 'auto', repository } = {}) {
  if (changelogType === 'github') return pullRequestIdentity(line, repository);
  if (changelogType === 'auto') {
    const identity = pullRequestIdentity(line, repository);
    if (identity) return identity;
  }
  if (changelogType !== 'default' && changelogType !== 'auto') return null;
  const commit = String(line).match(DEFAULT_COMMIT_TRAILER)?.[1];
  return commit ? `commit:${commit.toLowerCase()}` : null;
}

function readEntries(lines, options) {
  const entries = [];
  let section = 'uncategorized';
  for (const line of lines) {
    const sectionMatch = line.match(/^#{2,3}\s+(.+?)\s*$/u);
    if (sectionMatch) {
      section = sectionMatch[1].trim();
      continue;
    }
    if (!/^[*-]\s+/u.test(line)) continue;
    if (CHANGELOG_METADATA_SECTIONS.has(section.toLowerCase())) continue;
    const titleIdentity = normalizeReleaseEntryTitle(line);
    const sourceIdentity = releaseEntrySourceIdentity(line, options);
    entries.push({
      section,
      line,
      identity: sourceIdentity ?? `unidentified:${titleIdentity}`,
      titleIdentity,
      sourceIdentity,
    });
  }
  return entries;
}

function parseReleaseBlocks(changelog, options = {}) {
  const lines = normalizeText(changelog).split('\n');
  const headings = [];
  for (const [index, line] of lines.entries()) {
    const match = line.match(RELEASE_HEADING);
    if (match) headings.push({ index, version: match[1] ?? match[2] });
  }
  return headings.map((heading, releaseIndex) => {
    const endIndex = headings[releaseIndex + 1]?.index ?? lines.length;
    return {
      version: heading.version,
      entries: readEntries(lines.slice(heading.index + 1, endIndex), options),
      startLine: heading.index,
      endLine: endIndex,
      lines: lines.slice(heading.index, endIndex),
      preamble: lines.slice(0, heading.index),
    };
  });
}

function changelogPreservesHistory(baseChangelog, candidateChangelog) {
  const baseReleases = parseReleaseBlocks(baseChangelog);
  const candidateReleases = parseReleaseBlocks(candidateChangelog);
  if (baseReleases.length === 0 || candidateReleases.length < 2) {
    return false;
  }
  const base = normalizeText(baseChangelog).split('\n');
  const candidate = normalizeText(candidateChangelog).split('\n');
  const baseFirst = baseReleases[0];
  const candidateFirst = candidateReleases[0];
  const candidatePrevious = candidateReleases[1];

  return (
    normalizeText(candidate.slice(0, candidateFirst.startLine).join('\n')) ===
      normalizeText(base.slice(0, baseFirst.startLine).join('\n')) &&
    normalizeText(candidate.slice(candidatePrevious.startLine).join('\n')) ===
      normalizeText(base.slice(baseFirst.startLine).join('\n'))
  );
}

export function extractLatestRelease(changelog, options = {}) {
  const latest = parseReleaseBlocks(changelog, options)[0];
  return latest ?? { version: null, entries: [] };
}

export function normalizeReleaseEntryIdentity(_section, line, options = {}) {
  return (
    releaseEntrySourceIdentity(line, options) ?? `unidentified:${normalizeReleaseEntryTitle(line)}`
  );
}

function identityViolations(entries, type) {
  const identities = {
    github: [
      'pr:',
      'Every GitHub changelog entry must end with its canonical pull-request identity.',
    ],
    default: [
      'commit:',
      'Every default changelog entry must end with its canonical commit identity.',
    ],
  };
  if (!Object.hasOwn(identities, type))
    return [`Unsupported changelog type: ${type ?? 'missing'}.`];
  const [prefix, message] = identities[type];
  return entries.filter((entry) => !entry.sourceIdentity?.startsWith(prefix)).map(() => message);
}

function duplicateViolations(entries, previousEntries) {
  const previous = new Set(previousEntries.map((entry) => entry.sourceIdentity).filter(Boolean));
  const seen = new Set();
  const duplicates = new Set();
  for (const entry of entries) {
    if (seen.has(entry.identity)) duplicates.add(entry.identity);
    seen.add(entry.identity);
  }
  return [
    ...Array.from(
      duplicates,
      (identity) => `Found duplicate logical changelog entry: ${identity}.`
    ),
    ...entries
      .filter((entry) => previous.has(entry.sourceIdentity))
      .map((entry) => `Release entry was already published: ${entry.sourceIdentity}.`),
  ];
}

export function assessChangelog(candidate, latest) {
  const violations = [];
  if (!changelogPreservesHistory(candidate.baseChangelog, candidate.changelog)) {
    violations.push(
      'Release candidate must preserve the complete previous changelog and prepend one release.'
    );
  }
  if (latest.entries.length === 0) {
    violations.push('Release candidate changelog must contain release entries.');
  }
  const previous = parseReleaseBlocks(candidate.baseChangelog, {
    repository: candidate.repository,
  });
  return [
    ...violations,
    ...identityViolations(latest.entries, candidate.changelogType),
    ...duplicateViolations(
      latest.entries,
      previous.flatMap((release) => release.entries)
    ),
  ];
}
