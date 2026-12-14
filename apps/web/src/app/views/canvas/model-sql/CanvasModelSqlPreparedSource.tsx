/** Present the saved authoring projection in the inspector using the editor's protected context. */
import { useState } from 'react';
import { skipToken, useQuery } from '@tanstack/react-query';
import { principalQueryKey, queryKeys } from '../../../queries/queryKeys';
import { useAuthorizationStore } from '../../../stores/authorizationStore';
import { Button } from '../../../components/ui/button';
import { createPortal } from 'react-dom';
import type { ModelSqlContextResponse } from '@dvt/contracts';
import { CanvasSqlOutputViewer } from '../CanvasSqlPresentationResult';
import type { ModelSqlCopy } from './modelSqlCopy';

export function CanvasModelSqlPreparedSource({
  host,
  scopeKey,
  context,
  canvasId,
  nodeId,
  copy,
}: Readonly<{
  scopeKey?: string;
  host?: HTMLDivElement | null;
  context: ModelSqlContextResponse | null;
  canvasId: string;
  nodeId: string;
  copy: ModelSqlCopy;
}>) {
  if (host == null || context?.sql == null) return null;
  if (context.canvasId !== canvasId || context.transformNodeId !== nodeId) return null;
  const viewer = (
    <CanvasSqlOutputViewer
      result={{ sql: context.sql }}
      label={copy.savedSql}
      loadingLabel={copy.loading}
    />
  );
  if (!scopeKey) return createPortal(viewer, host);
  return createPortal(
    <CompareImportedSql
      key={JSON.stringify([scopeKey, canvasId, nodeId])}
      sourceKey={queryKeys.workspace.forLayout(scopeKey).importedModelSql(canvasId, nodeId)}
      saved={context.sql}
      copy={copy}
    >
      {viewer}
    </CompareImportedSql>,
    host
  );
}

function CompareImportedSql({
  sourceKey,
  saved,
  copy,
  children,
}: Readonly<{
  sourceKey: readonly string[];
  saved: string;
  copy: ModelSqlCopy;
  children: JSX.Element;
}>) {
  const principal = useAuthorizationStore((state) => state.principalId);
  const { data: original } = useQuery<string>({
    queryKey: principalQueryKey(sourceKey, principal),
    queryFn: skipToken,
  });
  const [compare, setCompare] = useState(false);
  if (!original || original === saved) return children;
  return (
    <>
      <Button size="sm" variant="ghost" aria-pressed={compare} onClick={() => setCompare(!compare)}>
        {compare ? copy.savedSql : copy.compareSql}
      </Button>
      {compare ? (
        <section aria-label={copy.importedSql}>
          <strong>{copy.importedSql}</strong>
          <CanvasSqlOutputViewer
            result={{ sql: original }}
            label={copy.importedSql}
            loadingLabel={copy.loading}
          />
        </section>
      ) : null}
      {compare ? <strong>{copy.savedSql}</strong> : null}
      {children}
    </>
  );
}
