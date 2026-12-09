/** Own lexical SQL and revision-bound receipts independently from persisted Model semantics. */
import type {
  ModelSqlContextResponse,
  ModelSqlCompilationResponse,
  ExecuteWorkspaceSqlResponse,
  TransformSqlDraftDataSampleResponse,
} from '@dvt/contracts';
import type { ModelSqlFailure, ModelSqlFailureDetails } from '../../../ports/canvasModelSql';

export type ModelSqlAction = 'context' | 'validate' | 'execute' | 'generate';
type SqlRows = Readonly<{
  sql: string;
  contextSha256: string;
  result: TransformSqlDraftDataSampleResponse | ExecuteWorkspaceSqlResponse;
}>;
export type ModelSqlDraftState = Readonly<{
  sql: string;
  baseline: string;
  acceptedSemanticSha256: string | null;
  context: ModelSqlContextResponse | null;
  analysis: Readonly<{ sql: string; result: ModelSqlCompilationResponse }> | null;
  data: SqlRows | null;
  pending: ModelSqlAction | null;
  failure: ModelSqlFailure | null;
  failureDetails: ModelSqlFailureDetails | null;
}>;
export const initialModelSqlDraft: ModelSqlDraftState = {
  sql: '',
  baseline: '',
  acceptedSemanticSha256: null,
  context: null,
  analysis: null,
  data: null,
  pending: null,
  failure: null,
  failureDetails: null,
};
type Action =
  | { type: 'text'; sql: string }
  | { type: 'context'; context: ModelSqlContextResponse }
  | { type: 'analysis'; sql: string; result: ModelSqlCompilationResponse }
  | { type: 'data'; data: SqlRows }
  | { type: 'pending'; action: ModelSqlAction | null }
  | { type: 'failure'; reason: ModelSqlFailure; details?: ModelSqlFailureDetails }
  | { type: 'applied'; sql: string; semanticSha256: string }
  | { type: 'invalidate' | 'discard' };
export function hasModelSqlChanges(state: ModelSqlDraftState) {
  return state.sql !== state.baseline;
}
export function currentModelSqlAnalysis(state: ModelSqlDraftState) {
  return state.analysis?.sql === state.sql &&
    state.analysis.result.contextSha256 === state.context?.contextSha256
    ? state.analysis.result
    : null;
}
function receiveContext(
  state: ModelSqlDraftState,
  context: ModelSqlContextResponse
): ModelSqlDraftState {
  const accepted =
    state.acceptedSemanticSha256 != null &&
    state.acceptedSemanticSha256 === context.semanticPlanSha256;
  const baseline = accepted ? state.baseline : (context.sql ?? '');
  return {
    ...state,
    context: context,
    failure: null,
    failureDetails: null,
    baseline,
    acceptedSemanticSha256: accepted ? state.acceptedSemanticSha256 : null,
    ...(!hasModelSqlChanges(state) ? { sql: baseline } : {}),
  };
}

function reduceSqlReceipt(state: ModelSqlDraftState, action: Action): ModelSqlDraftState {
  switch (action.type) {
    case 'context':
      return receiveContext(state, action.context);
    case 'analysis':
      return { ...state, analysis: { sql: action.sql, result: action.result } };
    case 'data':
      return { ...state, data: action.data };
    case 'pending':
      return { ...state, pending: action.action, failure: null, failureDetails: null };
    default:
      return state;
  }
}

export function modelSqlDraftReducer(
  state: ModelSqlDraftState,
  action: Action
): ModelSqlDraftState {
  switch (action.type) {
    case 'text':
      if (state.context == null) return { ...state, sql: action.sql };
      return { ...state, sql: action.sql, failure: null, failureDetails: null };
    case 'failure':
      return receiveFailure(state, action);
    case 'applied':
      return { ...state, baseline: action.sql, acceptedSemanticSha256: action.semanticSha256 };
    case 'invalidate':
      return { ...state, context: null, pending: null };
    case 'discard':
      return {
        ...state,
        sql: state.baseline,
        analysis: null,
        pending: null,
        failure: null,
        failureDetails: null,
      };
    default:
      return reduceSqlReceipt(state, action);
  }
}

function receiveFailure(
  state: ModelSqlDraftState,
  { reason, details }: Extract<Action, { type: 'failure' }>
): ModelSqlDraftState {
  const lostContext = state.pending === 'context' || reason === 'stale' || details?.input != null;
  return {
    ...state,
    pending: null,
    failure: reason,
    failureDetails: details ?? null,
    context: lostContext ? null : state.context,
  };
}
