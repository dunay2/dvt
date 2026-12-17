import { expect, it } from 'vitest';
import { ApiError } from '../api/createApiClient';
import { errorReason } from './localDataFailure';

function rejected(reason: string, statusCode = 422): ReturnType<typeof errorReason> {
  return errorReason(
    new ApiError({
      message: 'private',
      endpoint: 'capture',
      category: 'response',
      statusCode,
      responseBody: { error: { reason, target: 'price' } },
    })
  );
}
it('exposes an incompatible column only for an authorized schema rejection', () => {
  expect(rejected('local_data_unsupported_schema')).toMatchObject({
    reason: 'schema',
    column: 'price',
  });
  expect(rejected('local_data_unsupported_source')).toMatchObject({
    reason: 'relation',
    column: undefined,
  });
  expect(rejected('local_data_unsupported_schema', 403)).toMatchObject({
    reason: 'denied',
    column: undefined,
  });
});
it('distinguishes an uncertain receipt from a rejected capture', () => {
  expect(rejected('local_data_capture_budget').reason).toBe('budget');
  expect(rejected('unrecognized').reason).toBe('capture-failed');
  expect(rejected('local_data_unavailable', 503).reason).toBe('unavailable');
});
