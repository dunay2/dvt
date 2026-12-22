/**
 * Owned concern: expose the existing Model input catalogue and guarded occurrence actions.
 * @baseline GH-3747: Elements generates instances rather than listing placed cards.
 * @decision Keep one catalogue under Elements and respect pending forms.
 * @consequence One occurrence rail owns identity and admission without duplicate controls.
 * @version 1.0.0
 */
import { useState, type ReactNode } from 'react';
import type { useCanvasRelationalTreeWorkbenchModel } from '../useCanvasRelationalTreeWorkbenchModel';
import type { CanvasRelationalTreeWorkbenchCopy } from '../canvasRelationalTreeWorkbench.types';
import { CanvasRelationalTreeSourceCatalogue } from '../CanvasRelationalTreeSourceCatalogue';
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

type Props = Readonly<{
  model: ReturnType<typeof useCanvasRelationalTreeWorkbenchModel>;
  copy: CanvasRelationalTreeWorkbenchCopy;
  pending: boolean;
  children: ReactNode;
}>;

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

export function CanvasRelationalExplorer({ model, copy, pending, children }: Props): JSX.Element {
  const browser = useCanvasModelBrowserPresentation();
  const localPresentation = useCanvasExplorerCatalogPresentation();
  const presentation = browser?.cataloguePresentation ?? localPresentation;
  const flows = useMatchingFlows(presentation.query);
  const [inputsOpen, setInputsOpen] = useState(true);
  const language = useApplicationLanguageStore((state) => state.language);
  const explorerCopy = resolveCanvasExplorerCopy(language);
  const editable = model.authoringAvailable && !pending;
  const catalogue = (
    <CanvasRelationalTreeSourceCatalogue
      items={model.catalogue}
      query={presentation.query}
      copy={copy}
      draggable={editable}
      onSelect={(item) => {
        if (!pending) model.selectCatalogueItem(item);
      }}
      occurrences={editable ? model.session.occurrences : undefined}
    />
  );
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
            <CanvasExplorerSection
              title={explorerCopy.modelInputs}
              slot="canvas-model-inputs"
              open={inputsOpen}
              onOpenChange={setInputsOpen}
            >
              {catalogue}
            </CanvasExplorerSection>
            {browser != null && (
              <CanvasRelationalExplorerModels browser={browser} copy={explorerCopy} />
            )}
          </ExplorerResources>
        </div>
      }
    >
      {children}
    </CanvasExplorer>
  );
}
