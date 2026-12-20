/** Owned concern: validate current transform SQL through one governed PostgreSQL readiness rail. */
import {
  POSTGRES_TRANSFORM_SQL_DIAGNOSTIC_CODE,
  type IPostgresTransformSqlSemanticValidator,
  type PostgresTransformSqlValidationResult,
  type ValidatePostgresTransformSqlInput,
} from '../ports/postgresTransformSqlValidation.js';
import {
  type IWarehouseConnectionCatalog,
  type WarehouseConnectionCatalogEntry,
  WarehouseConnectionNotFoundError,
} from '../ports/warehouseSourceImport.js';

import {
  parsePostgresSelect,
  validatePostgresTransformSqlStructure,
} from './postgresTransformSqlPolicy.js';

export class ValidatePostgresTransformSqlUseCase {
  public constructor(
    private readonly deps: {
      catalog: Pick<IWarehouseConnectionCatalog, 'getConnection'>;
      semanticValidator: IPostgresTransformSqlSemanticValidator;
    }
  ) {}

  public async execute(
    input: ValidatePostgresTransformSqlInput
  ): Promise<PostgresTransformSqlValidationResult> {
    const structural = await validateProjectionStatements(input);
    if (structural.status !== 'valid') {
      return structural;
    }

    if (input.connectionRef.provider !== 'postgres') {
      return connectionUnavailable('The selected connection is not PostgreSQL.');
    }

    let connection;
    try {
      connection = await this.deps.catalog.getConnection(
        input.scope,
        input.connectionRef.connectionId
      );
    } catch (error) {
      if (error instanceof WarehouseConnectionNotFoundError) {
        return connectionUnavailable('The governed PostgreSQL connection was not found.');
      }
      throw error;
    }

    const credentialRef = boundCredential(connection, input);
    if (!credentialRef) {
      return connectionUnavailable('The governed PostgreSQL credential binding is unavailable.');
    }

    return this.deps.semanticValidator.validate({
      credentialRef,
      ...structural.statements,
    });
  }
}

async function validateProjectionStatements({
  sql,
  comparison,
}: ValidatePostgresTransformSqlInput) {
  if (!comparison) {
    const original = await validatePostgresTransformSqlStructure(sql);
    if (original.status === 'invalid') return original;
    return { status: 'valid' as const, statements: { sql: original.canonicalSql } };
  }
  return prepareObservedStatements(sql, comparison);
}

async function prepareObservedStatements(
  sql: string,
  comparison: NonNullable<ValidatePostgresTransformSqlInput['comparison']>
) {
  const original = await parsePostgresSelect(sql);
  if (original.status === 'invalid') return original;
  if (comparison.sql !== undefined) {
    const readable = await parsePostgresSelect(comparison.sql);
    if (readable.status === 'invalid') return readable;
  }
  return {
    status: 'valid' as const,
    statements: {
      sql,
      ...(comparison.sql === undefined ? {} : { comparisonSql: comparison.sql }),
      ...(comparison.sources === undefined
        ? {}
        : { plan: { database: comparison.database, sources: comparison.sources } }),
    },
  };
}

function boundCredential(
  connection: WarehouseConnectionCatalogEntry,
  input: ValidatePostgresTransformSqlInput
): string | undefined {
  if (connection.id !== input.connectionRef.connectionId || connection.type !== 'postgres')
    return undefined;
  const { comparison } = input;
  if (!comparison) return connection.credentialRef;
  if (comparison.database !== connection.database) return undefined;
  return comparison.credentialRef === connection.credentialRef
    ? connection.credentialRef
    : undefined;
}

function connectionUnavailable(message: string): PostgresTransformSqlValidationResult {
  return {
    status: 'unavailable',
    diagnostics: [
      {
        code: POSTGRES_TRANSFORM_SQL_DIAGNOSTIC_CODE.connectionUnavailable,
        source: 'connection',
        message,
      },
    ],
  };
}
