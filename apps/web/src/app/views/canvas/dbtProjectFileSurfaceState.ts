/** Derive route readiness and visible status from the same dbt analysis snapshot. */
import type { WorkspaceFailureReason } from '../../ports/workspaceFailure';
import { workspaceFailureMessage } from './canvasWorkspaceFailureCopy';
import type { DbtProjectGraphProjection } from '@dvt/contracts';

import {
  createCompleteRouteBootstrapPresentation,
  createErrorRouteBootstrapPresentation,
  createFailedRouteBootstrapPresentation,
  createPendingRouteBootstrapPresentation,
  type RouteBootstrapPresentation,
} from '../../bootstrap/routeBootstrapContract';
import { formatCanvasCopyTemplate } from './canvasCopyFormatting';
import type { PlanRunReadinessReadModel } from './canvasPlanReadiness';
import type { CanvasViewCopy } from './canvasCopy.types';
import type { CanvasRouteState } from './canvasDraftPresentationModel';

type Diagnostic = DbtProjectGraphProjection['diagnostics'][number];
type Analysis = Readonly<{
  freshness: DbtProjectGraphProjection['freshness'];
  diagnostics: readonly Diagnostic[];
  capabilities: Pick<DbtProjectGraphProjection['capabilities'], 'codeOnlyResourceCount'>;
}>;
type GraphQuery =
  | { status: 'pending' }
  | { status: 'error'; reason: WorkspaceFailureReason | undefined }
  | { status: 'success'; data: Analysis };

export type DbtProjectFileNotice = Readonly<{
  warning: boolean;
  label: string;
  diagnostics: readonly Diagnostic[];
}>;

export type DbtProjectFileState = Readonly<{
  routeState: CanvasRouteState;
  bootstrap: RouteBootstrapPresentation;
  center?: { kind: 'loading' | 'error'; title: string; message: string };
  notice?: DbtProjectFileNotice;
}>;

function describeAnalysis(analysis: Analysis, copy: CanvasViewCopy) {
  switch (analysis.freshness) {
    case 'unavailable':
    case 'invalid':
      return {
        warning: copy.dbtFileUnavailable,
        bootstrap: createFailedRouteBootstrapPresentation(copy.dbtFileUnavailable),
      };
    case 'stale-last-valid':
      return {
        warning: copy.dbtFileStale,
        bootstrap: createCompleteRouteBootstrapPresentation(copy.dbtFileStale),
      };
    case 'fresh':
      return {
        warning: undefined,
        bootstrap: createCompleteRouteBootstrapPresentation(copy.dbtFileReady),
      };
  }
}

function describeNotice(
  { capabilities, diagnostics }: Analysis,
  warning: string | undefined,
  copy: CanvasViewCopy
): DbtProjectFileNotice | undefined {
  const count = capabilities.codeOnlyResourceCount;
  const labels = [];
  if (warning) labels.push(warning);
  if (count > 0) labels.push(`${copy.dbtFileCodeOnly}: ${count}`);
  if (diagnostics.length > 0) {
    const title = labels.length ? copy.dbtFileDiagnosticCount : copy.dbtFileDiagnostics;
    labels.push(`${title}: ${diagnostics.length}`);
  }
  if (labels.length === 0) return undefined;
  return { warning: !!warning, label: labels.join(' · '), diagnostics };
}

export function resolveDbtProjectFileState(
  query: GraphQuery,
  hasNodes: boolean,
  copy: CanvasViewCopy
): DbtProjectFileState {
  if (query.status === 'pending') {
    return {
      routeState: 'loading_graph',
      bootstrap: createPendingRouteBootstrapPresentation(copy.dbtFileLoadingMessage),
      center: { kind: 'loading', title: copy.dbtFileLoading, message: copy.dbtFileLoadingMessage },
    };
  }
  if (query.status === 'error') {
    const message = workspaceFailureMessage(copy, copy.dbtFileErrorMessage, query.reason);
    return {
      routeState: 'error_graph',
      bootstrap: createErrorRouteBootstrapPresentation(message),
      center: { kind: 'error', title: copy.dbtFileError, message },
    };
  }

  const { warning, bootstrap } = describeAnalysis(query.data, copy);
  return {
    routeState: hasNodes ? 'ready' : 'empty',
    bootstrap,
    notice: describeNotice(query.data, warning, copy),
  };
}

const connectionDiagnosticCopies = {
  dbt_execution_connection_missing: 'dbtExecutionConnectionMissing',
  dbt_execution_connection_ambiguous: 'dbtExecutionConnectionAmbiguous',
  dbt_execution_connection_invalid: 'dbtExecutionConnectionInvalid',
  dbt_execution_connection_binding_invalid: 'dbtExecutionConnectionInvalid',
} as const;

type ConnectionProjection = Pick<DbtProjectGraphProjection, 'diagnostics' | 'executionTarget'>;

function isConnectionDiagnostic(code: string): code is keyof typeof connectionDiagnosticCopies {
  return Object.hasOwn(connectionDiagnosticCopies, code);
}

export function presentDbtExecutionConnectionReadiness(
  readiness: PlanRunReadinessReadModel,
  projection: ConnectionProjection | undefined,
  copy: CanvasViewCopy
): PlanRunReadinessReadModel {
  if (projection === undefined || !readiness.blockers.includes('capability_mismatch'))
    return readiness;
  const target = projection.executionTarget;
  if (target === undefined) return readiness;
  const code = projection.diagnostics.map(({ code }) => code).find(isConnectionDiagnostic);
  if (code === undefined) return readiness;
  const message = formatCanvasCopyTemplate(copy[connectionDiagnosticCopies[code]], {
    target: target.targetName,
    connection: target.connectionRef.connectionId,
  });
  return {
    ...readiness,
    summary: message,
    diagnostic: { blocker: 'capability_mismatch', message },
  };
}
