/** Project opt-in edits strictly from the failed statement and its current connected sources. */
import type { WorkspaceSqlFailure } from '@dvt/contracts';
import type { CanonicalNode } from '../../types/canonical';
import type { SqlWorksheetConnection, SqlWorksheetInsertion } from './sqlWorksheet.types';
import { readSqlWorksheetSource, sameSqlConnection } from './sqlWorksheetInsertions';
import { readSqlWorksheetIdentifier } from './sqlWorksheetSelect';
import { hasStaleExecution, type SqlWorksheetState } from './sqlWorksheetState';

export type SqlRelationRepair = Readonly<{
  sql: string;
  insertion: Extract<SqlWorksheetInsertion, { kind: 'table' }>;
}>;

function currentFailure(state: SqlWorksheetState, connection: SqlWorksheetConnection) {
  if (connection.type !== 'postgres' || connection.id !== state.connectionId) return null;
  if (state.pending || state.failure) return null;
  if (hasStaleExecution(state)) return null;
  return state.execution?.status === 'failed' ? state.execution : null;
}

function readFailedIdentifier(sql: string, error: WorkspaceSqlFailure) {
  const { startOffset, endOffset } = error.diagnostics?.[0] ?? {};
  if (startOffset == null || endOffset == null) return null;
  if (startOffset < 0 || endOffset > sql.length) return null;
  const name = readSqlWorksheetIdentifier(sql.slice(startOffset, endOffset));
  if (name == null) return null;
  return { name, before: sql.slice(0, startOffset), after: sql.slice(endOffset) };
}

export function projectSqlWorksheetRepairs(
  state: SqlWorksheetState,
  connection: SqlWorksheetConnection,
  nodes: readonly CanonicalNode[]
): readonly SqlRelationRepair[] {
  const failed = currentFailure(state, connection);
  if (failed?.error.code !== 'undefined_table') return [];
  const token = readFailedIdentifier(state.sql, failed.error);
  if (!token) return [];
  const choices = new Map<string, SqlRelationRepair>();
  for (const node of nodes) {
    const insertion = readSqlWorksheetSource(node, connection.database);
    if (insertion?.name !== token.name) continue;
    if (!sameSqlConnection(insertion.connectionRef, failed.connectionRef)) continue;
    choices.set(insertion.fragment, {
      insertion,
      sql: token.before + insertion.fragment + token.after,
    });
  }
  return [...choices.values()];
}
