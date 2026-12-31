/** Scope the Flow tree and the editor tabs to the active project contribution. */
import type { ReactNode } from 'react';
import { ProjectFlows, useProjectFlowSession } from './useCanvasDocumentTabs';
import { useCanvasWorkspaceMenuContributionStore } from './canvasWorkspaceMenuContributionStore';
import { canvasViewCopy } from './copy';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { CanvasWorkspaceModelTabs } from './CanvasWorkspaceModelTabs';
import styles from './CanvasWorkspaceMenuControls.module.css';
import { projectCanvasWorkspaceTopBar } from './canvasWorkspaceTopBarReadModel';

function useDocumentIdentity() {
  const modelTab = useCanvasWorkspaceMenuContributionStore((state) => state.modelTab);
  const modelTabList = useCanvasWorkspaceMenuContributionStore((state) => state.modelTabList);
  const modelBrowser = useCanvasWorkspaceMenuContributionStore((state) => state.modelBrowser);
  const contribution = useCanvasWorkspaceMenuContributionStore((state) => state.contribution);
  const activeCanvas = contribution?.activeCanvas ?? null;
  const codeTab = contribution?.codeTab;
  useApplicationLanguageStore((state) => state.language);

  const identity = projectCanvasWorkspaceTopBar({
    activeCanvas,
    modelTab,
    modelTabList,
    modelBrowser,
  });
  return { contribution, identity, codeTab };
}

/** The tree and the strip share one in-flight selection, including its scope guard. */
export function ProjectFlowNavigation({
  foreground,
  children,
}: Readonly<{ foreground: boolean; children: ReactNode }>) {
  const { contribution, identity, codeTab } = useDocumentIdentity();
  const navigation = {
    activeId: identity.canvasId,
    canvasDocuments: contribution?.canvasDocuments,
    onSelectCanvas: contribution?.onSelectCanvas,
  };
  const show =
    identity.onShowCanvas ??
    (() => {
      codeTab?.onCanvas();
      identity.tab?.onCanvas();
    });
  const session = useProjectFlowSession(navigation, show, foreground);
  return <ProjectFlows.Provider value={session}>{children}</ProjectFlows.Provider>;
}

export function CanvasWorkspaceTopBarIdentity({
  modelEntryPending = false,
}: Readonly<{ modelEntryPending?: boolean }>): JSX.Element | null {
  const { contribution, identity, codeTab } = useDocumentIdentity();
  if (!contribution) return null;
  if (contribution.activeCanvas == null && codeTab == null) return null;

  return (
    <div
      data-slot="shell-active-canvas-identity"
      data-canvas-id={identity.canvasId}
      data-kind={identity.canvasKind}
      className={styles.identity}
      aria-label={canvasViewCopy.workspaceActiveCanvasLabelTemplate.replace(
        '{title}',
        identity.canvasTitle
      )}
    >
      <CanvasWorkspaceModelTabs
        key={contribution.documentScope}
        documentNavigation={{
          activeId: identity.canvasId,
          modelEntryPending,
          canvasDocuments: contribution.canvasDocuments,
          onSelectCanvas: contribution.onSelectCanvas,
        }}
        canvasTitle={identity.canvasTitle}
        tab={identity.tab}
        modelTabs={identity.modelTabs}
        codeTab={codeTab}
        onShowCanvas={identity.onShowCanvas}
      />
    </div>
  );
}
