/** Project navigation remains independent of the model's occurrence editor. */
import type { ReactNode } from 'react';
import { ProjectFlowExplorer, useMatchingFlows } from './ProjectFlowExplorer';
import { ExplorerResources } from './ExplorerResources';
import { CanvasExplorer } from './CanvasExplorer';
import { useCanvasModelBrowserPresentation } from '../CanvasModelBrowser';
import {
  CanvasExplorerSearch,
  CanvasExplorerSection,
  CanvasExplorerSources,
} from './CanvasExplorerCatalog.templates';
import { CanvasExplorerResourceRows } from './CanvasExplorerResourceRows';
import { CanvasWarehouseConnections } from './CanvasWarehouseConnections';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import { resolveCanvasExplorerCopy } from './canvasExplorerCopy';
import {
  useCanvasExplorerCatalogPresentation,
  useCatalogueMatches,
} from './useCanvasExplorerCatalogPresentation';
import styles from './CanvasExplorer.module.css';

function CanvasRelationalCatalogue({
  browser,
  copy,
}: Readonly<{
  browser: NonNullable<ReturnType<typeof useCanvasModelBrowserPresentation>>;
  copy: ReturnType<typeof resolveCanvasExplorerCopy>;
}>): JSX.Element | null {
  const { explorerItems, cataloguePresentation: presentation, onSelect } = browser;
  const { models, sources, hasSources, inline } = useCatalogueMatches(
    explorerItems ?? [],
    presentation,
    copy
  );
  return (
    <>
      {hasSources && (
        <CanvasExplorerSources
          sources={sources}
          presentation={presentation}
          countKnown
          inline={inline}
          copy={copy}
          onSelect={(nodeId) => {
            void onSelect({ kind: 'canonical-node', nodeId }, 'overview');
          }}
        />
      )}
      <ExplorerResources>
        <CanvasExplorerSection
          title={copy.models}
          count={models.length}
          slot="canvas-explorer-models"
          open={presentation.open}
          onOpenChange={presentation.onOpenChange}
        >
          <CanvasExplorerResourceRows
            items={models}
            copy={copy}
            expandedIds={presentation.expandedIds}
            onToggleDetails={presentation.onToggleDetails}
            onSelect={(nodeId) => {
              void onSelect({ kind: 'canonical-node', nodeId });
            }}
          />
          {models.length === 0 && <p className={styles.empty}>{copy.noMatches}</p>}
        </CanvasExplorerSection>
      </ExplorerResources>
    </>
  );
}

export function CanvasRelationalExplorer({
  children,
}: Readonly<{ children: ReactNode }>): JSX.Element {
  const browser = useCanvasModelBrowserPresentation();
  const localPresentation = useCanvasExplorerCatalogPresentation();
  const presentation = browser?.cataloguePresentation ?? localPresentation;
  const flows = useMatchingFlows(presentation.query);
  const language = useApplicationLanguageStore((state) => state.language);
  const explorerCopy = resolveCanvasExplorerCopy(language);
  return (
    <CanvasExplorer
      explorerScope={browser?.scopeKey}
      heading={{ label: explorerCopy.explorerTitle, contextLabel: explorerCopy.project }}
      elements={
        <div className={styles.listPanel}>
          {browser == null ? null : (
            <CanvasWarehouseConnections onManage={browser.onManageConnections} />
          )}
          <ExplorerResources>
            <CanvasExplorerSearch
              label={explorerCopy.search}
              clearLabel={explorerCopy.clearFilter}
              value={presentation.query}
              onChange={presentation.onQuery}
            />
            <ProjectFlowExplorer title={explorerCopy.flows} entries={flows} />
          </ExplorerResources>
          {browser != null && <CanvasRelationalCatalogue browser={browser} copy={explorerCopy} />}
        </div>
      }
    >
      {children}
    </CanvasExplorer>
  );
}
