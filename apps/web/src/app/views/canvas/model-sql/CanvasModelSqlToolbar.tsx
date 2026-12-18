/** Present explicit SQL actions on one compact workbench rail. */
import { ModelExecutionNotice } from '../CanvasExcludedOperations';
import { useContext } from 'react';
import { ModelSqlDock } from '../../../components/shell/workbenchContext';
import {
  PanelBottom,
  PanelRight,
  CheckCheck,
  Play,
  Workflow,
  RefreshCw,
  X,
  Square,
  Code2,
  Undo2,
} from 'lucide-react';
import { Button } from '../../../components/ui/button';
import type { ModelSqlCopy } from './modelSqlCopy';
import type { ModelSqlAction } from './modelSqlDraftState';
import styles from './CanvasModelSqlPanel.module.css';

function sqlStatus({
  copy,
  pending,
  hasContext,
  valid,
  dirty,
}: Pick<ToolbarProps, 'copy' | 'pending' | 'hasContext' | 'valid' | 'dirty'>) {
  if (pending != null) return copy.working;
  if (!hasContext) return copy.inputsUnavailable;
  if (valid) return copy.valid;
  return dirty ? copy.modified : copy.ready;
}

type ToolbarProps = Readonly<{
  copy: ModelSqlCopy;
  pending: ModelSqlAction | null;
  ready: boolean;
  hasContext: boolean;
  dirty: boolean;
  valid: boolean;
  editable: boolean;
  actions: Readonly<{
    validate: () => void;
    execute: () => void;
    generate: () => void;
    refresh: () => void;
    close: () => void;
    cancel: () => void;
    discard: () => void;
  }>;
}>;

function SqlPlacement({ copy }: Pick<ToolbarProps, 'copy'>) {
  const dock = useContext(ModelSqlDock);
  if (!dock) return null;
  const label = dock.side ? copy.dockBelow : copy.dockRight;
  const Icon = dock.side ? PanelBottom : PanelRight;
  return (
    <Button
      className={styles.action}
      variant="ghost"
      size="sm"
      title={label}
      aria-label={label}
      onClick={dock.toggle}
    >
      <Icon className={styles.icon} aria-hidden="true" />
    </Button>
  );
}

export function CanvasModelSqlToolbar(props: ToolbarProps) {
  const { copy, pending, ready, hasContext, dirty, editable, actions } = props;
  return (
    <header className={styles.toolbar}>
      <div className={styles.heading}>
        <Code2 className={styles.icon} aria-hidden="true" />
        <h2 className={styles.title}>{copy.title}</h2>
        <span role="status" className={styles.status}>
          {sqlStatus(props)}
        </span>
      </div>
      <ModelExecutionNotice />
      <Button
        className={styles.action}
        variant="ghost"
        size="sm"
        title={copy.refresh}
        aria-label={copy.refresh}
        disabled={pending != null}
        onClick={actions.refresh}
      >
        <RefreshCw className={styles.icon} aria-hidden="true" />
        {hasContext ? null : <span className={styles.actionLabel}>{copy.refresh}</span>}
      </Button>
      <Button
        className={styles.action}
        variant="ghost"
        size="sm"
        aria-label={copy.validate}
        title={copy.validateHint}
        disabled={!ready || pending != null}
        onClick={actions.validate}
      >
        <CheckCheck className={styles.icon} aria-hidden="true" />
        <span className={styles.actionLabel}>{copy.validate}</span>
      </Button>
      <Button
        className={`${styles.action} ${styles.execute}`}
        variant="ghost"
        size="sm"
        aria-label={copy.execute}
        title={copy.executeHint}
        disabled={!ready || pending != null}
        onClick={actions.execute}
      >
        <Play className={styles.icon} aria-hidden="true" />
        <span className={styles.actionLabel}>{copy.execute}</span>
      </Button>
      <Button
        className={styles.action}
        size="sm"
        aria-label={copy.generate}
        title={copy.generateHint}
        disabled={!ready || !editable || pending != null}
        onClick={actions.generate}
      >
        <Workflow className={styles.icon} aria-hidden="true" />
        <span className={styles.actionLabel}>{copy.generate}</span>
      </Button>
      {pending != null ? (
        <Button
          className={styles.action}
          variant="ghost"
          size="sm"
          aria-label={copy.cancel}
          onClick={actions.cancel}
        >
          <Square className={styles.icon} aria-hidden="true" />
        </Button>
      ) : dirty ? (
        <Button
          className={styles.action}
          variant="ghost"
          size="sm"
          aria-label={copy.discard}
          onClick={actions.discard}
        >
          <Undo2 className={styles.icon} aria-hidden="true" />
        </Button>
      ) : null}
      <SqlPlacement copy={copy} />
      <Button
        className={styles.action}
        variant="ghost"
        size="sm"
        aria-label={copy.close}
        onClick={actions.close}
      >
        <X className={styles.icon} aria-hidden="true" />
      </Button>
    </header>
  );
}
