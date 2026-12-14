/** Translate parser positions and binding errors to the shared Canvas diagnostic contract. */
import type { ModelSqlDiagnostic } from '@dvt/contracts';
import type { ModelSqlSourceError } from '@dvt/postgres-projection';

import type { PostgresTransformSqlValidationResult } from '../ports/postgresTransformSqlValidation.js';

export function parserDiagnostic(
  diagnostic: Extract<
    PostgresTransformSqlValidationResult,
    { status: 'invalid' }
  >['diagnostics'][number]
): ModelSqlDiagnostic {
  const parsed = diagnostic.source === 'parser';
  return {
    ...diagnostic,
    code: parsed ? 'syntax_error' : 'unsupported_sql',
    source: parsed ? 'parser' : 'semantic',
  };
}

export function sourceDiagnostic(error: ModelSqlSourceError, sql: string): ModelSqlDiagnostic {
  const start =
    error.byteOffset == null
      ? undefined
      : Buffer.from(sql).subarray(0, error.byteOffset).toString('utf8').length;
  return {
    code: error.code,
    source: 'binding',
    message: error.message,
    ...(error.construct ? { construct: error.construct } : {}),
    ...(start == null ? {} : { startOffset: start, endOffset: Math.min(start + 1, sql.length) }),
  };
}
