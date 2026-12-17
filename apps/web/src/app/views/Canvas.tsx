/**
 * Owned concern: route composition for the governed Canvas shell.
 */
import { ReactFlowProvider, useReactFlow, type Edge, type Node } from '@xyflow/react';
import { useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import type { DbtProjectImportResult, DbtProjectSourceTableDeclaration } from '@dvt/contracts';

import { PendingDestinations } from '../components/canvas/PendingDestination';
import { InspectorDestinations } from './canvas/useInspectorDestination';
import { useCanvasDestinationRecovery } from './canvas/useCanvasDestinationRecovery';
import { SourceBindingProvider } from './canvas/rebind/SourceBindingProvider';
import CanvasModalHost from './canvas/CanvasModalHost';
import CanvasShell from './canvas/CanvasShell';
import { CanvasInvalidAuthorityState } from './canvas/CanvasInvalidAuthorityState';
import type { CanvasModalHostProps } from './canvas/canvasModalHost.types';
import { buildCanvasModalHostProps } from './canvas/canvasModalHostPropsBuilder';
import { deriveCanvasRouteViewState } from './canvas/canvasRouteViewState';
import {
  buildCanvasShellProps,
  useCanvasShellCanvasCommands,
} from './canvas/canvasShellPropsBuilder';
import {
  buildDbtProjectFileCanvasPath,
  resolveCanvasRouteAuthority,
} from './canvas/canvasRouteAuthority';
import { useCanvasRoutePresentationSync } from './canvas/useCanvasRoutePresentationSync';
import { useCanvasController } from './canvas/useCanvasController';
import {
  useCanvasTransformDataSampleQueryPort,
  useWarehouseSourceDataSampleQueryPort,
} from '../services/AppServicesContext';
import type { DbtProjectFilesAuthorityBinding } from '../ports/dbtProjectGraph';
import type { CanvasShellProps } from './canvas/canvasShell.types';
import {
  resolveDbtSourceImportContinuation,
  useCanvasDbtSourceImportContinuationStore,
} from './canvas/canvasDbtSourceImportContinuationStore';
import { useDbtProjectFilesAuthoritySurface } from './canvas/useDbtProjectFilesAuthoritySurface';
import { useRunSnapshotQuery } from '../queries/runsQueries';

function CanvasRouteSurface({
  shellProps,
  modalHostProps,
}: Readonly<{
  shellProps: CanvasShellProps;
  modalHostProps: CanvasModalHostProps;
}>): JSX.Element {
  return (
    <>
      <CanvasShell {...shellProps} />
      <CanvasModalHost {...modalHostProps} />
    </>
  );
}

function GraphDraftAuthorityContent({
  onDbtProjectImported,
  referencedRunId,
}: Readonly<{
  onDbtProjectImported: NonNullable<CanvasShellProps['onDbtProjectImported']>;
  referencedRunId?: string;
}>): JSX.Element {
  const reactFlow = useReactFlow<Node, Edge>();
  const warehouseSourceDataSampleQuery = useWarehouseSourceDataSampleQueryPort();
  const canvasTransformDataSampleQuery = useCanvasTransformDataSampleQueryPort();
  const { controller, journal, notice } = useCanvasDestinationRecovery(useCanvasController());
  const effectiveRunId = referencedRunId ?? controller.activeRunId ?? undefined;
  const runSnapshotQuery = useRunSnapshotQuery(controller.workspaceLayoutKey, effectiveRunId);
  const routeViewState = deriveCanvasRouteViewState(controller);
  const { presentationState } = routeViewState;

  useCanvasRoutePresentationSync(presentationState);
  const canvasCommands = useCanvasShellCanvasCommands({ controller, routeViewState });

  const shellProps: CanvasShellProps = {
    ...buildCanvasShellProps(
      {
        controller,
        routeViewState,
      },
      canvasCommands
    ),
    warehouseSourceDataSampleQuery,
    canvasTransformDataSampleQuery,
    runSnapshot: runSnapshotQuery.data ?? null,
    canvasContextScreenToFlowPosition: (screenPosition) =>
      reactFlow.screenToFlowPosition(screenPosition),
    onDbtProjectImported,
  };

  return (
    <InspectorDestinations.Provider value={journal}>
      <PendingDestinations.Provider value={notice}>
        <SourceBindingProvider state={controller}>
          <CanvasRouteSurface
            shellProps={shellProps}
            modalHostProps={buildCanvasModalHostProps(controller)}
          />
        </SourceBindingProvider>
      </PendingDestinations.Provider>
    </InspectorDestinations.Provider>
  );
}

function DbtProjectFilesAuthorityContent({
  authorityBinding,
  onDbtProjectImported,
  sourceImportInitialSelection,
  onSourceImportInitialSelectionConsumed,
}: Readonly<{
  authorityBinding: DbtProjectFilesAuthorityBinding;
  onDbtProjectImported: NonNullable<CanvasShellProps['onDbtProjectImported']>;
  sourceImportInitialSelection?: CanvasShellProps['sourceImportInitialSelection'];
  onSourceImportInitialSelectionConsumed?: CanvasShellProps['onSourceImportInitialSelectionConsumed'];
}>): JSX.Element {
  const reactFlow = useReactFlow<Node, Edge>();
  const surface = useDbtProjectFilesAuthoritySurface({
    authorityBinding,
    onDbtProjectImported,
    screenToFlowPosition: (screenPosition) => reactFlow.screenToFlowPosition(screenPosition),
    sourceImportInitialSelection,
    onSourceImportInitialSelectionConsumed,
  });

  return <CanvasRouteSurface {...surface} />;
}

function CanvasContent(): JSX.Element {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const pendingSourceImport = useCanvasDbtSourceImportContinuationStore((state) => state.pending);
  const enqueueSourceImport = useCanvasDbtSourceImportContinuationStore((state) => state.enqueue);
  const consumeSourceImport = useCanvasDbtSourceImportContinuationStore((state) => state.consume);
  const authorityResolution = useMemo(
    () => resolveCanvasRouteAuthority(searchParams),
    [searchParams]
  );
  const onDbtProjectImported = useCallback(
    (
      result: DbtProjectImportResult,
      sourceTableDeclarations: readonly DbtProjectSourceTableDeclaration[]
    ) => {
      if (result.authorityBinding.authority.kind === 'dbt-project-files') {
        enqueueSourceImport(
          {
            ...result.authorityBinding,
            authority: result.authorityBinding.authority,
          },
          sourceTableDeclarations
        );
      }
      void navigate(buildDbtProjectFileCanvasPath(result.authorityBinding));
    },
    [enqueueSourceImport, navigate]
  );
  const referencedRunId = searchParams.get('runId')?.trim() || undefined;

  switch (authorityResolution.kind) {
    case 'graph-draft':
      return (
        <GraphDraftAuthorityContent
          onDbtProjectImported={onDbtProjectImported}
          referencedRunId={referencedRunId}
        />
      );
    case 'dbt-project-files': {
      const sourceImportInitialSelection = resolveDbtSourceImportContinuation(
        pendingSourceImport,
        authorityResolution.binding
      );
      return (
        <DbtProjectFilesAuthorityContent
          authorityBinding={authorityResolution.binding}
          onDbtProjectImported={onDbtProjectImported}
          sourceImportInitialSelection={sourceImportInitialSelection}
          onSourceImportInitialSelectionConsumed={() =>
            consumeSourceImport(authorityResolution.binding)
          }
        />
      );
    }
    case 'invalid':
      return <CanvasInvalidAuthorityState message={authorityResolution.message} />;
  }
}

export default function Canvas(): JSX.Element {
  return (
    <ReactFlowProvider>
      <CanvasContent />
    </ReactFlowProvider>
  );
}
