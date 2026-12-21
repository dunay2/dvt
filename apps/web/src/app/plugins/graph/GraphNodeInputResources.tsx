/** Render the resolved relations of a Model with the shared field disclosure. */
import { useHighlightedRelationship } from '../../components/inspector/InspectorRelationshipHighlight';
import { canvasNodeEmbeddedControlProps } from '../../components/canvas/canvasNodeInteractionBoundary';
import { GraphNodeColumnSection } from './GraphNodeColumnSection';
import type { GraphNodeInputResourceView } from './graphNodeColumnContracts';
import { Info, GitFork } from 'lucide-react';
import { useApplicationLanguageStore } from '../../stores/applicationLanguageStore';
import type { GroupedSource } from './graphNodeColumnContracts';
import { resolveGraphNodeCardCopy } from './graphNodeCardCopyTokens';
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

export function GraphNodeGroupedSources({
  sources,
}: Readonly<{ sources?: readonly GroupedSource[] }>) {
  const language = useApplicationLanguageStore((s) => s.language);
  const link = useHighlightedRelationship();
  if (!sources) return null;
  const copy = resolveGraphNodeCardCopy(language);
  return (
    <ul
      data-slot="graph-node-grouped-sources"
      aria-label={copy.inputLabel}
      className={styles.resources}
    >
      {sources.map((source) => (
        <li
          key={source.id}
          className={`nodrag nopan nowheel data-[lineage-active=true]:bg-(--surface-selected) data-[lineage-active=true]:ring-2 data-[lineage-active=true]:ring-inset data-[lineage-active=true]:ring-(--focus-ring) ${styles.sourceInstance}`}
          data-lineage-active={
            (link?.source === source.sourceId && link.target === source.modelId) || undefined
          }
          data-input-id={source.id}
          data-source-id={source.sourceId}
          data-model-id={source.modelId}
        >
          <GraphNodeColumnSection resource={source} columns={source.columns} view="input" />
          <SourceDetails source={source} copy={copy} />
        </li>
      ))}
    </ul>
  );
}

function SourceDetails({
  source,
  copy,
}: Readonly<{ source: GroupedSource; copy: ReturnType<typeof resolveGraphNodeCardCopy> }>) {
  const shared = source.consumers > 1;
  const label = shared
    ? copy.sharedSourceTemplate
        .replace('{name}', source.label)
        .replace('{count}', String(source.consumers))
    : copy.sourceIdentityAriaLabelTemplate.replace('{table}', source.label);
  return (
    <button
      type="button"
      {...canvasNodeEmbeddedControlProps}
      className={`nodrag nopan ${styles.sourceDetails}`}
      title={label}
      aria-label={label}
      disabled={!source.inspect}
      onClick={(event) => {
        event.stopPropagation();
        source.inspect?.();
      }}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      {shared ? (
        <>
          <GitFork aria-hidden="true" />
          {source.consumers}
        </>
      ) : (
        <Info aria-hidden="true" />
      )}
    </button>
  );
}
