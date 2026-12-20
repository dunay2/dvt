/** Owned concern: orchestrate validate-before-import interaction for one dialog session. */
import type { DbtProjectImportResult, DbtProjectSourceTableDeclaration } from '@dvt/contracts';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  DbtProjectImportFailure,
  type DbtProjectImportProblem,
  type IDbtProjectImportPort,
} from '../../ports/dbtProjectImport';
import { createBrowserIdempotencyKey } from '../../services/idempotency/createBrowserIdempotencyKey';
import {
  buildDbtProjectImportPresentationModel,
  type DbtProjectImportInteractionState,
} from './dbtProjectImportPresentationModel';

type UseDbtProjectImportControllerOptions = Readonly<{
  open: boolean;
  port: IDbtProjectImportPort;
  onImported: (
    result: DbtProjectImportResult,
    sourceTableDeclarations: readonly DbtProjectSourceTableDeclaration[]
  ) => void;
}>;

const INITIAL_STATE: DbtProjectImportInteractionState = {
  phase: 'idle',
  projectRoot: '',
  canvasId: '',
  report: null,
  result: null,
  problem: null,
};

function classifyFailure(error: unknown): DbtProjectImportProblem {
  return error instanceof DbtProjectImportFailure ? error.problem : 'unknown';
}

function createIdempotencyKey(canvasId: string): string {
  return createBrowserIdempotencyKey(`dbt-project-import:${canvasId}`);
}

type ValidationSession = Readonly<{
  operationRevision: { current: number };
  idempotencyKey: { current: string | null };
  setState: React.Dispatch<React.SetStateAction<DbtProjectImportInteractionState>>;
}>;

function useValidationReset(
  open: boolean,
  { operationRevision, idempotencyKey, setState }: ValidationSession
) {
  const invalidateAcceptedValidation = useCallback(
    (field: 'projectRoot' | 'canvasId', value: string) => {
      operationRevision.current += 1;
      idempotencyKey.current = null;
      setState((current) => ({
        ...INITIAL_STATE,
        projectRoot: field === 'projectRoot' ? value : current.projectRoot,
        canvasId: field === 'canvasId' ? value : current.canvasId,
      }));
    },
    [operationRevision, idempotencyKey, setState]
  );

  useEffect(() => {
    if (!open) {
      operationRevision.current += 1;
      idempotencyKey.current = null;
      setState(INITIAL_STATE);
    }
  }, [open, operationRevision, idempotencyKey, setState]);

  return invalidateAcceptedValidation;
}

function useInstallPackages(
  port: IDbtProjectImportPort,
  state: DbtProjectImportInteractionState,
  { operationRevision, idempotencyKey, setState }: ValidationSession
) {
  return useCallback(async () => {
    const projectRoot = state.projectRoot.trim();
    if (!projectRoot) return;
    const revision = ++operationRevision.current;
    idempotencyKey.current = null;
    const initial = { ...INITIAL_STATE, projectRoot, canvasId: state.canvasId };
    setState({ ...initial, phase: 'installing' });
    try {
      const installation = await port.installPackages({
        schemaVersion: 'install-dbt-project-packages-command.v1',
        projectRoot,
      });
      if (operationRevision.current === revision)
        setState({ ...initial, phase: 'installed', installation });
    } catch (error) {
      if (operationRevision.current === revision)
        setState({ ...initial, phase: 'failed', problem: classifyFailure(error) });
    }
  }, [port, state.projectRoot, state.canvasId, operationRevision, idempotencyKey, setState]);
}

function useImportValidation(open: boolean, port: IDbtProjectImportPort) {
  const [state, setState] = useState<DbtProjectImportInteractionState>(INITIAL_STATE);
  const operationRevision = useRef(0);
  const idempotencyKey = useRef<string | null>(null);

  const invalidateAcceptedValidation = useValidationReset(open, {
    operationRevision,
    idempotencyKey,
    setState,
  });

  const installPackages = useInstallPackages(port, state, {
    operationRevision,
    idempotencyKey,
    setState,
  });
  const validateProject = useCallback(async () => {
    const projectRoot = state.projectRoot.trim();
    const canvasId = state.canvasId.trim();
    if (projectRoot.length === 0 || canvasId.length === 0) {
      return;
    }

    const revision = operationRevision.current + 1;
    operationRevision.current = revision;
    idempotencyKey.current = null;
    setState((current) => ({
      ...current,
      projectRoot,
      canvasId,
      phase: 'validating',
      report: null,
      result: null,
      problem: null,
    }));

    try {
      const report = await port.validateProject({
        schemaVersion: 'validate-dbt-project-import-request.v1',
        projectRoot,
      });
      if (operationRevision.current !== revision) {
        return;
      }
      if (report.status === 'accepted') {
        idempotencyKey.current = createIdempotencyKey(canvasId);
      }
      setState((current) => ({
        ...current,
        phase: report.status,
        report,
        result: null,
        problem: null,
      }));
    } catch (error) {
      if (operationRevision.current !== revision) {
        return;
      }
      setState((current) => ({
        ...current,
        phase: 'failed',
        report: null,
        result: null,
        problem: classifyFailure(error),
      }));
    }
  }, [port, state.canvasId, state.projectRoot]);

  return {
    state,
    setState,
    operationRevision,
    idempotencyKey,
    invalidateAcceptedValidation,
    validateProject,
    installPackages,
  };
}

export function useDbtProjectImportController({
  open,
  port,
  onImported,
}: UseDbtProjectImportControllerOptions) {
  const {
    state,
    setState,
    operationRevision,
    idempotencyKey,
    invalidateAcceptedValidation,
    validateProject,
    installPackages,
  } = useImportValidation(open, port);
  const importProject = useCallback(async () => {
    if (state.report?.status !== 'accepted' || idempotencyKey.current == null) {
      return;
    }

    const revision = operationRevision.current + 1;
    operationRevision.current = revision;
    const commandIdempotencyKey = idempotencyKey.current;
    setState((current) => ({
      ...current,
      phase: 'importing',
      problem: null,
    }));

    try {
      const result = await port.importProject({
        schemaVersion: 'import-dbt-project-command.v1',
        canvasId: state.canvasId,
        conflictPolicy: 'require-unbound-canvas',
        idempotencyKey: commandIdempotencyKey,
        validationReceipt: state.report.receipt,
      });
      if (operationRevision.current !== revision) {
        return;
      }
      setState((current) => ({
        ...current,
        phase: 'imported',
        result,
        problem: null,
      }));
      onImported(result, state.report.sourceTableDeclarations);
    } catch (error) {
      if (operationRevision.current !== revision) {
        return;
      }
      setState((current) => ({
        ...current,
        phase: 'failed',
        result: null,
        problem: classifyFailure(error),
      }));
    }
  }, [onImported, port, state.canvasId, state.report, operationRevision, idempotencyKey, setState]);

  const model = useMemo(() => buildDbtProjectImportPresentationModel(state), [state]);

  return {
    model,
    setProjectRoot: (value: string) => invalidateAcceptedValidation('projectRoot', value),
    setCanvasId: (value: string) => invalidateAcceptedValidation('canvasId', value),
    validateProject,
    installPackages,
    importProject,
  } as const;
}
