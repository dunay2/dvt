/**
 * Owned concern: render the project catalogue search and section disclosure.
 * Reason: catalogue rows and metadata disclosure evolve independently of retained docking.
 * Corner invariant: disclosure never selects or places a model; click inspection and drag retain their owners.
 */
import { Search, Plus, ChevronDown } from 'lucide-react';
import { useId, type DragEvent, type JSX, type ReactNode } from 'react';
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from '../../../components/ui/collapsible';
import type { CanvasExplorerCatalogPresentation, CanvasExplorerCopy } from './CanvasExplorer.types';
import type { CanvasExplorerItem } from './canvasExplorerItems';
import styles from './CanvasExplorer.module.css';
import { CanvasExplorerModelStatus } from './CanvasExplorerModelStatus';
import { CanvasExplorerResourceRows } from './CanvasExplorerResourceRows';

/** Shared disclosure structure for Explorer sections. */
export function CanvasExplorerSection({
  title,
  count,
  countSlot,
  slot,
  open,
  onOpenChange,
  action,
  busy,
  children,
}: Readonly<{
  title: string;
  count?: number;
  countSlot?: string;
  slot: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  action?: ReactNode;
  busy?: boolean;
  children: ReactNode;
}>): JSX.Element {
  const id = useId();
  return (
    <section className={styles.catalogSection} data-slot={slot} aria-label={title} aria-busy={busy}>
      <Collapsible open={open} onOpenChange={onOpenChange}>
        <div className={styles.categoryHeader}>
          <h4 className={styles.categoryHeading} aria-label={title}>
            <CollapsibleTrigger
              className={styles.sectionToggle}
              aria-label={title}
              aria-controls={id}
            >
              <ChevronDown aria-hidden="true" />
              <span>{title}</span>
              {count == null ? null : (
                <span className={styles.count} data-slot={countSlot}>
                  {count}
                </span>
              )}
            </CollapsibleTrigger>
          </h4>
          {action}
        </div>
        <CollapsibleContent id={id} className={styles.sectionContent} forceMount hidden={!open}>
          {children}
        </CollapsibleContent>
      </Collapsible>
    </section>
  );
}

export function CanvasExplorerSearch({
  label,
  value,
  onChange,
}: Readonly<{ label: string; value: string; onChange: (value: string) => void }>): JSX.Element {
  return (
    <label className={styles.search}>
      <Search aria-hidden="true" />
      <input
        type="search"
        data-slot="canvas-explorer-catalogue-search"
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        aria-label={label}
        placeholder={label}
      />
    </label>
  );
}

export function CanvasExplorerListTemplate({
  models,
  sources,
  presentation,
  onAddModel,
  connections,
  status,
  countKnown,
  pending,
  hasItems,
  hasSources,
  ...rowControls
}: Readonly<{
  models: readonly CanvasExplorerItem[];
  sources: readonly CanvasExplorerItem[];
  presentation: CanvasExplorerCatalogPresentation;
  copy: CanvasExplorerCopy;
  disabled?: boolean;
  onSelect: (id: string) => void;
  onDragStart?: (id: string, event: DragEvent<HTMLButtonElement>) => void;
  onAddModel?: (opener: HTMLButtonElement) => void;
  onRemoveEmptyModel?: (id: string) => void;
  connections?: ReactNode;
  status?: ReactNode;
  countKnown: boolean;
  pending: boolean;
  hasItems: boolean;
  hasSources: boolean;
}>): JSX.Element {
  const { copy, disabled } = rowControls;
  const { query, onQuery, expandedIds, onToggleDetails } = presentation;
  const rows = { ...rowControls, expandedIds, onToggleDetails };
  const modelCount = countKnown ? models.length : undefined;
  const emptyLabel = query.trim() ? copy.noMatches : copy.empty;
  const showEmpty = countKnown && sources.length === 0 && models.length === 0;
  return (
    <>
      {connections}
      <CanvasExplorerSearch label={copy.search} value={query} onChange={onQuery} />
      {hasSources ? (
        <CanvasExplorerSection
          title={copy.sources}
          count={countKnown ? sources.length : undefined}
          countSlot="canvas-explorer-source-count"
          slot="canvas-explorer-sources"
          open={presentation.sourcesOpen}
          onOpenChange={presentation.onSourcesOpenChange}
        >
          <CanvasExplorerResourceRows items={sources} {...rows} />
        </CanvasExplorerSection>
      ) : null}
      <CanvasExplorerSection
        title={copy.models}
        count={modelCount}
        countSlot="canvas-explorer-model-count"
        slot="canvas-explorer-models"
        open={presentation.open}
        onOpenChange={presentation.onOpenChange}
        busy={pending}
        action={
          <>
            <CanvasExplorerModelStatus
              status={hasItems ? status : undefined}
              pending={pending}
              label={copy.details}
            />
            <button
              type="button"
              className={styles.headerAction}
              aria-label={copy.addModel}
              title={copy.addModel}
              disabled={disabled || onAddModel == null}
              onClick={(event) => onAddModel?.(event.currentTarget)}
            >
              <Plus aria-hidden="true" />
            </button>
          </>
        }
      >
        <CanvasExplorerResourceRows items={models} {...rows} />
      </CanvasExplorerSection>
      {hasItems ? null : status}
      {showEmpty ? <p className={styles.empty}>{emptyLabel}</p> : null}
    </>
  );
}
