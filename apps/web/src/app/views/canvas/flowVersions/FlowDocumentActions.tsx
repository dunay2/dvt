/** Expose native version commands on existing Flow rows. Only the graph surface can capture its layout. */
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { History, Save } from 'lucide-react';

import { useAuthorizationStore } from '../../../stores/authorizationStore';
import { useApplicationLanguageStore } from '../../../stores/applicationLanguageStore';
import type { FlowRevisionCommand } from '../canvasFlowRevisionCommand';
import type { FlowEntries } from '../explorer/ProjectFlowExplorer';
import styles from '../modelVersions/ModelVersions.module.css';
import { FlowVersionDialog } from './FlowVersionDialog';
import { flowVersionCopy } from './flowVersionCopy';
import type { ViewOwner } from './flowLayout';
import { useFlowLayout, type LayoutSession, type Density } from './useFlowLayout';
import type { FlowDialogProps } from './useFlowVersion';

type Intent = FlowDialogProps['intent'];
type Actions = Readonly<{
  canSave: boolean;
  ready: boolean;
  history: boolean;
  request: (intent: Intent) => void;
}>;
const Controls = createContext<Actions | null>(null);
const Session = createContext<LayoutSession | null>(null);
const Capture = createContext<ReturnType<typeof useFlowLayout> | null>(null);

export function FlowPresentation({
  children,
  density,
}: Readonly<{ children: ReactNode; density: Density }>) {
  const capture = useFlowLayout(useContext(Session), density);
  return <Capture.Provider value={capture}>{children}</Capture.Provider>;
}

type Props = Readonly<{
  owner: ViewOwner;
  scopeKey: string;
  command: FlowRevisionCommand | undefined;
  children: ReactNode;
}>;
function useFlowAccess(scopeKey: string, id: string | null) {
  const principal = useAuthorizationStore((s) => s.principalId);
  const permissions = useAuthorizationStore((s) => s.userPermissions);
  const history = Boolean(principal && permissions.canBrowseFiles);
  const canSave = Boolean(principal && permissions.canPersistGraphDraft);
  const canCommit = Boolean(history && permissions.canSaveFiles);
  return {
    identity: JSON.stringify([scopeKey, id, principal, canSave, history, canCommit]),
    history,
    canSave,
    canCommit,
  };
}

export function FlowVersions({ owner, scopeKey, children, command }: Props) {
  const { activeCanvasId } = owner.panels;
  const { identity, canSave, canCommit, history } = useFlowAccess(scopeKey, activeCanvasId);
  const [selected, select] = useState<{ identity: string; intent: Intent }>();
  const [lastRestore, setRestored] = useState<{ identity: string; revision: string }>();
  const controls = useMemo<Actions>(
    () => ({
      canSave,
      ready: !!command,
      history,
      request: (intent) => select({ identity, intent }),
    }),
    [canSave, command, history, identity]
  );
  const restored = lastRestore?.identity === identity ? lastRestore.revision : undefined;
  const session = useMemo(() => ({ owner, identity, restored }), [owner, identity, restored]);
  return (
    <Session.Provider value={session}>
      <Controls.Provider value={controls}>{children}</Controls.Provider>
      {selected?.identity === identity && (
        <FlowVersionDialog
          key={identity}
          intent={selected.intent}
          command={canSave ? command : undefined}
          canCommit={canCommit}
          onRestored={(id, revision) => {
            if (id === activeCanvasId) setRestored({ identity, revision });
          }}
          close={() => select(undefined)}
        />
      )}
    </Session.Provider>
  );
}

export function FlowDocumentActions({ flow }: Readonly<{ flow: FlowEntries[number] }>) {
  const controls = useContext(Controls);
  const capture = useContext(Capture);
  const copy = flowVersionCopy(useApplicationLanguageStore((s) => s.language));
  if (!controls) return null;
  const target = { flowId: flow.id, title: flow.title };
  const save = copy.save + ' · ' + flow.title;
  const log = copy.log + ' · ' + flow.title;
  return (
    <>
      {flow.current && capture && controls.canSave && (
        <button
          className={styles.icon}
          type="button"
          aria-label={save}
          title={controls.ready ? save : copy.pending}
          disabled={!controls.ready}
          data-slot="save-flow"
          onClick={() => {
            const layout = capture();
            if (layout) controls.request({ ...target, kind: 'save', layout });
          }}
        >
          <Save size={15} aria-hidden="true" />
        </button>
      )}
      {controls.history && (
        <button
          className={styles.icon}
          type="button"
          aria-label={log}
          title={log}
          data-slot="flow-versions"
          onClick={() => controls.request({ ...target, kind: 'history' })}
        >
          <History size={15} aria-hidden="true" />
        </button>
      )}
    </>
  );
}
