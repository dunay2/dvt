/** Keep the local SQL buffer separate from captured execution and history receipts. */
import { WORKSPACE_SQL_DEFAULT_LIMIT, WORKSPACE_SQL_MAX_LIMIT } from '@dvt/contracts';
import type {
  ExecuteWorkspaceSqlResponse,
  WorkspaceSqlExecution,
  WorkspaceSqlResult,
} from '@dvt/contracts';
import type { SqlWorksheetFailure } from '../../ports/sqlWorksheet';
import type { SqlWorksheetInsertion } from './sqlWorksheet.types';
import { retainSqlWorksheetInsertions } from './sqlWorksheetInsertions';
import type { SqlWorksheetDraftFields } from './sqlWorksheetDraftStore';

export type SqlWorksheetState = Readonly<{
  sql: string;
  connectionId: string | null;
  limit: number;
  insertions: readonly SqlWorksheetInsertion[];
  pending: Readonly<{ id: number; kind: 'execute' | 'restore' }> | null;
  execution: WorkspaceSqlExecution | null;
  result: WorkspaceSqlResult | null;
  failure: SqlWorksheetFailure | null;
  previousSample?: Readonly<{ execution: WorkspaceSqlExecution; result: WorkspaceSqlResult }>;
  failedAttempt?: number;
}>;

type RequestFinished = Readonly<{
  type: 'request-finished';
  id: number;
  outcome:
    | Readonly<{ kind: 'result'; response: ExecuteWorkspaceSqlResponse }>
    | Readonly<{ kind: 'restored'; execution: WorkspaceSqlExecution }>
    | Readonly<{ kind: 'failure'; reason: SqlWorksheetFailure }>;
}>;

export type SqlWorksheetEvent =
  | Readonly<{ type: 'text'; sql: string }>
  | Readonly<{ type: 'connection'; id: string | null }>
  | Readonly<{ type: 'limit'; value: number }>
  | Readonly<{ type: 'transfer'; draft: SqlWorksheetDraftFields }>
  | Readonly<{ type: 'inserted'; sql: string; insertion: SqlWorksheetInsertion }>
  | Readonly<{ type: 'request-start'; id: number; kind: 'execute' | 'restore' }>
  | Readonly<{ type: 'request-stop' }>
  | RequestFinished;

export type WorksheetChange = 'sql' | 'connection' | 'rowLimit';
export function hasStaleExecution(state: Omit<SqlWorksheetState, 'insertions'>): boolean {
  return worksheetChanges(state).length > 0;
}

export function worksheetChanges({
  execution,
  sql,
  connectionId,
  limit,
}: Omit<SqlWorksheetState, 'insertions'>): WorksheetChange[] {
  const changes: WorksheetChange[] = [];
  if (!execution) return changes;
  if (execution.sql !== sql) changes.push('sql');
  if (execution.connectionRef.connectionId !== connectionId) changes.push('connection');
  if (execution.limit !== limit) changes.push('rowLimit');
  return changes;
}

export function createSqlWorksheetState(draft?: SqlWorksheetDraftFields): SqlWorksheetState {
  return {
    sql: '',
    connectionId: null,
    limit: WORKSPACE_SQL_DEFAULT_LIMIT,
    insertions: [],
    pending: null,
    execution: null,
    result: null,
    failure: null,
    ...draft,
  };
}

export function projectRestoredSqlWorksheet(
  state: SqlWorksheetState,
  execution: WorkspaceSqlExecution
): SqlWorksheetState {
  return {
    ...state,
    pending: null,
    sql: execution.sql,
    connectionId: execution.connectionRef.connectionId,
    limit: execution.limit,
    execution,
    result: null,
    insertions: [],
    previousSample: undefined,
    failedAttempt: undefined,
    failure: null,
  };
}

function previousSample(state: SqlWorksheetState) {
  if (state.execution?.status === 'succeeded' && state.result)
    return { execution: state.execution, result: state.result };
  return state.previousSample;
}

function completeSqlWorksheetRequest(
  state: SqlWorksheetState,
  event: RequestFinished
): SqlWorksheetState {
  if (state.pending?.id !== event.id) return state;
  const outcome = event.outcome;
  if (outcome.kind === 'failure')
    return {
      ...state,
      pending: null,
      failure: outcome.reason,
      failedAttempt: event.id,
      previousSample: outcome.reason === 'unavailable' ? state.previousSample : undefined,
    };
  if (outcome.kind === 'result')
    return {
      ...state,
      pending: null,
      previousSample:
        outcome.response.execution.status === 'failed' ? state.previousSample : undefined,
      execution: outcome.response.execution,
      result: outcome.response.result ?? null,
      failure: null,
    };
  return projectRestoredSqlWorksheet(state, outcome.execution);
}

function changeSqlWorksheetLimit(state: SqlWorksheetState, value: number): SqlWorksheetState {
  if (!Number.isInteger(value)) return state;
  if (value < 1 || value > WORKSPACE_SQL_MAX_LIMIT) return state;
  return { ...state, limit: value };
}

function editSqlWorksheetBuffer(
  state: SqlWorksheetState,
  sql: string,
  insertions: readonly SqlWorksheetInsertion[]
): SqlWorksheetState {
  return {
    ...state,
    sql,
    insertions,
    pending: state.pending?.kind === 'restore' ? null : state.pending,
  };
}

export function reduceSqlWorksheetState(
  state: SqlWorksheetState,
  event: SqlWorksheetEvent
): SqlWorksheetState {
  switch (event.type) {
    case 'transfer':
      return createSqlWorksheetState(event.draft);
    case 'text':
      return editSqlWorksheetBuffer(
        state,
        event.sql,
        retainSqlWorksheetInsertions(event.sql, state.insertions)
      );
    case 'connection':
      return {
        ...state,
        connectionId: event.id,
        previousSample: undefined,
        failedAttempt: undefined,
        pending: null,
        execution: null,
        result: null,
        failure: null,
      };
    case 'limit':
      return changeSqlWorksheetLimit(state, event.value);
    case 'inserted':
      return editSqlWorksheetBuffer(state, event.sql, [
        ...retainSqlWorksheetInsertions(event.sql, state.insertions),
        event.insertion,
      ]);
    default:
      return reduceRequest(state, event);
  }
}

function reduceRequest(
  state: SqlWorksheetState,
  event: Extract<SqlWorksheetEvent, { type: `request-${string}` }>
): SqlWorksheetState {
  switch (event.type) {
    case 'request-start':
      return {
        ...state,
        pending: { id: event.id, kind: event.kind },
        previousSample: previousSample(state),
        failedAttempt: undefined,
        execution: null,
        result: null,
        failure: null,
      };
    case 'request-stop':
      return {
        ...state,
        pending: null,
        previousSample: undefined,
        failedAttempt: undefined,
        execution: null,
        result: null,
        failure: null,
      };
    case 'request-finished':
      return completeSqlWorksheetRequest(state, event);
  }
}
