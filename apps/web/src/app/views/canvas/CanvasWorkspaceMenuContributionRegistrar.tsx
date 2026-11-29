/** Publish the current Canvas commands to the shell for the lifetime of their owner. */
import { useEffect, useMemo, useRef } from 'react';
import {
  useCanvasWorkspaceMenuContributionStore,
  type CanvasWorkspaceMenuContribution,
} from './canvasWorkspaceMenuContributionStore';
import { projectWorkspaceMenuContribution } from './canvasWorkspaceMenuContributionProjection';

export function CanvasWorkspaceMenuContributionRegistrar(
  props: CanvasWorkspaceMenuContribution
): null {
  const registerCanvasWorkspaceMenuContribution = useCanvasWorkspaceMenuContributionStore(
    (state) => state.registerCanvasWorkspaceMenuContribution
  );
  const clearCanvasWorkspaceMenuContribution = useCanvasWorkspaceMenuContributionStore(
    (state) => state.clearCanvasWorkspaceMenuContribution
  );
  const latestPropsRef = useRef(props);
  latestPropsRef.current = props;
  const activeCanvas = props.activeCanvas;
  const hasExportProjectSnapshotCommand = props.onExportProjectSnapshot != null;
  const hasImportProjectSnapshotCommand = props.onImportProjectSnapshotFile != null;
  const hasOpenProjectCodeCommand = props.onOpenProjectCode != null;
  const hasSelectCanvasCommand = props.onSelectCanvas != null;
  const hasCodeTab = props.codeTab != null;
  const hasCloseCodeCommand = props.codeTab?.onClose != null;
  const contribution = useMemo<CanvasWorkspaceMenuContribution>(
    () => projectWorkspaceMenuContribution(latestPropsRef),
    [
      activeCanvas?.defaultPermission,
      activeCanvas?.environmentId,
      activeCanvas?.id,
      activeCanvas?.kind,
      activeCanvas?.title,
      props.canExportProjectSnapshot,
      props.canvasDocuments,
      props.documentScope,
      props.onAddCanvas,
      hasSelectCanvasCommand,
      props.canImportProjectSnapshot,
      props.canOpenProjectCode,
      hasExportProjectSnapshotCommand,
      hasImportProjectSnapshotCommand,
      hasOpenProjectCodeCommand,
      hasCodeTab,
      hasCloseCodeCommand,
      props.codeTab?.active,
    ]
  );

  useEffect(() => {
    registerCanvasWorkspaceMenuContribution(contribution);
    return () => {
      clearCanvasWorkspaceMenuContribution(contribution);
    };
  }, [clearCanvasWorkspaceMenuContribution, contribution, registerCanvasWorkspaceMenuContribution]);

  return null;
}
