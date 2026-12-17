/** Translate keyed StartRun replays without treating an intent alone as a persisted Run. */
import { START_RUN_RESULT_KIND, type StartRunCommand } from '@dvt/contracts';

import type { AuthorizedCommandExecutionContext } from '../../application/ports/authContract.js';
import { DUPLICATE_RUN_PROBE_KIND } from '../../application/ports/DuplicateRunProbe.js';
import { START_RUN_ENGINE_ERROR_KIND } from '../../application/ports/startRunEngineError.js';
import type { IStartRunUseCase } from '../../application/ports/startRunUseCasePort.js';
import type { StartRunRequestBinding } from '../../application/services/startRunRequestBinding.js';

import { createHttpErrorResponse, HTTP_ERROR_TYPE } from './httpErrorContract.js';
import { HTTP_ERROR_REASON } from './httpErrorReasonCatalog.js';
import { badRequestResult, type RouteParseResult } from './routeParseIssue.js';

const START_RUN_KEY_PATTERN =
  /^start-run:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;

export function parseStartRunRequestKey(value: unknown): RouteParseResult<string | undefined> {
  if (value === undefined) return { ok: true, value };
  if (typeof value === 'string' && START_RUN_KEY_PATTERN.test(value)) {
    return { ok: true, value };
  }
  return badRequestResult(HTTP_ERROR_REASON.invalidStartRunRequestKey, {
    target: 'idempotency-key',
  });
}

export async function executeStartRunReplay(
  input: {
    readonly key: string;
    readonly command: StartRunCommand;
    readonly context: AuthorizedCommandExecutionContext;
  },
  {
    binding,
    useCase,
  }: {
    readonly binding?: Pick<StartRunRequestBinding, 'resolve' | 'observeReceipt'>;
    readonly useCase: IStartRunUseCase;
  }
) {
  if (binding === undefined) throw new Error('START_RUN_REQUEST_BINDING_UNAVAILABLE');
  const { key, command, context } = input;
  const runId = await binding.resolve(key, command, context);
  if (runId === null) {
    return {
      kind: 'response',
      response: createHttpErrorResponse({
        type: HTTP_ERROR_TYPE.conflict,
        reason: HTTP_ERROR_REASON.startRunRequestKeyConflict,
      }),
    } as const;
  }
  const result = await useCase.execute({ ...command, runId }, context);
  if (result.ok && result.value.kind === START_RUN_RESULT_KIND.duplicate) {
    const receipt = await binding.observeReceipt(context, runId);
    if (receipt === DUPLICATE_RUN_PROBE_KIND.expiredIntent) {
      return {
        kind: 'result',
        result: { ok: false, error: { kind: START_RUN_ENGINE_ERROR_KIND.intentExpired } },
      } as const;
    }
    if (receipt !== DUPLICATE_RUN_PROBE_KIND.foundRun) {
      return {
        kind: 'response',
        response: createHttpErrorResponse({
          type: HTTP_ERROR_TYPE.serviceUnavailable,
          reason: HTTP_ERROR_REASON.startRunReceiptPending,
        }),
      } as const;
    }
  }
  return { kind: 'result', result } as const;
}
