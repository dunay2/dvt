/** Expose a single native version dialog inside the owning Canvas workbench. */
import { createContext, useContext, useState, type ReactNode } from 'react';
import { GitCommitHorizontal } from 'lucide-react';
import { useAuthorizationStore } from '../../../stores/authorizationStore';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import type { CanvasShellChromeCommands, CanvasShellChromeState } from '../canvasShell.types';
import styles from '../flowViews/FlowViewExplorer.module.css';
import { modelVersionCopy } from './modelVersionCopy';
import { ModelVersionDialog } from './ModelVersionDialog';

type Selection = Readonly<{ id?: string; label?: string }>;
const Open = createContext<((target: Selection) => void) | null>(null);
export function ModelVersionButton({ id, label }: Selection) {
  const open = useContext(Open);
  const copy = modelVersionCopy(useApplicationLanguageStore((state) => state.language));
  if (!open) return null;
  const title = label ? copy.versions + label : copy.title;
  return (
    <button
      className={styles.icon}
      type="button"
      aria-label={title}
      title={title}
      onClick={() => open({ id })}
    >
      <GitCommitHorizontal size={15} />
    </button>
  );
}

type Props = Readonly<{
  children: ReactNode;
  state: Pick<
    CanvasShellChromeState,
    'canExportProjectSnapshot' | 'canImportProjectSnapshot' | 'draftStatusState'
  >;
  commands: Pick<CanvasShellChromeCommands, 'onImportProjectSnapshotFile'>;
  canvasId?: string | null;
}>;
export function ModelVersions({ children, state, commands, canvasId }: Props) {
  const [target, setTarget] = useState<Selection>();
  const principal = useAuthorizationStore((s) => s.principalId);
  const permissions = useAuthorizationStore((s) => s.userPermissions);
  const enabled = principal && canvasId && permissions.canBrowseFiles;
  const durable =
    state.canExportProjectSnapshot && state.draftStatusState.persistence === 'durable';
  const apply =
    state.canImportProjectSnapshot && permissions.canPersistGraphDraft
      ? commands.onImportProjectSnapshotFile
      : undefined;
  return (
    <Open.Provider value={enabled ? setTarget : null}>
      {children}
      {enabled && target && (
        <ModelVersionDialog
          key={principal}
          initialId={target.id}
          canvasId={canvasId}
          writable={!!permissions.canSaveFiles}
          durable={durable}
          apply={apply}
          close={() => setTarget(undefined)}
        />
      )}
    </Open.Provider>
  );
}
