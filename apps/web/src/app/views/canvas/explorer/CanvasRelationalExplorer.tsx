/** Project navigation remains independent of the model's occurrence editor. */
import type { ReactNode } from 'react';
import { FlowViewExplorer } from '../flowViews/FlowViewExplorer';
import { ProjectFlowExplorer, useMatchingFlows } from './ProjectFlowExplorer';
import { ExplorerResources } from './ExplorerResources';
import { CanvasExplorer } from './CanvasExplorer';
import { useCanvasModelBrowserPresentation } from '../CanvasModelBrowser';
import { CanvasExplorerSearch, CanvasExplorerSection } from './CanvasExplorerCatalog.templates';
import { CanvasExplorerResourceRows } from './CanvasExplorerResourceRows';
import { CanvasWarehouseConnections } from './CanvasWarehouseConnections';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import { resolveCanvasExplorerCopy } from './canvasExplorerCopy';
import { useCanvasExplorerCatalogPresentation } from './useCanvasExplorerCatalogPresentation';
import { canvasExplorerSearchText, normalizeCatalogueQuery } from './canvasExplorerSearch';
import styles from './CanvasExplorer.module.css';

function CanvasRelationalExplorerModels({
  browser,
  copy,
}: Readonly<{
  browser: NonNullable<ReturnType<typeof useCanvasModelBrowserPresentation>>;
  copy: ReturnType<typeof resolveCanvasExplorerCopy>;
}>): JSX.Element | null {
  const { models, cataloguePresentation: presentation, onSelect } = browser;
  if (!models?.length) return null;
  const search = normalizeCatalogueQuery(presentation.query);
  const matching = models.filter((item) => canvasExplorerSearchText(item, copy).includes(search));
  return (
    <CanvasExplorerSection
      title={copy.models}
      count={matching.length}
      slot="canvas-explorer-models"
      open={presentation.open}
      onOpenChange={presentation.onOpenChange}
    >
      <CanvasExplorerResourceRows
        items={matching}
        copy={copy}
        expandedIds={presentation.expandedIds}
        onToggleDetails={presentation.onToggleDetails}
        onSelect={(nodeId) => {
          void onSelect({ kind: 'canonical-node', nodeId });
        }}
      />
      {matching.length === 0 && <p className={styles.empty}>{copy.noMatches}</p>}
    </CanvasExplorerSection>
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
            {browser != null && (
              <CanvasRelationalExplorerModels browser={browser} copy={explorerCopy} />
            )}
            <FlowViewExplorer query={normalizeCatalogueQuery(presentation.query)} />
          </ExplorerResources>
        </div>
      }
    >
      {children}
    </CanvasExplorer>
  );
}
