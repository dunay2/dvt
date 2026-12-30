/** Share the confirmed draft, paginated history and guarded native Git publication across document types. */
import { useState } from 'react';
import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { sha256HexUtf8 } from '@dvt/crypto';

import { queryKeys } from '../../../queries/queryKeys';
import {
  useWorkspaceFileHistoryQuery,
  useWorkspaceFileVersionQueries,
  useWorkspaceQueryContext,
} from '../../../queries/workspaceQueries';
import { useWorkspaceFileVersionCommandPort } from '../../../services/AppServicesContext';
import {
  resolveGraphDraftAuthoringCanvasId,
  type CanvasAuthoringDraftReadModel,
} from '../canvasDraftReadModel';
import { projectPath } from './modelVersionTargets';

export function useNativeVersionRecord() {
  const { layoutKey } = useWorkspaceQueryContext();
  const { data } = useQuery<CanvasAuthoringDraftReadModel>({
    queryKey: queryKeys.workspace.forLayout(layoutKey).graphDraft(),
    queryFn: skipToken,
    enabled: false,
  });
  const record = resolveGraphDraftAuthoringCanvasId(data) ? data?.record : null;
  return { layoutKey, record };
}

export function useNativeHistory(path: string) {
  const [selected, setSelected] = useState<string>();
  const latest = useWorkspaceFileHistoryQuery(path).data?.[0]?.commitSha;
  const revision = selected ?? latest;
  const { pages, version, scope } = useWorkspaceFileVersionQueries(path, revision);
  return { selected, setSelected, revision, pages, version, scope, latest };
}
export type NativeHistoryState = ReturnType<typeof useNativeHistory>;

export function useNativeCommit(path: string) {
  const { scope, layoutKey } = useWorkspaceQueryContext();
  const cache = useQueryClient();
  const command = useWorkspaceFileVersionCommandPort();
  return async (revision: string, message: string) => {
    const result = await command.commitFileVersion({
      scope,
      path,
      expectedContentSha256: sha256HexUtf8(revision),
      ...(message.trim() ? { message: message.trim() } : {}),
    });
    if (result.kind !== 'committed' || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(result.commitSha))
      throw new Error('Unconfirmed commit');
    const keys = queryKeys.workspace.forLayout(layoutKey);
    const queryKey =
      path === projectPath ? keys.fileHistoryRoot() : keys.fileHistory(path, ['pages']);
    await cache.invalidateQueries({ queryKey });
    return result.deduplicated ? ('same' as const) : ('committed' as const);
  };
}
