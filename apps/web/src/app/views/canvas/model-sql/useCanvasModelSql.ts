/** Coordinate an explicit SQL buffer transaction with existing query and Model command ports. */
import { useEffect, useReducer, useRef } from 'react';
import {
  MODEL_SQL_MAX_LENGTH,
  type ModelSqlCompilationResponse,
  type ModelSqlContextResponse,
} from '@dvt/contracts';

import type {
  ICanvasModelSqlQueryPort,
  ModelSqlFailure,
  ModelSqlFailureDetails,
} from '../../../ports/canvasModelSql';
import type { CanonicalNode } from '../../../types/canonical';
import type { ISqlWorksheetPort } from '../../../ports/sqlWorksheet';
import type { CanvasModelPreviewPreparation } from '../canvasDraftLifecycle.types';
import type {
  CanvasRelationalTreeAuthoringContract,
  CanvasRelationalTreeApplyResult,
  CanvasModelLayoutCapture,
} from '../canvasRelationalTreeWorkbench.types';
import type { CanvasRelationalTreeWorkbenchHandle } from '../useCanvasRelationalTreeWorkbenchHandle';
import {
  initialModelSqlDraft,
  modelSqlDraftReducer,
  hasModelSqlChanges,
  currentModelSqlAnalysis,
} from './modelSqlDraftState';
import { compileWithCurrentModelSqlContext, useModelSqlAnalysis } from './useModelSqlAnalysis';
import { applyModelSqlProposal, useModelSqlApplyCommand } from './modelSqlApplyCommand';
import { executeModelSql } from './modelSqlExecution';

function hasCanvasModelSqlVisualConflict(
  visual: React.RefObject<CanvasRelationalTreeWorkbenchHandle>,
  setProblem: (value: 'conflict') => void
): boolean {
  if (!visual.current?.hasUnappliedChanges) return false;
  setProblem('conflict');
  return true;
}

function isCurrentCanvasModelSqlProposal(
  proposal: ModelSqlCompilationResponse | null,
  sql: string,
  currentSql: string
): proposal is Extract<ModelSqlCompilationResponse, { status: 'valid' }> {
  return proposal?.status === 'valid' && currentSql === sql;
}

export function useCanvasModelSql(
  args: Readonly<{
    canvasId: string;
    node: CanonicalNode;
    revision: string;
    open: boolean;
    query?: ICanvasModelSqlQueryPort;
    workspace?: ISqlWorksheetPort;
    authoring?: CanvasRelationalTreeAuthoringContract;
    visual: React.RefObject<CanvasRelationalTreeWorkbenchHandle>;
    preparePreview?: CanvasModelPreviewPreparation;
    onOpenData: () => void;
    onApplyingChange?: (applying: boolean) => void;
    captureGeneratedLayout?: CanvasModelLayoutCapture;
  }>
) {
  const [state, dispatch] = useReducer(modelSqlDraftReducer, initialModelSqlDraft);
  const latest = useRef(state);
  latest.current = state;
  const request = useModelSqlAnalysis(args.revision);
  // A synchronous graph notification can arrive before React ever paints the pending state.
  const deferredRead = useRef(false);
  const [resume, resumeRead] = useReducer((version: number) => version + 1, 0);
  const command = useModelSqlApplyCommand((applying) => {
    args.onApplyingChange?.(applying);
    if (!applying && deferredRead.current) {
      deferredRead.current = false;
      resumeRead();
    }
  });
  request.observeBuffer(state.sql);
  const target = { canvasId: args.canvasId, transformNodeId: args.node.id };
  const lastRevision = useRef(args.revision);
  const [problem, setProblem] = useReducer(
    (_old: 'conflict' | 'applyFailed' | null, value: 'conflict' | 'applyFailed' | null) => value,
    null
  );
  useEffect(() => {
    if (lastRevision.current === args.revision) return;
    lastRevision.current = args.revision;
    dispatch({ type: 'invalidate' });
  }, [args.revision]);
  const fail = (reason: ModelSqlFailure, details?: ModelSqlFailureDetails) =>
    dispatch({ type: 'failure', reason, details });
  const loadContext = async () => {
    if (args.query == null || command.isApplying()) return;
    dispatch({ type: 'pending', action: 'context' });
    await request.run(
      null,
      async (signal, current) => {
        const saved = await args.preparePreview?.();
        if (saved != null && !saved.ok) throw new Error('Model save was rejected.');
        const context = await args.query!.context(target, signal);
        if (current()) dispatch({ type: 'context', context });
        return context;
      },
      fail
    );
  };
  useEffect(() => {
    deferredRead.current = args.open && command.isApplying();
    if (args.open && !deferredRead.current) void loadContext();
  }, [args.open, args.revision, resume]);

  const perform = async (
    action: 'validate' | 'execute' | 'generate'
  ): Promise<ModelSqlCompilationResponse | null> => {
    const sql = latest.current.sql;
    if (
      args.query == null ||
      sql.trim().length === 0 ||
      sql.length > MODEL_SQL_MAX_LENGTH ||
      request.busy ||
      command.isApplying()
    )
      return null;
    setProblem(null);
    dispatch({ type: 'pending', action: action === 'generate' ? 'validate' : action });
    return request.run(
      sql,
      async (signal, current) => {
        const saved = await args.preparePreview?.();
        if (!current()) return null;
        if (saved != null && !saved.ok) throw new Error('Model save was rejected.');
        const refresh = async () => {
          const context = await args.query!.context(target, signal);
          if (current()) dispatch({ type: 'context', context });
          return context;
        };
        const context = latest.current.context ?? (await refresh());
        if (!current()) return null;
        const input = (context: ModelSqlContextResponse) => ({
          ...target,
          draftRevision: context.draftRevision,
          contextSha256: context.contextSha256,
          sql,
        });
        if (action === 'execute') {
          args.onOpenData();
          const result = await executeModelSql({
            input: {
              ...input(context),
              schemaVersion: 'canvas-transform-sql-draft-data-sample.v1',
              limit: 20,
            },
            context,
            query: args.query!,
            workspace: args.workspace,
            signal,
          });
          if (current())
            dispatch({ type: 'data', data: { sql, contextSha256: context.contextSha256, result } });
          return null;
        }
        const compile = (context: ModelSqlContextResponse) =>
          args.query!.compile(input(context), signal);
        const proposal =
          action === 'generate'
            ? await compileWithCurrentModelSqlContext(context, compile, refresh, current)
            : await compile(context);
        if (proposal == null || !current()) return null;
        dispatch({ type: 'analysis', sql, result: proposal });
        return proposal;
      },
      fail
    );
  };
  const generate = async (): Promise<CanvasRelationalTreeApplyResult | null> => {
    if (hasCanvasModelSqlVisualConflict(args.visual, setProblem)) return null;
    const sql = latest.current.sql;
    const proposal = await perform('generate');
    if (!isCurrentCanvasModelSqlProposal(proposal, sql, latest.current.sql)) return null;
    if (hasCanvasModelSqlVisualConflict(args.visual, setProblem)) return null;
    try {
      const retainLayout = args.captureGeneratedLayout?.(proposal.semanticDocument);
      const applied = await command.run((signal) =>
        applyModelSqlProposal(args.node, args.authoring, proposal, {
          signal,
          onAccepted: retainLayout,
        })
      );
      if (applied?.outcome === 'rejected') setProblem('applyFailed');
      else if (applied != null)
        dispatch({
          type: 'applied',
          sql,
          semanticSha256: proposal.semanticDocument.semanticPlan.sha256,
        });
      return applied;
    } catch {
      setProblem('applyFailed');
      return null;
    }
  };
  const pendingQuery = request.busy ? state.pending : null;
  const analysis = currentModelSqlAnalysis(state);
  return {
    state,
    analysis,
    diagnostics: state.failureDetails?.diagnostics.length
      ? state.failureDetails.diagnostics
      : (analysis?.diagnostics ?? state.context?.diagnostics ?? []),
    pending: command.applying ? 'generate' : pendingQuery,
    problem,
    dirty: hasModelSqlChanges(state),
    staleData:
      state.data != null &&
      (state.data.sql !== state.sql || state.data.contextSha256 !== state.context?.contextSha256),
    setSql: (sql: string) => {
      if (command.isApplying()) return;
      if (latest.current.pending !== 'context') request.cancel();
      request.observeBuffer(sql);
      dispatch({ type: 'text', sql });
    },
    loadContext,
    validate: () => perform('validate'),
    execute: () => perform('execute'),
    generate,
    discard: () => {
      command.cancel();
      request.cancel();
      dispatch({ type: 'discard' });
      setProblem(null);
    },
    cancel: () => {
      command.cancel();
      request.cancel();
      dispatch({ type: 'pending', action: null });
    },
  };
}
