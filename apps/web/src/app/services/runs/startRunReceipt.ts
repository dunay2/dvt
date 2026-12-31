/** Decode a StartRun receipt. A malformed response cannot prove that the Run never started. */
import { RunStartReceiptUnavailableError, type RunStartReceipt } from '../../ports/runs';

export function requireStartRunReceipt(input: unknown, attemptId: string): RunStartReceipt {
  try {
    return parseRunStartReceipt(input);
  } catch (error) {
    throw new RunStartReceiptUnavailableError(attemptId, {
      cause: error,
      message: error instanceof Error ? error.message : undefined,
    });
  }
}

function parseRunStartReceipt(input: unknown): RunStartReceipt {
  if (typeof input !== 'object' || input === null) {
    throw new Error('RUN_START_RESPONSE_INVALID');
  }

  const { runId, accepted, duplicate, duplicateOf } = input as Record<string, unknown>;
  if (accepted !== true) throw new Error('RUN_START_RESPONSE_INVALID_ACCEPTED');
  return {
    runId: readReceiptText(runId, 'RUN_START_RESPONSE_INVALID_RUN_ID'),
    accepted,
    ...readDuplicateEvidence(duplicate, duplicateOf),
  };
}

function readReceiptText(value: unknown, errorCode: string): string {
  if (typeof value !== 'string' || value.trim() === '') throw new Error(errorCode);
  return value;
}

function readDuplicateEvidence(
  duplicate: unknown,
  duplicateOf: unknown
): Pick<RunStartReceipt, 'duplicate' | 'duplicateOf'> {
  if (duplicate !== undefined && typeof duplicate !== 'boolean') {
    throw new Error('RUN_START_RESPONSE_INVALID_DUPLICATE');
  }
  return {
    ...(duplicate === undefined ? {} : { duplicate }),
    ...(duplicateOf === undefined
      ? {}
      : { duplicateOf: readReceiptText(duplicateOf, 'RUN_START_RESPONSE_INVALID_DUPLICATE_OF') }),
  };
}
