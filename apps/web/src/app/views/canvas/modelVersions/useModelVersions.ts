/** Keep Git reads, publication and review bound to the confirmed workspace revision. */
import { useMemo, useState } from 'react';
import { changedFields } from './modelVersionDiff';
import { useNativeHistory, useNativeCommit } from './useNativeVersions';
import { useWorkspaceQueryContext } from '../../../queries/workspaceQueries';
import { useScopedFileOperation } from '../../code/useScopedFileOperation';
import { canvasProjectSnapshot } from '../canvasProjectSnapshot';
import type { CanvasAuthoringDraftRecord } from '../canvasDraftReadModel';
import { readNativeVersion } from './modelVersion';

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
    const fields = changedFields(result.current, result.original);
    return { draft: result.draft, fields, changed: fields.length > 0 };
  } catch {
    return null;
  }
}

function useReview({ record, path }: ReviewTarget) {
  const history = useNativeHistory(path);
  const { version, scope } = history;
  const content = version.data?.content;
  const review = useMemo(
    () =>
      content === undefined ? undefined : preview({ scope, draft: record.draft, path, content }),
    [scope, record.draft, path, content]
  );
  return { ...history, review };
}

function usePublication({ record, path }: ReviewTarget, reset: () => void) {
  const { scope } = useWorkspaceQueryContext();
  const publish = useNativeCommit(path);
  const status = useScopedFileOperation<'committed' | 'same'>(scope);
  const [message, setMessage] = useState('');
  const commit = () =>
    status.perform(async () => {
      const outcome = await publish(record.revision, message);
      if (!status.current()) return;
      reset();
      setMessage('');
      status.setMessage(outcome);
    });
  return { status, message, setMessage, commit };
}

export function useModelVersions(target: ReviewTarget) {
  const history = useReview(target);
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
