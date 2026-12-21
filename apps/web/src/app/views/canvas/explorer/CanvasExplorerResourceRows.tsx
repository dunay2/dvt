/** Render existing catalogue identities with independent activation and metadata disclosure. */
import { distinguishRelationLabels } from '../canvasRelationLabels';
import { Box, ChevronRight, Table2 } from 'lucide-react';
import { useId, type DragEvent } from 'react';
import { useCanvasNodeActivation } from '../../../components/canvas/useCanvasNodeActivation';
import type { CanvasExplorerCopy } from './CanvasExplorer.types';
import type { CanvasExplorerItem } from './canvasExplorerItems';
import styles from './CanvasExplorer.module.css';
import { ModelVersionButton } from '../modelVersions/ModelVersions';
import { CanvasExplorerRemoveEmptyModelAction } from './CanvasExplorerRemoveEmptyModelAction';

type RowControls = Readonly<{
  copy: CanvasExplorerCopy;
  disabled?: boolean;
  onSelect: (id: string) => void;
  onToggleDetails: (id: string) => void;
  onDragStart?: (id: string, event: DragEvent<HTMLButtonElement>) => void;
  onRemoveEmptyModel?: (id: string) => void;
}>;

function rowFacets(item: CanvasExplorerItem, copy: CanvasExplorerCopy, id: string) {
  const kind = item.resourceKind;
  const otherKind = kind === 'seed' || kind === 'snapshot';
  return [
    { label: otherKind ? copy[kind] : undefined, id: `${id}-kind`, className: styles.property },
    {
      label: item.definitionFormat === 'sql' ? copy.sql : undefined,
      id: `${id}-format`,
      className: styles.format,
    },
    {
      label: item.publicationState === 'draft' ? copy.draft : undefined,
      id: `${id}-draft`,
      title: copy.unpublishedDefinition,
      className: styles.property,
    },
  ].filter((facet) => facet.label != null);
}

function CanvasExplorerResourceCaption({
  item,
  facets,
}: Readonly<{ item: CanvasExplorerItem; facets: ReturnType<typeof rowFacets> }>): JSX.Element {
  const source = item.resourceKind === 'source';
  const Icon = source ? Table2 : Box;
  return (
    <>
      <span className={source ? styles.catalogSourceIcon : styles.catalogModelIcon}>
        <Icon aria-hidden="true" data-model-icon={source ? undefined : 'model'} />
      </span>
      <span className={styles.titleLine} data-slot="canvas-explorer-model-title">
        <span className={styles.name}>{item.label}</span>
        {facets.length === 0 ? null : (
          <span className={styles.facets}>
            {facets.map((facet) => (
              <span key={facet.id} id={facet.id} className={facet.className} title={facet.title}>
                {facet.label}
              </span>
            ))}
          </span>
        )}
      </span>
    </>
  );
}

function CanvasExplorerResourceButton({
  item,
  copy,
  disabled,
  onSelect,
  onDragStart,
}: Pick<RowControls, 'copy' | 'disabled' | 'onSelect' | 'onDragStart'> &
  Readonly<{ item: CanvasExplorerItem }>): JSX.Element {
  const id = useId();
  const unavailable = disabled || item.disabled;
  const activation = useCanvasNodeActivation(unavailable ? undefined : () => onSelect(item.id));
  const drag = !unavailable && item.draggable !== false ? onDragStart : undefined;
  const facets = rowFacets(item, copy, id);
  const descriptions = facets.map((facet) => facet.id).join(' ');
  const selected = item.selected === true;
  const label = [item.label, item.description?.trim()].filter(Boolean);
  return (
    <button
      type="button"
      className={styles.item}
      aria-pressed={selected}
      aria-label={label.join(' ')}
      aria-describedby={descriptions || undefined}
      title={label.join(' · ')}
      data-element-id={item.id}
      disabled={unavailable}
      onClick={activation.onClick}
      onDoubleClick={(event) => {
        event.stopPropagation();
        activation.onDoubleClick(event);
      }}
      draggable={drag != null}
      onDragStart={drag == null ? undefined : (event) => drag(item.id, event)}
    >
      <CanvasExplorerResourceCaption item={item} facets={facets} />
    </button>
  );
}

function CanvasExplorerResourceRow({
  item,
  expanded,
  onToggleDetails,
  onRemoveEmptyModel,
  ...button
}: RowControls & Readonly<{ item: CanvasExplorerItem; expanded: boolean }>): JSX.Element {
  const detailsId = useId();
  const details = item.details ?? [];
  const { copy, disabled } = button;
  return (
    <li data-slot="canvas-explorer-model-row" data-model-id={item.id} data-workbench-navigation="">
      <div className={styles.itemRow} data-selected={item.selected === true}>
        <CanvasExplorerResourceButton item={item} {...button} />
        {item.resourceKind === 'model' && !item.definitionIdentity && (
          <ModelVersionButton id={item.id} label={item.label} />
        )}
        <CanvasExplorerRemoveEmptyModelAction
          item={item}
          copy={copy}
          disabled={disabled}
          onRemove={onRemoveEmptyModel}
        />
        {details.length === 0 ? null : (
          <button
            type="button"
            className={styles.detailsToggle}
            data-slot="canvas-explorer-model-disclosure"
            data-model-id={item.id}
            aria-label={`${copy.details}: ${item.label}`}
            aria-expanded={expanded}
            aria-controls={detailsId}
            onClick={() => onToggleDetails(item.id)}
          >
            <ChevronRight aria-hidden="true" />
          </button>
        )}
      </div>
      {details.length === 0 ? null : (
        <dl id={detailsId} className={styles.details} hidden={!expanded}>
          {details.map((detail) => (
            <div key={`${detail.label}:${detail.value}`}>
              <dt>{copy[detail.label]}</dt>
              <dd>{detail.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  );
}

export function CanvasExplorerResourceRows({
  items,
  expandedIds,
  ...controls
}: RowControls &
  Readonly<{
    items: readonly CanvasExplorerItem[];
    expandedIds: ReadonlySet<string>;
  }>): JSX.Element {
  return (
    <ul className={styles.list}>
      {distinguishRelationLabels(items, (item) => item.id).map((item) => (
        <CanvasExplorerResourceRow
          key={item.id}
          item={item}
          expanded={expandedIds.has(item.id)}
          {...controls}
        />
      ))}
    </ul>
  );
}
