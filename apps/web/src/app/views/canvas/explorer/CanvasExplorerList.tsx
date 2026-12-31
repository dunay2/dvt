/** Owned concern: project catalogue search and disclosure, independent of placement commands. */
import { ProjectFlowExplorer, useMatchingFlows, type FlowEntries } from './ProjectFlowExplorer';
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import { useExplorerCatalogue } from './ExplorerResources';
import { CanvasExplorerListTemplate } from './CanvasExplorerCatalog.templates';
import { resolveCanvasExplorerCopy } from './canvasExplorerCopy';
import type { CanvasExplorerItem } from './canvasExplorerItems';
import { CanvasExplorerConnections } from './CanvasExplorerConnections';
import styles from './CanvasExplorer.module.css';
import type { CanvasExplorerCatalogPresentation } from './CanvasExplorer.types';
import {
  useCanvasExplorerCatalogPresentation,
  useCatalogueMatches,
} from './useCanvasExplorerCatalogPresentation';

export function CanvasExplorerList({
  items,
  onSelect,
  disabled,
  onDragStart,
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
  const { connections: panel } = useExplorerCatalogue();
  const [failure, setFailure] = useState<'source' | 'project' | null>(null);
  const inspectionAttempt = useRef(0);
  useEffect(
    () => () => {
      inspectionAttempt.current += 1;
    },
    []
  );
  const copy = resolveCanvasExplorerCopy(useApplicationLanguageStore((state) => state.language));
  const { search, ...matchingGroups } = useCatalogueMatches(items, controls, copy);
  const flows = useMatchingFlows(search, directFlows);
  const alert = (
    <p className={styles.empty} role="alert">
      {copy.inspectionFailed}
    </p>
  );
  return (
    <CanvasExplorerListTemplate
      {...matchingGroups}
      flows={<ProjectFlowExplorer title={copy.flows} entries={flows} />}
      matchesFlow={!!search && !!flows?.length}
      hasItems={items.length > 0}
      presentation={controls}
      onSelect={(id) => {
        const attempt = ++inspectionAttempt.current;
        setFailure(null);
        const reportFailure = () => {
          if (inspectionAttempt.current === attempt)
            setFailure(panel === 'panel' ? 'source' : 'project');
        };
        try {
          Promise.resolve(onSelect(id)).catch(reportFailure);
        } catch {
          reportFailure();
        }
      }}
      disabled={disabled}
      onDragStart={onDragStart}
      sourceError={failure === 'source' ? alert : undefined}
      status={
        failure === 'project' ? (
          <>
            {alert}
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
