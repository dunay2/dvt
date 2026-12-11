/** Render the resolved relations of a Model with the shared field disclosure. */
import { canvasNodeEmbeddedControlProps } from '../../components/canvas/canvasNodeInteractionBoundary';
import { GraphNodeColumnSection } from './GraphNodeColumnSection';
import type { GraphNodeInputResourceView } from './graphNodeColumnContracts';
import type { resolveGraphNodeCardCopy } from './graphNodeCardCopyTokens';
import styles from './GraphNodeColumnViews.module.css';

export function GraphNodeInputResources({
  resources,
  compaction,
  copy,
  onColumnLayoutChange,
}: GraphNodeInputResourceView & {
  copy: ReturnType<typeof resolveGraphNodeCardCopy>;
  onColumnLayoutChange?: () => void;
}) {
  if (resources.length === 0) return <p className={styles.empty}>{copy.noInputsLabel}</p>;
  return (
    <div data-slot="graph-node-input-resources" className={styles.resources}>
      {compaction && (
        <button
          type="button"
          data-slot="graph-node-compact-sources"
          {...canvasNodeEmbeddedControlProps}
          className={styles.compactSources}
          aria-pressed={compaction.active}
          onClick={compaction.toggle}
        >
          {copy.compactSourcesLabel}
        </button>
      )}
      {resources.map((resource) => (
        <GraphNodeColumnSection
          key={resource.id}
          resource={resource}
          columns={resource.columns}
          view="input"
          onColumnLayoutChange={onColumnLayoutChange}
        />
      ))}
    </div>
  );
}
