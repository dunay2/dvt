/** Owned concern: passive source catalogue markup; reuse existing source and occurrence controls. */
import type { ComponentProps } from 'react';
import type { CanvasRelationalTreeSourceCatalogue } from './CanvasRelationalTreeSourceCatalogue';
import type { resolveCanvasSemanticEditorCopy } from './canvasSemanticEditorCopy';
import { CanvasRelationalTreeSourceCard } from './CanvasRelationalTreeSourceCard';
import { SourceOccurrenceAction } from './relational-source-occurrence/SourceOccurrenceAction';
import styles from './explorer/CanvasExplorer.module.css';

type Props = Omit<ComponentProps<typeof CanvasRelationalTreeSourceCatalogue>, 'query'> &
  Readonly<{ editorCopy: ReturnType<typeof resolveCanvasSemanticEditorCopy> }>;

export function CanvasRelationalSourceCatalogueTemplate({
  items,
  instances,
  copy,
  editorCopy,
  draggable,
  onSelect,
  occurrences,
}: Props): JSX.Element {
  return (
    <div data-slot="canvas-relational-tree-sources">
      <ul className={styles.list} data-slot="canvas-relational-tree-source-list">
        {items.map((item) => (
          <li key={item.key} className={styles.actionRow}>
            <CanvasRelationalTreeSourceCard
              item={item}
              count={instances.get(item.sourceNodeId ?? '')?.length ?? 0}
              copy={copy}
              draggable={draggable === true}
              onSelect={onSelect}
            />
            {occurrences == null || item.sourceNodeId == null ? null : (
              <SourceOccurrenceAction
                label={item.label}
                rejection={occurrences.rejection(item.sourceNodeId)}
                onAdd={() => occurrences.add(item.sourceNodeId!)}
              />
            )}
          </li>
        ))}
      </ul>
      {items.length === 0 ? <p className={styles.empty}>{editorCopy.noMatches}</p> : null}
    </div>
  );
}
