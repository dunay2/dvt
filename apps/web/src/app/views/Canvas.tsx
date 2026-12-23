/**
 * Owned concern: route composition for the governed Canvas shell.
 */
import { ReactFlowProvider } from '@xyflow/react';
import {
  CanvasViewportProjection,
  useCanvasViewportProjection,
} from './canvas/CanvasViewportProjection';
import { useCallback, useMemo, useRef } from 'react';
import {
  CanvasPlacementIntent,
  type CanvasPlacementReceiver,
} from './canvas/canvasPlacementIntent';
import { useNavigate, useSearchParams } from 'react-router';
import type { DbtProjectImportResult, DbtProjectSourceTableDeclaration } from '@dvt/contracts';

import { useWorkbenchScope } from '../components/shell/useWorkbenchScope';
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
import { useCanvasDbtSourceImportContinuationStore } from './canvas/canvasDbtSourceImportContinuationStore';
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
  const { screenToFlowPosition } = useCanvasViewportProjection();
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
    canvasContextScreenToFlowPosition: screenToFlowPosition,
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
}: Readonly<{
  authorityBinding: DbtProjectFilesAuthorityBinding;
  onDbtProjectImported: NonNullable<CanvasShellProps['onDbtProjectImported']>;
}>): JSX.Element {
  const { screenToFlowPosition } = useCanvasViewportProjection();
  const surface = useDbtProjectFilesAuthoritySurface({
    authorityBinding,
    onDbtProjectImported,
    screenToFlowPosition,
  });

  return <CanvasRouteSurface {...surface} />;
}

function CanvasContent(): JSX.Element {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { instanceKey } = useWorkbenchScope();
  const enqueueSourceImport = useCanvasDbtSourceImportContinuationStore((state) => state.enqueue);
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
          instanceKey,
          {
            ...result.authorityBinding,
            authority: result.authorityBinding.authority,
          },
          sourceTableDeclarations
        );
      }
      void navigate(buildDbtProjectFileCanvasPath(result.authorityBinding));
    },
    [instanceKey, enqueueSourceImport, navigate]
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
    case 'dbt-project-files':
      return (
        <DbtProjectFilesAuthorityContent
          authorityBinding={authorityResolution.binding}
          onDbtProjectImported={onDbtProjectImported}
        />
      );
    case 'invalid':
      return <CanvasInvalidAuthorityState message={authorityResolution.message} />;
  }
}

export default function Canvas(): JSX.Element {
  const placement = useRef<CanvasPlacementReceiver | null>(null);
  return (
    <ReactFlowProvider>
      <CanvasPlacementIntent.Provider value={placement}>
        <CanvasViewportProjection>
          <CanvasContent />
        </CanvasViewportProjection>
      </CanvasPlacementIntent.Provider>
    </ReactFlowProvider>
  );
}
