/** Hold a single result for the active, revision-keyed Code session. */
import {
  DbtCompileAnalysisRequestSchema,
  type DbtAnalysisFile,
  type DbtProjectGraphProjection,
} from '@dvt/contracts';
import { useState } from 'react';
import type { DbtAnalysisRead } from '../../ports/dbtAnalysis';
import type { FileContent } from '../../ports/workspace';
import { useDbtAnalysisQueryPort } from '../../services/AppServicesContext';

export type AnalysisSession = Readonly<{
  project: DbtProjectGraphProjection;
  file: FileContent;
  entry: DbtAnalysisFile;
  synchronized: boolean;
  allowed: boolean;
}>;

function currentSelection({ project, entry, file }: AnalysisSession) {
  const target = project.executionTarget;
  if (!project.capabilities.canPreview || !target) return;
  const parsed = DbtCompileAnalysisRequestSchema.safeParse({
    schemaVersion: 'dbt-compile-analysis-request.v1',
    canvasId: project.authorityBinding.canvasId,
    projectRoot: project.projectRevision.projectRoot,
    contentSetSha256: project.projectRevision.contentSetSha256,
    analysisSha256: project.analysisSha256,
    uniqueId: entry.uniqueId,
    originalFilePath: entry.originalFilePath,
    fileSha256: file.contentSha256,
    targetName: target.targetName,
    connectionId: target.connectionRef.connectionId,
  });
  return parsed.data;
}

type State = DbtAnalysisRead | Readonly<{ status: 'idle' | 'pending' }>;

export function useCodeAnalysis(session: AnalysisSession) {
  const port = useDbtAnalysisQueryPort();
  const [state, setState] = useState<State>({ status: 'idle' });
  const request = currentSelection(session);
  const pending = state.status === 'pending';
  const canCompile = session.allowed && session.synchronized && !pending;
  const compile = async (): Promise<void> => {
    if (!canCompile || !request) return;
    setState({ status: 'pending' });
    setState(await port.compile(request));
  };
  return {
    compile,
    pending,
    enabled: canCompile && request !== undefined,
    status: sessionMessage(session, request != null, state.status),
    receipt: state.status === 'compiled' ? state.result : undefined,
    dismiss: () => setState({ status: 'idle' }),
  } as const;
}

function sessionMessage(session: AnalysisSession, hasTarget: boolean, status: State['status']) {
  if (!session.allowed) return 'analysisDenied';
  if (!session.synchronized) return 'saveFirst';
  if (!hasTarget) return 'analysisUnavailable';
  const labels = {
    idle: 'analysisHint',
    pending: 'compiling',
    compiled: 'analysisHint',
    invalid: 'analysisInvalid',
    denied: 'analysisDenied',
    stale: 'analysisStale',
    unavailable: 'analysisUnavailable',
  } as const;
  return labels[status];
}
