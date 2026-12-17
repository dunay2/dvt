/** Derive route readiness and visible status from the same dbt analysis snapshot. */
import type { DbtProjectGraphProjection } from '@dvt/contracts';

import {
  createCompleteRouteBootstrapPresentation,
  createErrorRouteBootstrapPresentation,
  createFailedRouteBootstrapPresentation,
  createPendingRouteBootstrapPresentation,
  type RouteBootstrapPresentation,
} from '../../bootstrap/routeBootstrapContract';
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
  | { status: 'error'; error: unknown }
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
    const message =
      query.error instanceof Error && query.error.message.trim()
        ? query.error.message
        : copy.dbtFileErrorMessage;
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
