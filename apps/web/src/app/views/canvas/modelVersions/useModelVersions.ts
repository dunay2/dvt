/** Keep Git reads, publication and review bound to the confirmed workspace revision. */
import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';
import { queryKeys } from '../../../queries/queryKeys';
import {
  useWorkspaceFileHistoryQuery,
  useWorkspaceFileVersionQueries,
  useWorkspaceQueryContext,
} from '../../../queries/workspaceQueries';
import { useWorkspaceFileVersionCommandPort } from '../../../services/AppServicesContext';
import { useScopedFileOperation } from '../../code/useScopedFileOperation';
import { canvasProjectSnapshot } from '../canvasProjectSnapshot';
import type { CanvasAuthoringDraftRecord } from '../canvasDraftReadModel';
import { projectPath, readNativeVersion } from './modelVersion';

export type ReviewTarget = Readonly<{
  path: string;
  record: CanvasAuthoringDraftRecord;
  durable: boolean;
  writable: boolean;
  apply?: (file: File) => void;
  close: () => void;
}>;
type PreviewInput = Parameters<typeof readNativeVersion>[0];
function preview(input: PreviewInput) {
  try {
    const result = readNativeVersion(input);
    const format = (value: unknown) => JSON.stringify(JSON.parse(jcsCanonicalize(value)), null, 2);
    const original = format(result.original);
    const current = format(result.current);
    return { ...result, original, current, changed: original !== current };
  } catch {
    return null;
  }
}

function useNativeHistory({ record, path }: ReviewTarget) {
  const [selected, setSelected] = useState<string>();
  const latest = useWorkspaceFileHistoryQuery(path).data?.[0]?.commitSha;
  const revision = selected ?? latest;
  const { pages, version, scope } = useWorkspaceFileVersionQueries(path, revision);
  const content = version.data?.content;
  const review = useMemo(
    () =>
      content === undefined ? undefined : preview({ scope, draft: record.draft, path, content }),
    [scope, record.draft, path, content]
  );
  return { selected, setSelected, revision, review, pages, version, scope, latest };
}

function usePublication({ record, path }: ReviewTarget, reset: () => void) {
  const { scope, layoutKey } = useWorkspaceQueryContext();
  const cache = useQueryClient();
  const command = useWorkspaceFileVersionCommandPort();
  const status = useScopedFileOperation<'committed' | 'same'>(scope);
  const [message, setMessage] = useState('');
  const commit = () =>
    status.perform(async () => {
      const result = await command.commitFileVersion({
        scope,
        path,
        expectedContentSha256: sha256HexUtf8(record.revision),
        ...(message.trim() ? { message: message.trim() } : {}),
      });
      if (result.kind !== 'committed' || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(result.commitSha))
        throw new Error('Unconfirmed commit');
      const keys = queryKeys.workspace.forLayout(layoutKey);
      const queryKey =
        path === projectPath ? keys.fileHistoryRoot() : keys.fileHistory(path, ['pages']);
      await cache.invalidateQueries({ queryKey });
      if (!status.current()) return;
      reset();
      setMessage('');
      status.setMessage(result.deduplicated ? 'same' : 'committed');
    });
  return { status, message, setMessage, commit };
}

export function useModelVersions(target: ReviewTarget) {
  const history = useNativeHistory(target);
  const publication = usePublication(target, () => history.setSelected(undefined));
  const [prepared, setPrepared] = useState<string>();
  const { record, durable, apply } = target;
  const { revision, review, scope } = history;
  const token = JSON.stringify([record.revision, revision]);
  const ready = durable && prepared === token;
  function confirm() {
    if (!ready || !publication.status.current()) return;
    if (!apply || !review) return;
    const { contents, fileName } = canvasProjectSnapshot.exportFile({
      record: { ...record, draft: review.draft },
      workspaceScope: scope,
      exportedAt: new Date().toISOString(),
    });
    apply(new File([contents], fileName, { type: 'application/json' }));
    target.close();
  }
  return {
    ...history,
    ...publication,
    prepared,
    ready,
    confirm,
    prepare: () => setPrepared(token),
    discard: () => setPrepared(undefined),
  };
}
export type ModelVersionsState = ReturnType<typeof useModelVersions>;
