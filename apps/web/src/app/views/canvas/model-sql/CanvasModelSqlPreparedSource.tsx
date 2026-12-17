/** Present the saved authoring projection in the inspector using the editor's protected context. */
import { createPortal } from 'react-dom';
import type { ModelSqlContextResponse } from '@dvt/contracts';
import { CanvasSqlOutputViewer } from '../CanvasSqlPresentationResult';
import type { ModelSqlCopy } from './modelSqlCopy';

export function CanvasModelSqlPreparedSource({
  host,
  context,
  canvasId,
  nodeId,
  copy,
}: Readonly<{
  host?: HTMLDivElement | null;
  context: ModelSqlContextResponse | null;
  canvasId: string;
  nodeId: string;
  copy: ModelSqlCopy;
}>) {
  if (host == null || context?.sql == null) return null;
  if (context.canvasId !== canvasId || context.transformNodeId !== nodeId) return null;
  return createPortal(
    <CanvasSqlOutputViewer
      result={{ sql: context.sql }}
      label={copy.savedSql}
      loadingLabel={copy.loading}
    />,
    host
  );
}
