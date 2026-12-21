/**
 * Owned concern: sequence a Code user's command against one current file and one accepted plan.
 * @decision Run with parameters uses the returned compilation receipt in the same gesture.
 * @consequence Cancelled dialogs, changed files and subsequent sessions cannot submit a late plan.
 */
import type { DbtProjectGraphProjection, RunParameterOverride } from '@dvt/contracts';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FileContent } from '../../ports/workspace';
import {
  usePlansService,
  useRunsService,
  useSessionContext,
  useShellFeedback,
  useWorkspaceFilesQueryPort,
} from '../../services/AppServicesContext';
import { getApplicationLanguage } from '../../stores/applicationLanguageStore';
import { useAuthorizationStore } from '../../stores/authorizationStore';
import { useUiLayoutStore } from '../../stores/uiLayoutStore';
import type { CanvasPreviewAttempt } from '../canvas/canvasExecutionActions.types';
import {
  presentCanvasRunStartFailure,
  presentPlanRunReadiness,
} from '../canvas/canvasReadinessPresentation';
import { resolveCanvasRunAdmission } from '../canvas/canvasRuntimePolicy';
import { executeCanvasRunStartAction } from '../canvas/canvasRunStartAction';
import { canvasViewCopy } from '../canvas/copy';
import {
  compileCodeFilePlan,
  observeCodeFilePlan,
  prepareCodeFileModel,
  verifyCodeFilePlanRevision,
} from './codeFileModelPlan';
import { codeModelCommandPolicy } from './codeModelCommandPolicy';
import { resolveCodeModelCommandCopy } from './codeViewCopy';

type Command = 'compile' | 'execute';
type RunOutcome =
  Readonly<{ runId: string; retryOf?: never }> | Readonly<{ runId?: never; retryOf: string }>;

export function useCodeModelExecution({
  file,
  project,
  modelId,
  synchronized,
}: Readonly<{
  file: FileContent;
  project: DbtProjectGraphProjection;
  modelId: string;
  synchronized: boolean;
}>) {
  const model = useMemo(() => prepareCodeFileModel(project, modelId), [project, modelId]);
  const [accepted, setAccepted] = useState<CanvasPreviewAttempt | null>(null);
  const [phase, setPhase] = useState<'idle' | 'compiling' | 'running'>('idle');
  const [receipt, setReceipt] = useState<RunOutcome>();
  const retryOf = receipt?.retryOf;
  const recovering = retryOf !== undefined;
  const [dialog, setDialog] = useState<Command | 'parameters' | null>(null);
  const [overrides, setOverrides] = useState<RunParameterOverride[]>();
  const generation = useRef(0);
  const busy = useRef(false);
  useLayoutEffect(
    () => () => {
      generation.current++;
    },
    []
  );
  const permissions = useAuthorizationStore((state) => state.userPermissions);
  const sessionContext = useSessionContext();
  const workspaceFilesQuery = useWorkspaceFilesQueryPort();
  const plansService = usePlansService();
  const runsService = useRunsService();
  const feedback = useShellFeedback();
  const scope = sessionContext.getWorkspaceScopeSnapshot();
  const runAdmission = () =>
    resolveCanvasRunAdmission({
      permissionGranted: useAuthorizationStore.getState().userPermissions.canRun,
      executionAvailable: project.capabilities.canRun,
      draftBarrier: synchronized ? null : 'saving',
    });
  const admission = runAdmission();
  const readiness = observeCodeFilePlan(model, admission, accepted);
  const { available, parameterized, canCompile, compileForExecution, canExecute } =
    codeModelCommandPolicy({
      model,
      admission,
      readiness,
      synchronized,
      canPlan: permissions.canPlan,
      idle: phase === 'idle',
      recovering,
    });
  const inspectDbtModel =
    permissions.canBrowseFiles && modelId.startsWith('model.')
      ? { uniqueId: modelId, fileSha256: file.contentSha256 }
      : undefined;

  async function compileAttempt(
    command: Command,
    values: RunParameterOverride[],
    verify: () => ReturnType<typeof verifyCodeFilePlanRevision>,
    current: () => boolean
  ): Promise<CanvasPreviewAttempt | null> {
    setReceipt(undefined);
    setAccepted(null);
    setPhase('compiling');
    const result = await compileCodeFilePlan({
      model,
      sessionContext,
      plansService,
      canPlan: canCompile,
      ...(command === 'compile' && inspectDbtModel && { inspectDbtModel }),
      overrides: values,
      verify,
    });
    if (!current()) return null;
    if (!result.ok) {
      feedback.error(result.message);
      return null;
    }
    const attempt = { draftSignature: result.draftSignature, outcome: result.previewOutcome };
    setAccepted(attempt);
    const observed = observeCodeFilePlan(model, runAdmission(), attempt);
    if (attempt.outcome.kind !== 'accepted') {
      feedback.error(presentPlanRunReadiness(observed).summary);
      return null;
    }

    if (command === 'compile') {
      feedback.success(canvasViewCopy.planCreatedMessage);
      setDialog(null);
      return null;
    }
    return attempt;
  }

  async function runAttempt(
    attempt: CanvasPreviewAttempt | null,
    verify: () => ReturnType<typeof verifyCodeFilePlanRevision>,
    current: () => boolean
  ): Promise<void> {
    // Parameterized Preview already re-read the file after receiving this exact plan.
    if (!compileForExecution) await verify();
    if (!current()) return;
    setPhase('running');
    if (!recovering) setReceipt(undefined);
    setDialog(null);
    const result = await executeCanvasRunStartAction({
      observeReadiness: () => observeCodeFilePlan(model, runAdmission(), attempt),
      runsService,
      sessionContext,
      ...(retryOf !== undefined && { retryOf }),
    });
    if (!current()) return;
    if (!result.ok) {
      setReceipt(
        result.failure.kind === 'receipt-unavailable'
          ? { retryOf: result.failure.attemptId }
          : undefined
      );
      feedback.error(presentCanvasRunStartFailure(result.failure).message);
      return;
    }
    useUiLayoutStore.getState().showBottomDrawer();
    feedback.success(canvasViewCopy.runStartedMessage);
    setReceipt({ runId: result.runId });
  }

  const canSubmit = (command: Command) =>
    !busy.current && { compile: canCompile, execute: canExecute }[command];

  async function submit(command: Command, values: RunParameterOverride[]) {
    if (!canSubmit(command)) return;
    busy.current = true;
    const token = ++generation.current;
    const current = () => token === generation.current;
    const verify = () =>
      verifyCodeFilePlanRevision({
        file,
        scope,
        authorityBinding: project.authorityBinding,
        workspaceFilesQuery,
        sessionContext,
        isCurrent: current,
      });
    try {
      const attempt =
        command === 'compile' || compileForExecution
          ? await compileAttempt(command, values, verify, current)
          : accepted;
      if (attempt) await runAttempt(attempt, verify, current);
    } catch (error) {
      if (current()) reportFailure(error);
    } finally {
      finishAttempt(current);
    }
  }
  function reportFailure(error: unknown): void {
    if (!recovering) setAccepted(null);
    feedback.error(resolveCodeModelCommandError(error));
  }

  function finishAttempt(current?: () => boolean): void {
    if (current && !current()) return;
    busy.current = false;
    setPhase('idle');
  }
  function cancel() {
    generation.current++;
    finishAttempt();
    setDialog(null);
  }
  async function request(command: Command) {
    if (!canSubmit(command)) return;
    if (parameterized && overrides === undefined) setDialog(command);
    else await submit(command, overrides ?? []);
  }
  return {
    compile: () => request('compile'),
    execute: () => request('execute'),
    configureParameters: () => {
      if (parameterized && canSubmit('compile')) setDialog('parameters');
    },
    canCompile,
    canExecute,
    phase,
    runId: receipt?.runId,
    recovering,
    compiled: readiness.status === 'ready',
    canInspectSql: Boolean(inspectDbtModel),
    modelSql: accepted?.outcome.kind === 'accepted' ? accepted.outcome.dbtModelSql : undefined,
    parameterized,
    unavailable: !available || !permissions.canRun,
    blockedReason:
      model.parameters === null
        ? resolveCodeModelCommandCopy(getApplicationLanguage()).conflict
        : presentPlanRunReadiness(readiness).summary,
    parameters: model.parameters,
    environmentId: scope.environmentId,
    overrides: overrides ?? [],
    dialog,
    cancel,
    confirm: async (values: RunParameterOverride[]) => {
      if (!dialog || busy.current) return;
      setOverrides(values);
      if (dialog !== 'parameters') return submit(dialog, values);
      if (JSON.stringify(values) !== JSON.stringify(overrides)) setAccepted(null);
      setDialog(null);
    },
  };
}

function resolveCodeModelCommandError(error: unknown): string {
  return error instanceof Error ? error.message : canvasViewCopy.runFailedMessage;
}
