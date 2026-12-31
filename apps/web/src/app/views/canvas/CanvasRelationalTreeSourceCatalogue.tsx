/**
 * Owned concern: filter the Model input catalogue and compose existing occurrence actions.
 * @baseline GH-3824: disclosure and input search belong to the inspector.
 * @decision Keep source selection semantics in the supplied application ports.
 * @consequence Presentation no longer owns a second collapse path.
 * @version 1.0.0
 */
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import type {
  CanvasRelationalTreeCatalogueItem,
  CanvasRelationalTreeWorkbenchCopy,
} from './canvasRelationalTreeWorkbench.types';
import type { createSourceOccurrenceActions } from './relational-source-occurrence/sourceOccurrenceActions';
import { CanvasRelationalSourceCatalogueTemplate } from './CanvasRelationalTreeSourceCatalogue.templates';
import { catalogueIdentifierText, normalizeCatalogueQuery } from './explorer/canvasExplorerSearch';

export function CanvasRelationalTreeSourceCatalogue({
  items,
  instances,
  query,
  copy,
  draggable = false,
  onSelect,
  occurrences,
}: Readonly<{
  items: readonly CanvasRelationalTreeCatalogueItem[];
  query: string;
  instances: ReadonlyMap<string, readonly string[]>;
  copy: CanvasRelationalTreeWorkbenchCopy;
  draggable?: boolean;
  onSelect: (item: CanvasRelationalTreeCatalogueItem) => void;
  occurrences?: Readonly<{
    rejection: ReturnType<typeof createSourceOccurrenceActions>['rejection'];
    add: (id: string) => void;
  }>;
}>): JSX.Element {
  const editorCopy = resolveCanvasSemanticEditorCopy(
    useApplicationLanguageStore((state) => state.language)
  );
  const search = normalizeCatalogueQuery(query);
  const visibleItems = items.filter(
    (item) => !search || catalogueIdentifierText(item.label).includes(search)
  );
  return (
    <CanvasRelationalSourceCatalogueTemplate
      items={visibleItems}
      instances={instances}
      copy={copy}
      editorCopy={editorCopy}
      draggable={draggable}
      onSelect={onSelect}
      occurrences={occurrences}
    />
  );
}
