/** Keep transport failures distinct from database rejections, without exposing raw driver text. */
import { DatabaseError } from 'pg';

import { WorkspaceSqlQueryError } from '../../application/ports/sqlWorksheet.js';

function disconnected(error: unknown): boolean {
  if (!(error instanceof DatabaseError)) return true;
  return (
    error.code?.startsWith('08') === true || ['57P01', '57P02', '57P03'].includes(error.code ?? '')
  );
}

export function transportFailure(error: unknown, connected: boolean): WorkspaceSqlQueryError {
  if (!connected)
    return failure('connection_unavailable', 'The warehouse connection is unavailable.');
  if (isTimeout(error)) return failure('query_timeout', 'The SQL query timed out.');
  if (disconnected(error))
    return failure('connection_unavailable', 'The warehouse connection was interrupted.');
  if (error instanceof DatabaseError && error.code === '22P02')
    return failure(
      'invalid_text_representation',
      'A text value cannot be converted to the requested type.'
    );
  return failure('query_failed', 'The SQL query could not be completed.');
}

function isTimeout(error: unknown): boolean {
  return (
    error instanceof Error &&
    (('code' in error && error.code === '57014') || error.message === 'Query read timeout')
  );
}

export function failure(
  code: ConstructorParameters<typeof WorkspaceSqlQueryError>[0]['code'],
  message: string
) {
  return new WorkspaceSqlQueryError({ code, message });
}
