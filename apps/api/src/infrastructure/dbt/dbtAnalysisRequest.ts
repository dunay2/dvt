/**
 * Owned concern: own one analysis request snapshot lifecycle; reuse cannot outlive source/context validation.
 * @decision Keep snapshot disposal and eligible reuse coordination under one request owner.
 * @consequence Eligible executed, joined and retained evidence face the same current-context check.
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';

import { sha256HexUtf8 } from '@dvt/crypto';

import type {
  AnalyzeDbtProjectInput,
  DbtProjectAnalysis,
} from '../../application/ports/dbtProjectAnalysis.js';

import {
  dbtAnalysisReuseKey,
  isDbtAnalysisContextCurrent,
  readDbtAnalysisContext,
  resolveDbtProfilesDirectory,
  writeDbtProfilesSnapshot,
} from './dbtAnalysisContext.js';
import {
  ANALYZER_VERSION,
  buildDbtAnalysisRevision,
  invalidDbtAnalysis,
  unavailableDbtAnalysis,
  type DbtAnalysisWork,
} from './dbtAnalysisResult.js';
import type { DbtAnalysisReuse } from './dbtAnalysisReuse.js';
import { isDbtAnalysisReuseEligible } from './dbtAnalysisReuseEligibility.js';
import type { DbtProcessRunner } from './dbtAnalyzerProcess.js';
import type { DbtCompiledAnalysisCache } from './dbtCompiledAnalysisCache.js';
import type { ProjectContentLimits } from './dbtProjectContentRevision.js';
import { evaluateDbtProjectSnapshotPathPolicy } from './dbtProjectPathPolicy.js';
import {
  EMPTY_DBT_PROJECT_SEMANTIC_EVIDENCE,
  projectDbtProjectFiles,
} from './dbtProjectSemanticEvidence.js';
import { resolveDbtProjectDirectory } from './dbtProjectWorkspaceBoundary.js';
import {
  analyzeDbtSnapshot,
  prepareDbtAnalysisSnapshot,
  type DbtSnapshotAnalysisInput,
} from './dbtSnapshotAnalysis.js';

export type DbtAnalysisRequestRuntime = Readonly<{
  workspaceFilesRoot: string;
  profilesDirectory: string | null;
  dbtExecutable: string;
  timeoutMs: number;
  maxOutputBytes: number;
  sourceLimits: ProjectContentLimits;
  processRunner: DbtProcessRunner;
  processEnvironment: NodeJS.ProcessEnv;
  now: () => Date;
  reuse: DbtAnalysisReuse;
  compiledCache?: DbtCompiledAnalysisCache;
}>;

export async function analyzeDbtProjectRequest(
  input: AnalyzeDbtProjectInput,
  runtime: DbtAnalysisRequestRuntime,
  work: DbtAnalysisWork
): Promise<DbtProjectAnalysis> {
  const operation = input.operation ?? { kind: 'parse' as const };
  const analyzedAt = runtime.now().toISOString();
  const unavailableRevision = (reason: string) =>
    buildDbtAnalysisRevision(input.projectRoot, sha256HexUtf8(reason), analyzedAt);

  const location = await prepareAnalysisLocation(input, runtime, unavailableRevision);
  if ('analysis' in location) return location.analysis;
  const { projectDirectory, analysisRoot } = location;
  let projectRevision = unavailableRevision(`analysis:${input.projectRoot}`);
  let snapshotSemanticEvidence = EMPTY_DBT_PROJECT_SEMANTIC_EVIDENCE;

  try {
    const snapshotDirectory = path.join(analysisRoot, 'project');
    const snapshotStart = performance.now();
    const prepared = await prepareDbtAnalysisSnapshot({
      projectDirectory,
      snapshotDirectory,
      projectRoot: input.projectRoot,
      analyzedAt,
      operation: operation.kind,
      sourceLimits: runtime.sourceLimits,
    });
    if (!prepared.ok) return prepared.analysis;
    const contentRevision = prepared.contentRevision;

    work.snapshotMs = performance.now() - snapshotStart;
    work.sourceFiles = contentRevision.files;
    work.sourceBytes = contentRevision.bytes;
    const contentSetSha256 = contentRevision.sha256;
    snapshotSemanticEvidence = {
      files: projectDbtProjectFiles(contentRevision, []),
      identities: [],
      regions: [],
      diagnostics: [],
    };

    projectRevision = buildDbtAnalysisRevision(input.projectRoot, contentSetSha256, analyzedAt);
    return await analyzePreparedSnapshot(runtime, projectDirectory, {
      input,
      analysisRoot,
      snapshotDirectory,
      contentRevision,
      projectRevision,
      snapshotSemanticEvidence,
      environment: runtime.processEnvironment,
      work,
    });
  } catch {
    return unavailableDbtAnalysis(
      projectRevision,
      'dbt_analyzer_unavailable',
      'The dbt analyzer could not produce a fresh manifest.',
      snapshotSemanticEvidence
    );
  } finally {
    await rm(analysisRoot, { recursive: true, force: true });
  }
}

async function prepareAnalysisLocation(
  input: AnalyzeDbtProjectInput,
  { workspaceFilesRoot }: DbtAnalysisRequestRuntime,
  unavailableRevision: (reason: string) => ReturnType<typeof buildDbtAnalysisRevision>
): Promise<{ projectDirectory: string; analysisRoot: string } | { analysis: DbtProjectAnalysis }> {
  let projectDirectory: string;
  try {
    projectDirectory = await resolveDbtProjectDirectory({
      workspaceFilesRoot,
      scope: input.scope,
      projectRoot: input.projectRoot,
    });
  } catch {
    return {
      analysis: unavailableDbtAnalysis(
        unavailableRevision(`missing:${input.projectRoot}`),
        'dbt_project_not_found',
        'The dbt project is not available in the authorized workspace.'
      ),
    };
  }

  try {
    const analysisRoot = await mkdtemp(path.join(tmpdir(), 'dvt-dbt-analysis-'));
    return { projectDirectory, analysisRoot };
  } catch {
    return {
      analysis: unavailableDbtAnalysis(
        unavailableRevision(`analysis-root:${input.projectRoot}`),
        'dbt_analyzer_unavailable',
        'The server-managed dbt analyzer process is unavailable.'
      ),
    };
  }
}

async function analyzePreparedSnapshot(
  runtime: DbtAnalysisRequestRuntime,
  projectDirectory: string,
  prepared: Omit<DbtSnapshotAnalysisInput, 'profilesDirectory'>
): Promise<DbtProjectAnalysis> {
  const { input, snapshotDirectory, projectRevision, snapshotSemanticEvidence } = prepared;
  const contentSetSha256 = prepared.contentRevision.sha256;
  if (
    input.expectedContentSetSha256 !== undefined &&
    input.expectedContentSetSha256 !== contentSetSha256
  ) {
    return unavailableDbtAnalysis(
      projectRevision,
      'dbt_project_changed_during_analysis',
      'The saved project changed before dbt compilation.',
      snapshotSemanticEvidence
    );
  }
  const pathPolicy = await evaluateDbtProjectSnapshotPathPolicy(snapshotDirectory);
  if (!pathPolicy.ok) {
    return invalidDbtAnalysis(
      projectRevision,
      snapshotSemanticEvidence,
      input.operation?.kind ?? 'parse'
    );
  }
  const profilesDirectory = await resolveDbtProfilesDirectory(
    runtime.workspaceFilesRoot,
    runtime.profilesDirectory
  );
  if (profilesDirectory === null) {
    return unavailableDbtAnalysis(
      prepared.projectRevision,
      'dbt_analyzer_profiles_unavailable',
      'The server-managed dbt profiles directory is unavailable.',
      prepared.snapshotSemanticEvidence
    );
  }

  const context = await readDbtAnalysisContext(profilesDirectory, runtime.processEnvironment);
  const snapshot = { ...prepared, profilesDirectory };
  const eligible = await isDbtAnalysisReuseEligible({
    snapshotDirectory: snapshot.snapshotDirectory,
    contentRevision: snapshot.contentRevision,
    profileContents: context.profiles.map((profile) => profile.contents.toString('utf8')),
  });
  return eligible
    ? analyzeReusableSnapshot({ runtime, snapshot, projectDirectory, context })
    : analyzeDbtSnapshot(snapshot, runtime);
}

async function analyzeReusableSnapshot(args: {
  runtime: DbtAnalysisRequestRuntime;
  snapshot: DbtSnapshotAnalysisInput;
  projectDirectory: string;
  context: Awaited<ReturnType<typeof readDbtAnalysisContext>>;
}): Promise<DbtProjectAnalysis> {
  const { runtime, snapshot, projectDirectory, context } = args;
  const { input, contentRevision, projectRevision, snapshotSemanticEvidence } = snapshot;
  const current = {
    request: input,
    projectDirectory,
    contentSetSha256: contentRevision.sha256,
  };
  const key = dbtAnalysisReuseKey({
    ...current,
    contextIdentity: context.identity,
    analyzerVersion: ANALYZER_VERSION,
  });
  const verifyCurrent = async (analysis: DbtProjectAnalysis) => {
    if (analysis.status !== 'valid') return analysis;
    if (await isDbtAnalysisContextCurrent({ ...runtime, ...current, context })) return analysis;
    return unavailableDbtAnalysis(
      projectRevision,
      'dbt_project_changed_during_analysis',
      'The dbt project or its managed analysis context changed during analysis.',
      snapshotSemanticEvidence
    );
  };
  const result = await runtime.reuse.getOrAnalyze(
    key,
    async () => {
      const profilesDirectory = await writeDbtProfilesSnapshot(snapshot.analysisRoot, context);
      const analysis = await analyzeDbtSnapshot(
        { ...snapshot, profilesDirectory, environment: context.environment },
        runtime
      );
      return verifyCurrent(analysis);
    },
    input.operation?.kind === 'compile' ? runtime.compiledCache : undefined
  );
  snapshot.work.reuse = result.disposition;
  return result.disposition === 'executed' || result.disposition === 'bypassed'
    ? result.analysis
    : verifyCurrent(result.analysis);
}
