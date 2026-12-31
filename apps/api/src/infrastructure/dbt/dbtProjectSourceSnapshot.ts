/** Owned concern: select and snapshot the authoritative executable DBT source set. */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { isSensitiveDbtFileName } from '../../application/services/dbt/dbtSourceFilePolicy.js';

import {
  hashProjectContent,
  snapshotProjectContent,
  type ProjectContentLimits,
  type ProjectContentRevision,
  type ProjectContentSelection,
} from './dbtProjectContentRevision.js';
import {
  evaluateDbtProjectPathPolicy,
  resolveDbtProjectDirectoryPartition,
} from './dbtProjectPathPolicy.js';

const DBT_ROOT_SOURCE_FILES = new Set([
  'dbt_project.yml',
  'dependencies.yml',
  'package-lock.yml',
  'packages.yml',
  'selectors.yml',
]);
const DBT_SOURCE_EXTENSIONS = new Set(['.csv', '.md', '.py', '.sql', '.yaml', '.yml']);
const EXCLUDED_DIRECTORY_NAMES = [
  '.dvt',
  '.git',
  '.next',
  '.turbo',
  '.venv',
  '.vite',
  '__pycache__',
  'dist',
  'node_modules',
  'venv',
] as const;

export const DEFAULT_DBT_PROJECT_SOURCE_LIMITS: ProjectContentLimits = Object.freeze({
  maxFiles: 10_000,
  maxBytes: 50_000_000,
  maxDirectories: 5_000,
  maxDepth: 64,
});

export class DbtProjectSourcePolicyError extends Error {
  public readonly contentSetSha256: string;

  public constructor(
    readonly reason: string,
    projectConfig: string
  ) {
    super(`DBT project source policy rejected the project: ${reason}`);
    this.name = 'DbtProjectSourcePolicyError';
    this.contentSetSha256 = createHash('sha256').update(projectConfig, 'utf8').digest('hex');
  }
}

type SourceRevisionInput = Readonly<{ projectDirectory: string; limits: ProjectContentLimits }>;

async function withStableSource(
  projectDirectory: string,
  capture: (selection: ProjectContentSelection) => Promise<ProjectContentRevision>
): Promise<ProjectContentRevision> {
  const policy = await loadDbtProjectSourcePolicy(projectDirectory);
  const revision = await capture(policy.selection);
  await verifyDbtProjectConfigUnchanged(projectDirectory, policy.projectConfig);
  return revision;
}

export function snapshotDbtProjectSource({
  projectDirectory,
  snapshotDirectory,
  limits,
}: SourceRevisionInput & Readonly<{ snapshotDirectory: string }>): Promise<ProjectContentRevision> {
  return withStableSource(projectDirectory, (selection) =>
    snapshotProjectContent(projectDirectory, snapshotDirectory, limits, selection)
  );
}

export function hashDbtProjectSource({
  projectDirectory,
  limits,
}: SourceRevisionInput): Promise<ProjectContentRevision> {
  return withStableSource(projectDirectory, (selection) =>
    hashProjectContent(projectDirectory, limits, selection)
  );
}

async function loadDbtProjectSourcePolicy(projectDirectory: string): Promise<
  Readonly<{
    projectConfig: string;
    selection: ProjectContentSelection;
  }>
> {
  const projectConfig = await readFile(path.join(projectDirectory, 'dbt_project.yml'), 'utf8');
  const pathPolicy = evaluateDbtProjectPathPolicy(projectConfig);
  if (!pathPolicy.ok) {
    throw new DbtProjectSourcePolicyError(pathPolicy.reason, projectConfig);
  }

  const partition = resolveDbtProjectDirectoryPartition(projectConfig);
  const includedDirectories = [
    ...partition.sourceDirectories,
    ...partition.installedDependencyDirectories,
  ];
  return {
    projectConfig,
    selection: {
      excludedDirectoryPaths: partition.generatedArtifactDirectories,
      excludedDirectoryNames: EXCLUDED_DIRECTORY_NAMES,
      shouldIncludeFile: (relativePath) =>
        isCanonicalDbtProjectSourceFile(relativePath, includedDirectories),
    },
  };
}

async function verifyDbtProjectConfigUnchanged(
  projectDirectory: string,
  expectedProjectConfig: string
): Promise<void> {
  const currentProjectConfig = await readFile(
    path.join(projectDirectory, 'dbt_project.yml'),
    'utf8'
  );
  if (currentProjectConfig !== expectedProjectConfig) {
    throw new Error('The dbt project changed while its source revision was read.');
  }
}

function isCanonicalDbtProjectSourceFile(
  relativePath: string,
  includedDirectories: readonly string[]
): boolean {
  if (DBT_ROOT_SOURCE_FILES.has(relativePath)) return true;

  const fileName = path.posix.basename(relativePath);
  if (isSensitiveDbtFileName(fileName)) {
    return false;
  }
  if (!DBT_SOURCE_EXTENSIONS.has(path.posix.extname(fileName).toLowerCase())) {
    return false;
  }

  return includedDirectories.some(
    (directory) => directory === '.' || relativePath.startsWith(`${directory}/`)
  );
}
