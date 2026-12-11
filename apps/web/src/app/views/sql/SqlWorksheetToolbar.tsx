/** Present independent connection and execution controls with shared action slots. */
import type { ReactNode } from 'react';
import { LoaderCircle, PanelLeft, Play, Unplug } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '../../components/ui/tooltip';
import type { SqlWorksheetConnection } from './sqlWorksheet.types';
import type { SqlWorksheetCopy } from './sqlWorksheetCopy';
import styles from './SqlWorksheet.module.css';

export type SqlWorksheetToolbarProps = Readonly<{
  copy: SqlWorksheetCopy;
  connections: readonly SqlWorksheetConnection[];
  connectionId: string | null;
  onConnectionChange: (id: string | null) => void;
  busy: boolean;
  canRun: boolean;
  limit: number;
  onLimitChange: (limit: number) => void;
  onRun: () => void;
  explorerOpen?: boolean;
  explorerToggleId?: string;
  onToggleExplorer?: () => void;
  connectionAction?: ReactNode;
  actions?: ReactNode;
}>;

function SqlWorksheetConnectionPicker({
  copy,
  connections,
  connectionId,
  onConnectionChange,
  needsConnection,
}: Pick<SqlWorksheetToolbarProps, 'copy' | 'connections' | 'connectionId' | 'onConnectionChange'> &
  Readonly<{ needsConnection: boolean }>): JSX.Element {
  return (
    <label className={styles.toolbarField}>
      <span className="sr-only">{copy.connection}</span>
      <span
        className={styles.connectionPicker}
        data-slot="sql-worksheet-connection"
        data-missing={needsConnection}
      >
        {needsConnection && <Unplug aria-hidden="true" className={styles.connectionIcon} />}
        <select
          className={styles.select}
          value={connectionId ?? ''}
          onChange={(event) => {
            const id = event.target.value;
            if (id === '') onConnectionChange(null);
            else if (connections.some((item) => item.id === id && item.type === 'postgres'))
              onConnectionChange(id);
          }}
        >
          <option value="">{copy.chooseConnection}</option>
          {connections.map((connection) => (
            <option
              key={connection.id}
              value={connection.id}
              disabled={connection.type !== 'postgres'}
            >
              {connection.name} · {connection.database} ({connection.type})
            </option>
          ))}
        </select>
      </span>
    </label>
  );
}

export function SqlWorksheetToolbar(props: SqlWorksheetToolbarProps): JSX.Element {
  const {
    copy,
    busy,
    canRun,
    limit,
    onLimitChange,
    onRun,
    explorerOpen,
    explorerToggleId,
    onToggleExplorer,
    actions,
  } = props;
  const selected = props.connections.find((connection) => connection.id === props.connectionId);
  const needsConnection = selected?.type !== 'postgres';
  const unavailable = [busy, !canRun, needsConnection].some(Boolean);
  return (
    <div
      data-slot="sql-worksheet-toolbar"
      className={styles.toolbar}
      role="group"
      aria-label={copy.toolbar}
    >
      <div className={styles.executionControls}>
        {onToggleExplorer == null ? null : (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                id={explorerToggleId ?? 'sql-worksheet-explorer-toggle'}
                className={styles.iconControl}
                variant="ghost"
                size="sm"
                onClick={onToggleExplorer}
                aria-label={copy.explorer}
                aria-expanded={explorerOpen}
              >
                <PanelLeft aria-hidden="true" className={styles.icon} />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{copy.explorer}</TooltipContent>
          </Tooltip>
        )}
        <SqlWorksheetConnectionPicker {...props} needsConnection={needsConnection} />
        {props.connectionAction}
        <label className={styles.toolbarField}>
          <span>{copy.rows}</span>
          <input
            className={styles.limit}
            type="number"
            aria-label={copy.rowLimit}
            title={copy.rowLimit}
            min={1}
            max={1000}
            value={limit}
            onChange={(event) => {
              if (event.target.validity.valid) onLimitChange(event.target.valueAsNumber);
            }}
          />
        </label>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              className={styles.run}
              size="sm"
              disabled={unavailable}
              onClick={onRun}
              aria-label={busy ? copy.running : copy.run}
            >
              {busy ? (
                <LoaderCircle aria-hidden="true" className={styles.pendingIcon} />
              ) : (
                <Play aria-hidden="true" className={styles.icon} />
              )}
              {busy ? copy.running : copy.runAction}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{copy.runHint}</TooltipContent>
        </Tooltip>
      </div>
      {actions == null ? null : <div className={styles.secondaryActions}>{actions}</div>}
    </div>
  );
}
