/**
 * Owned concern: render the project catalogue search and section disclosure.
 * Reason: catalogue rows and metadata disclosure evolve independently of retained docking.
 * Corner invariant: disclosure never selects or places a model; click inspection and drag retain their owners.
 */
import { Search, ChevronDown, X } from 'lucide-react';
import { useId, useRef, type DragEvent, type JSX, type ReactNode } from 'react';
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from '../../../components/ui/collapsible';
import type { CanvasExplorerCatalogPresentation, CanvasExplorerCopy } from './CanvasExplorer.types';
import type { CanvasExplorerItem } from './canvasExplorerItems';
import styles from './CanvasExplorer.module.css';
import { ExplorerResources } from './ExplorerResources';
import { ModelVersionButton } from '../modelVersions/ModelVersions';
import { CanvasExplorerModelStatus } from './CanvasExplorerModelStatus';
import { CanvasExplorerResourceRows } from './CanvasExplorerResourceRows';

/** Shared disclosure structure for Explorer sections. */
export function CanvasExplorerSection({
  title,
  count,
  countSlot,
  fixed,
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
  fixed?: boolean;
  slot: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  action?: ReactNode;
  busy?: boolean;
  children: ReactNode;
}>): JSX.Element {
  const id = useId();
  const label = (
    <>
      <span>{title}</span>
      {count != null && (
        <span className={styles.count} data-slot={countSlot}>
          {count}
        </span>
      )}
    </>
  );
  return (
    <section className={styles.catalogSection} data-slot={slot} aria-label={title} aria-busy={busy}>
      <Collapsible open={open} onOpenChange={onOpenChange}>
        <div className={styles.categoryHeader}>
          <h4 className={styles.categoryHeading} aria-label={title}>
            {fixed ? (
              <span className={styles.heading}>{label}</span>
            ) : (
              <CollapsibleTrigger
                className={styles.sectionToggle}
                aria-label={title}
                aria-controls={id}
              >
                <ChevronDown aria-hidden="true" />
                {label}
              </CollapsibleTrigger>
            )}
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
  slot = 'canvas-explorer-catalogue-search',
  label,
  value,
  onChange,
  clearLabel,
  empty = false,
}: Readonly<{
  label: string;
  slot?: 'canvas-explorer-catalogue-search' | 'canvas-model-input-search';
  value: string;
  onChange: (value: string) => void;
  clearLabel?: string;
  empty?: boolean;
}>): JSX.Element {
  const input = useRef<HTMLInputElement>(null);
  const filtered = clearLabel != null && value.trim() !== '';
  return (
    <div
      className={styles.search}
      data-filtered={filtered || undefined}
      data-empty={empty || undefined}
    >
      <Search aria-hidden="true" />
      <input
        ref={input}
        type="search"
        data-slot={slot}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        aria-label={label}
        placeholder={label}
      />
      {filtered && (
        <button
          type="button"
          className={styles.clearFilter}
          data-slot="canvas-explorer-clear-filter"
          aria-label={clearLabel}
          title={clearLabel}
          onClick={() => {
            onChange('');
            input.current?.focus();
          }}
        >
          <X aria-hidden="true" />
          {empty ? clearLabel : null}
        </button>
      )}
    </div>
  );
}

export function CanvasExplorerListTemplate({
  models,
  sources,
  presentation,
  connections,
  flows,
  matchesFlow,
  views,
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
  onRemoveEmptyModel?: (id: string) => void;
  connections?: ReactNode;
  flows?: ReactNode;
  matchesFlow?: boolean;
  views?: ReactNode;
  status?: ReactNode;
  countKnown: boolean;
  pending: boolean;
  hasItems: boolean;
  hasSources: boolean;
}>): JSX.Element {
  const { copy } = rowControls;
  const { query, onQuery, expandedIds, onToggleDetails } = presentation;
  const rows = { ...rowControls, expandedIds, onToggleDetails };
  const modelCount = countKnown ? models.length : undefined;
  const emptyLabel = query.trim() ? copy.noMatches : copy.empty;
  const showEmpty = countKnown && !matchesFlow && sources.length === 0 && models.length === 0;
  return (
    <>
      {connections}
      <ExplorerResources>
        <CanvasExplorerSearch
          label={copy.search}
          value={query}
          onChange={onQuery}
          clearLabel={copy.clearFilter}
          empty={showEmpty}
        />
        {flows}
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
              <ModelVersionButton />
              <CanvasExplorerModelStatus
                status={hasItems ? status : undefined}
                pending={pending}
                label={copy.details}
              />
            </>
          }
        >
          <CanvasExplorerResourceRows items={models} {...rows} />
        </CanvasExplorerSection>
        {views}
        {hasItems ? null : status}
        {showEmpty ? <p className={styles.empty}>{emptyLabel}</p> : null}
      </ExplorerResources>
    </>
  );
}
