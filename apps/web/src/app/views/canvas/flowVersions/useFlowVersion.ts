/** Coordinate the two persistence results separately and pin consent to a single revision. */
import { useContext, useState } from 'react';
import { nativeFlowPath, type FlowLayout } from '@dvt/contracts';

import { useWorkspaceQueryContext } from '../../../queries/workspaceQueries';
import { useScopedFileOperation } from '../../code/useScopedFileOperation';
import { InspectorDrafts } from '../CanvasInspectorDrafts';
import type { FlowRevisionCommand } from '../canvasFlowRevisionCommand';
import { useNativeCommit, useNativeVersionRecord } from '../modelVersions/useNativeVersions';

type Target = Readonly<{ flowId: string; title: string }>;
export type SaveIntent = Target & Readonly<{ kind: 'save'; layout: FlowLayout }>;
export type HistoryIntent = Target & Readonly<{ kind: 'history' }>;
export type FlowDialogProps = Readonly<{
  intent: SaveIntent | HistoryIntent;
  command: FlowRevisionCommand | undefined;
  canCommit: boolean;
  onRestored: (flowId: string, revision: string) => void;
  close: () => void;
}>;

type Result = 'saved' | 'committed' | 'same' | 'partial' | 'failed' | 'restored' | 'blocked';
function usePersistFlow(
  writable: FlowRevisionCommand | undefined,
  status: ReturnType<typeof useScopedFileOperation<Result>>
) {
  const pending = useContext(InspectorDrafts);
  const persist = async (change: Parameters<FlowRevisionCommand>[0]) => {
    if (pending?.size) {
      status.setMessage('blocked');
      return null;
    }
    const revision = await writable?.(change);
    if (!status.current()) return null;
    if (!revision) status.setMessage('failed');
    return revision;
  };
  return persist;
}

export function useFlowVersion(props: FlowDialogProps) {
  const { scope } = useWorkspaceQueryContext();
  const { record } = useNativeVersionRecord();
  const [base] = useState(record?.revision);
  const status = useScopedFileOperation<Result>(scope);
  const stale = base !== record?.revision;
  const writable = base && !stale ? props.command : undefined;
  const persist = usePersistFlow(writable, status);
  return { base, stale, writable, status, persist, props };
}
export type VersionSession = ReturnType<typeof useFlowVersion>;

function saveAvailability(session: VersionSession, confirmed: string | undefined) {
  const { status, writable, stale } = session;
  const pending = !writable && !confirmed && !stale;
  const canSubmit = !status.busy && (!!writable || status.message === 'partial');
  return { pending, canSubmit };
}

export function useSaveFlow(session: VersionSession, intent: SaveIntent) {
  const { status, props, base } = session;
  const [publish, setPublish] = useState(props.canCommit);
  const [message, setMessage] = useState('');
  const [confirmed, setConfirmed] = useState<string>();
  const commit = useNativeCommit(nativeFlowPath(intent.flowId));
  async function publishSaved(revision: string) {
    try {
      const outcome = await commit(revision, message);
      if (status.current()) status.setMessage(outcome);
    } catch {
      if (status.current()) status.setMessage('partial');
    }
  }
  const save = () =>
    status.perform(async () => {
      if (!base) return;
      const revision =
        confirmed ??
        (await session.persist({
          kind: 'save',
          flowId: intent.flowId,
          layout: intent.layout,
          revision: base,
        }));
      if (!revision) return;
      setConfirmed(revision);
      if (!publish || !props.canCommit) return status.setMessage('saved');
      await publishSaved(revision);
    });
  return {
    publish,
    setPublish,
    message,
    setMessage,
    save,
    confirmed,
    ...saveAvailability(session, confirmed),
  };
}
