/** Execute one SQL buffer through the authorized Canvas or workspace rail. */
import {
  ExecuteWorkspaceSqlRequestSchema,
  type ModelSqlContextResponse,
  type TransformSqlDraftDataSampleRequest,
} from '@dvt/contracts';
import {
  CanvasModelSqlQueryError,
  type ICanvasModelSqlQueryPort,
} from '../../../ports/canvasModelSql';
import { SqlWorksheetQueryError, type ISqlWorksheetPort } from '../../../ports/sqlWorksheet';

function needsWorkspaceExecution(error: unknown): boolean {
  if (!(error instanceof CanvasModelSqlQueryError)) return false;
  return (
    error.reason === 'unavailable' &&
    error.details?.code === 'workspace_sql_required' &&
    error.details.status === 422
  );
}

export async function executeModelSql({
  input,
  context,
  query,
  workspace,
  signal,
}: Readonly<{
  input: TransformSqlDraftDataSampleRequest;
  context: ModelSqlContextResponse;
  query: ICanvasModelSqlQueryPort;
  workspace?: ISqlWorksheetPort;
  signal: AbortSignal;
}>) {
  try {
    return await query.preview(input, signal);
  } catch (error) {
    if (workspace == null || context.connectionRef == null) throw error;
    if (!needsWorkspaceExecution(error)) throw error;
    signal.throwIfAborted();
    return executeWorkspaceSql(workspace, context.connectionRef.connectionId, input, signal);
  }
}

async function executeWorkspaceSql(
  workspace: ISqlWorksheetPort,
  connectionId: string,
  { sql, limit }: TransformSqlDraftDataSampleRequest,
  signal: AbortSignal
) {
  const request = ExecuteWorkspaceSqlRequestSchema.safeParse({ connectionId, sql, limit });
  if (!request.success) throw new CanvasModelSqlQueryError('contract');
  try {
    return await workspace.execute(request.data, signal);
  } catch (error) {
    if (error instanceof SqlWorksheetQueryError) throw new CanvasModelSqlQueryError(error.reason);
    throw error;
  }
}
