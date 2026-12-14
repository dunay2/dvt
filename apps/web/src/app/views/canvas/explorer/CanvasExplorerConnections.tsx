/** Owned concern: display shared connection metadata without acquiring data or testing health. */
import { ChevronRight, Database, Settings2 } from 'lucide-react';
import { useId, useState } from 'react';
import type { WarehouseConnection } from '../../../ports/workspace';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import { useExplorerCatalogue } from './ExplorerResources';
import { CanvasExplorerSection } from './CanvasExplorerCatalog.templates';
import type {
  CanvasExplorerConnectionsPresentation,
  CanvasExplorerCopy,
} from './CanvasExplorer.types';
import { resolveCanvasExplorerCopy } from './canvasExplorerCopy';
import { initialCanvasExplorerConnections } from './useCanvasExplorerCatalogPresentation';
import styles from './CanvasExplorer.module.css';

type Connection = Readonly<Pick<WarehouseConnection, 'id' | 'name' | 'type' | 'database'>>;
type ReadyConnections = Readonly<{
  status: 'ready';
  connections: readonly Connection[];
  refreshing: boolean;
  refreshErrorMessage?: string;
}>;

export type CanvasExplorerConnectionState =
  | Readonly<{ status: 'unavailable' | 'idle' | 'loading' }>
  | Readonly<{ status: 'error'; message: string }>
  | ReadyConnections;

export type CanvasExplorerConnectionsProps = Readonly<{
  state: CanvasExplorerConnectionState;
  presentation?: CanvasExplorerConnectionsPresentation;
  onManage?: () => void;
  onRetry?: () => void;
}>;

export function CanvasExplorerConnections({
  state,
  presentation,
  onManage,
  onRetry,
}: CanvasExplorerConnectionsProps): JSX.Element | null {
  const copy = resolveCanvasExplorerCopy(useApplicationLanguageStore((value) => value.language));
  const [local, setLocal] = useState(initialCanvasExplorerConnections);
  const controls = presentation ?? { value: local, update: setLocal };
  const { connections } = useExplorerCatalogue();
  if (connections === 'hidden') return null;
  const focused = connections === 'panel';
  const ready = state.status === 'ready' ? state : undefined;
  return (
    <CanvasExplorerSection
      title={copy.connections}
      slot="canvas-explorer-connections"
      count={ready?.connections.length}
      countSlot="canvas-explorer-connection-count"
      open={focused || controls.value.open}
      fixed={focused}
      onOpenChange={(open) => controls.update((previous) => ({ ...previous, open }))}
      busy={state.status === 'loading' || ready?.refreshing === true}
      action={
        <button
          type="button"
          className={styles.headerAction}
          aria-label={copy.manageConnections}
          title={copy.manageConnections}
          disabled={onManage == null}
          onClick={() => onManage?.()}
        >
          <Settings2 aria-hidden="true" />
        </button>
      }
    >
      <ConnectionContent state={state} copy={copy} presentation={controls} onRetry={onRetry} />
    </CanvasExplorerSection>
  );
}

function ConnectionContent({
  state,
  copy,
  presentation,
  onRetry,
}: Readonly<{
  state: CanvasExplorerConnectionState;
  copy: CanvasExplorerCopy;
  presentation: CanvasExplorerConnectionsPresentation;
  onRetry?: () => void;
}>): JSX.Element {
  switch (state.status) {
    case 'unavailable':
      return <p className={styles.empty}>{copy.connectionsUnavailable}</p>;
    case 'idle':
      return <p className={styles.empty}>{copy.connectionsIdle}</p>;
    case 'loading':
      return (
        <p className={styles.empty} role="status">
          {copy.connectionsLoading}
        </p>
      );
    case 'error':
      return <ConnectionError message={state.message} retryLabel={copy.retry} onRetry={onRetry} />;
    case 'ready':
      return (
        <>
          {state.refreshing && (
            <p className={styles.connectionRefresh} role="status">
              {copy.connectionsRefreshing}
            </p>
          )}
          <ul className={styles.list}>
            {state.connections.map((connection) => (
              <ConnectionRow
                key={connection.id}
                connection={connection}
                copy={copy}
                presentation={presentation}
              />
            ))}
          </ul>
          {state.connections.length === 0 && (
            <p className={styles.empty}>{copy.connectionsEmpty}</p>
          )}
          <ConnectionError
            message={state.refreshErrorMessage}
            retryLabel={copy.retry}
            onRetry={onRetry}
          />
        </>
      );
  }
}

function ConnectionError({
  message,
  retryLabel,
  onRetry,
}: Readonly<{ message?: string; retryLabel: string; onRetry?: () => void }>): JSX.Element | null {
  if (!message) return null;
  return (
    <div className={styles.empty}>
      <p role="alert">{message}</p>
      {onRetry && (
        <button type="button" className={styles.retry} onClick={() => onRetry()}>
          {retryLabel}
        </button>
      )}
    </div>
  );
}

function ConnectionRow({
  connection,
  copy,
  presentation: { value, update },
}: Readonly<{
  connection: Connection;
  copy: CanvasExplorerCopy;
  presentation: CanvasExplorerConnectionsPresentation;
}>): JSX.Element {
  const detailsId = useId();
  const expanded = value.expandedIds.has(connection.id);
  const selected = value.selectedId === connection.id;
  function toggleDetails(): void {
    update((previous) => {
      const expandedIds = new Set(previous.expandedIds);
      if (expandedIds.has(connection.id)) expandedIds.delete(connection.id);
      else expandedIds.add(connection.id);
      return { ...previous, expandedIds };
    });
  }
  return (
    <li>
      <div className={styles.itemRow} data-selected={selected}>
        <button
          type="button"
          className={styles.item}
          aria-pressed={selected}
          aria-label={connection.name}
          onClick={() => update((previous) => ({ ...previous, selectedId: connection.id }))}
        >
          <span className={styles.modelIcon}>
            <Database aria-hidden="true" />
          </span>
          <span className={styles.itemText}>
            <span className={styles.name}>{connection.name}</span>
            <span className={styles.description}>{connection.type}</span>
          </span>
        </button>
        <button
          type="button"
          className={styles.detailsToggle}
          aria-label={`${copy.details}: ${connection.name}`}
          aria-expanded={expanded}
          aria-controls={detailsId}
          onClick={toggleDetails}
        >
          <ChevronRight aria-hidden="true" />
        </button>
      </div>
      <dl id={detailsId} className={styles.details} hidden={!expanded}>
        <div>
          <dt>{copy.database}</dt>
          <dd>{connection.database}</dd>
        </div>
        <div>
          <dt>{copy.type}</dt>
          <dd>{connection.type}</dd>
        </div>
        <div>
          <dt>{copy.identifier}</dt>
          <dd>{connection.id}</dd>
        </div>
      </dl>
    </li>
  );
}
