/** Present the current workspace documents in the shell's top bar. */
import { useCanvasWorkspaceMenuContributionStore } from './canvasWorkspaceMenuContributionStore';
import { canvasViewCopy } from './copy';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { CanvasWorkspaceModelTabs } from './CanvasWorkspaceModelTabs';
import { CanvasCreateDocumentControl } from './CanvasCreateDocumentControl';
import styles from './CanvasWorkspaceMenuControls.module.css';
import { projectCanvasWorkspaceTopBar } from './canvasWorkspaceTopBarReadModel';

export function CanvasWorkspaceTopBarIdentity({
  modelEntryPending = false,
}: Readonly<{ modelEntryPending?: boolean }>): JSX.Element | null {
  const modelTab = useCanvasWorkspaceMenuContributionStore((state) => state.modelTab);
  const modelTabList = useCanvasWorkspaceMenuContributionStore((state) => state.modelTabList);
  const modelBrowser = useCanvasWorkspaceMenuContributionStore((state) => state.modelBrowser);
  const contribution = useCanvasWorkspaceMenuContributionStore((state) => state.contribution);
  const activeCanvas = contribution?.activeCanvas ?? null;
  const codeTab = contribution?.codeTab;
  useApplicationLanguageStore((state) => state.language);

  if (!contribution) return null;
  if (activeCanvas == null && codeTab == null) return null;

  const identity = projectCanvasWorkspaceTopBar({
    activeCanvas,
    modelTab,
    modelTabList,
    modelBrowser,
  });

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
      {activeCanvas != null && (
        <CanvasCreateDocumentControl
          key={JSON.stringify([contribution.documentScope, activeCanvas.id])}
        />
      )}
    </div>
  );
}
