/** Present the saved authoring projection in the inspector using the editor's protected context. */
import { createPortal } from 'react-dom';
import type { ModelSqlContextResponse } from '@dvt/contracts';
import { MonacoCodeViewer } from '../../../components/monaco/MonacoCodeViewer';
import { monacoVisualClasses } from '../../../components/monaco/monacoVisualTokens';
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
    <MonacoCodeViewer
      ariaLabel={copy.savedSql}
      loadingLabel={copy.loading}
      containerClassName={monacoVisualClasses.surface}
      language="sql"
      value={context.sql}
    />,
    host
  );
}
