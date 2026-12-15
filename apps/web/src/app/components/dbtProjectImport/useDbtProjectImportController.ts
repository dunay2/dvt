/** Owned concern: orchestrate validate-before-import interaction for one dialog session. */
import type { DbtProjectImportResult, DbtProjectSourceTableDeclaration } from '@dvt/contracts';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { IDbtProjectImportPort } from '../../ports/dbtProjectImport';
import { extractHttpErrorReason } from '../../services/api/classifyHttpError';
import { ApiError } from '../../services/api/createApiClient';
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
  failureMessage: null,
};

const IMPORT_ERROR_MESSAGE_BY_REASON: Readonly<Record<string, string>> = {
  invalid_dbt_project_import_request: 'Check the project root and Flow ID, then validate again.',
  dbt_project_import_rejected: 'The project no longer satisfies import policy. Validate it again.',
  dbt_project_import_stale_receipt:
    'Project files changed after validation. Validate the project again.',
  dbt_project_import_canvas_occupied: 'That Flow ID already owns a graph. Choose a new Flow ID.',
  dbt_project_import_authority_conflict:
    'Another authority already owns that Flow ID. Choose a new Flow ID.',
  dbt_project_import_idempotency_mismatch:
    'This import identity was reused for different content. Close and reopen the import dialog.',
  dbt_project_import_projection_failed:
    'The server could not project the imported project. Review project diagnostics and retry.',
};

const importCategoryMessages = new Map([
  ['unauthorized', 'Your API session expired. Sign in again before importing the project.'],
  ['forbidden', 'Your current workspace role cannot perform this project import.'],
  ['network', 'The API could not be reached. Check the coordinated development stack and retry.'],
]);

function presentImportFailure(error: unknown): string {
  if (error instanceof ApiError) {
    const reason = extractHttpErrorReason(error);
    const diagnostic =
      reason && Object.hasOwn(IMPORT_ERROR_MESSAGE_BY_REASON, reason)
        ? IMPORT_ERROR_MESSAGE_BY_REASON[reason]
        : undefined;
    const message = diagnostic ?? importCategoryMessages.get(error.category);
    if (message) return message;
  }

  if (error instanceof Error && error.message.trim().length > 0) return error.message;
  return 'The dbt project operation failed without a usable server diagnostic.';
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

function useImportValidation(open: boolean, port: IDbtProjectImportPort) {
  const [state, setState] = useState<DbtProjectImportInteractionState>(INITIAL_STATE);
  const operationRevision = useRef(0);
  const idempotencyKey = useRef<string | null>(null);

  const invalidateAcceptedValidation = useValidationReset(open, {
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
      failureMessage: null,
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
        failureMessage: null,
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
        failureMessage: presentImportFailure(error),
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
      failureMessage: null,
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
        failureMessage: null,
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
        failureMessage: presentImportFailure(error),
      }));
    }
  }, [onImported, port, state.canvasId, state.report, operationRevision, idempotencyKey, setState]);

  const model = useMemo(() => buildDbtProjectImportPresentationModel(state), [state]);

  return {
    model,
    setProjectRoot: (value: string) => invalidateAcceptedValidation('projectRoot', value),
    setCanvasId: (value: string) => invalidateAcceptedValidation('canvasId', value),
    validateProject,
    importProject,
  } as const;
}
