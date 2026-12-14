/** Present the saved authoring projection in the inspector using the editor's protected context. */
import { useState } from 'react';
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
  const principal = useAuthorizationStore((state) => state.principalId);
  if (host == null || context?.sql == null) return null;
  if (context.canvasId !== canvasId || context.transformNodeId !== nodeId) return null;
  const viewer = (
    <CanvasSqlOutputViewer
      result={{ sql: context.sql }}
      label={copy.savedSql}
      loadingLabel={copy.loading}
    />
  );
  const source = context.worksheetOrigin;
  if (!source || source.principalId !== principal) return createPortal(viewer, host);
  return createPortal(
    <CompareImportedSql
      key={JSON.stringify([scopeKey, canvasId, nodeId, source.revision])}
      original={source.sql}
      saved={context.sql}
      copy={copy}
    >
      {viewer}
    </CompareImportedSql>,
    host
  );
}

function CompareImportedSql({
  original,
  saved,
  copy,
  children,
}: Readonly<{
  original: string;
  saved: string;
  copy: ModelSqlCopy;
  children: JSX.Element;
}>) {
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
