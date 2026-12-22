/** Owned concern: project catalogue search and disclosure, independent of placement commands. */
import { ProjectFlowExplorer, useMatchingFlows, type FlowEntries } from './ProjectFlowExplorer';
import { FlowViewExplorer } from '../flowViews/FlowViewExplorer';
import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import { CanvasExplorerListTemplate } from './CanvasExplorerCatalog.templates';
import { resolveCanvasExplorerCopy } from './canvasExplorerCopy';
import type { CanvasExplorerItem } from './canvasExplorerItems';
import { CanvasExplorerConnections } from './CanvasExplorerConnections';
import styles from './CanvasExplorer.module.css';
import type { CanvasExplorerCatalogPresentation } from './CanvasExplorer.types';
import { useCanvasExplorerCatalogPresentation } from './useCanvasExplorerCatalogPresentation';
import { canvasExplorerSearchText, normalizeCatalogueQuery } from './canvasExplorerSearch';

export function CanvasExplorerList({
  items,
  onSelect,
  disabled,
  onDragStart,
  onRemoveEmptyModel,
  onImport,
  connections,
  status,
  countKnown = true,
  pending = false,
  presentation,
  directFlows,
}: Readonly<{
  items: readonly CanvasExplorerItem[];
  /** Observe completion/failure without interpreting the caller-owned admission result. */
  onSelect: (id: string) => unknown;
  disabled?: boolean;
  onDragStart?: (id: string, event: DragEvent<HTMLButtonElement>) => void;
  onRemoveEmptyModel?: (id: string) => void;
  onImport?: () => void;
  connections?: ReactNode;
  status?: ReactNode;
  countKnown?: boolean;
  pending?: boolean;
  presentation?: CanvasExplorerCatalogPresentation;
  directFlows?: FlowEntries | undefined;
}>): JSX.Element {
  const localPresentation = useCanvasExplorerCatalogPresentation();
  const controls = presentation ?? localPresentation;
  const { query } = controls;
  const [inspectionFailed, setInspectionFailed] = useState(false);
  const inspectionAttempt = useRef(0);
  useEffect(
    () => () => {
      inspectionAttempt.current += 1;
    },
    []
  );
  const copy = resolveCanvasExplorerCopy(useApplicationLanguageStore((state) => state.language));
  const search = normalizeCatalogueQuery(query);
  const flows = useMatchingFlows(search, directFlows);
  const searchIndex = useMemo(
    () =>
      items.map((item) => ({
        item,
        text: canvasExplorerSearchText(item, copy),
      })),
    [items, copy]
  );
  const matchingGroups = useMemo(() => {
    const models: CanvasExplorerItem[] = [];
    const sources: CanvasExplorerItem[] = [];
    for (const { item, text } of searchIndex) {
      if (!text.includes(search)) continue;
      const group = item.resourceKind === 'source' ? sources : models;
      group.push(item);
    }
    return { models, sources };
  }, [search, searchIndex]);
  return (
    <CanvasExplorerListTemplate
      {...matchingGroups}
      flows={<ProjectFlowExplorer title={copy.flows} entries={flows} />}
      matchesFlow={!!search && !!flows?.length}
      views={<FlowViewExplorer query={search} />}
      hasItems={items.length > 0}
      hasSources={items.some((item) => item.resourceKind === 'source')}
      presentation={controls}
      onSelect={(id) => {
        const attempt = ++inspectionAttempt.current;
        setInspectionFailed(false);
        const reportFailure = () => {
          if (inspectionAttempt.current === attempt) setInspectionFailed(true);
        };
        try {
          Promise.resolve(onSelect(id)).catch(reportFailure);
        } catch {
          reportFailure();
        }
      }}
      disabled={disabled}
      onDragStart={onDragStart}
      onRemoveEmptyModel={onRemoveEmptyModel}
      status={
        inspectionFailed ? (
          <>
            <p className={styles.empty} role="alert">
              {copy.inspectionFailed}
            </p>
            {status}
          </>
        ) : (
          status
        )
      }
      countKnown={countKnown}
      pending={pending}
      connections={
        connections ?? (
          <CanvasExplorerConnections state={{ status: 'unavailable' }} onManage={onImport} />
        )
      }
      copy={copy}
    />
  );
}
