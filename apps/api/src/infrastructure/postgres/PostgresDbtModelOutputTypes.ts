/** Read the native descriptor of the Model output without fetching its rows. */
import type { IPostgresCredentialBindingResolver } from '@dvt/adapter-postgres';
import { isAdmittedPostgresDecimal } from '@dvt/postgres-projection';
import type { FieldDef } from 'pg';

import type {
  DbtDecimalOutputs,
  DbtModelOutputTarget,
  DecimalOutput,
  IDbtModelOutputTypes,
} from '../../application/ports/dbtModelOutputTypes.js';

import { postgresReadOperation, withPostgresReadSession } from './PostgresReadSession.js';

function nativeDecimal(field: FieldDef): DecimalOutput | undefined {
  // PostgreSQL numeric typmod contains VARHDRSZ followed by a uint16 precision and signed 11-bit scale.
  if (field.dataTypeID !== 1700 || field.dataTypeModifier < 4) return undefined;
  const modifier = field.dataTypeModifier - 4;
  const precision = modifier >>> 16;
  const scale = ((modifier & 0x7ff) ^ 0x400) - 0x400;
  return isAdmittedPostgresDecimal(precision, scale) ? { precision, scale } : undefined;
}

function uniqueDecimalOutputs(fields: readonly FieldDef[]): DbtDecimalOutputs {
  const seen = new Set<string>();
  const outputs = new Map<string, DecimalOutput>();
  for (const field of fields) {
    if (seen.has(field.name)) {
      outputs.delete(field.name);
      continue;
    }
    seen.add(field.name);
    const decimal = nativeDecimal(field);
    if (decimal != null) outputs.set(field.name, decimal);
  }
  return outputs;
}

export class PostgresDbtModelOutputTypes implements IDbtModelOutputTypes {
  public constructor(private readonly credentials: IPostgresCredentialBindingResolver) {}

  public async describe(
    target: DbtModelOutputTarget,
    compiledSql: string
  ): Promise<DbtDecimalOutputs> {
    const connectionString = await postgresReadOperation(() =>
      this.credentials.resolveCredential(target.credentialRef)
    );
    if (!connectionString) throw new Error('The governed Model connection is unavailable.');
    return withPostgresReadSession(
      { connectionString, database: target.database, timeoutMs: 3000 },
      async ({ client }) => {
        const sql = compiledSql.trimEnd().replace(/;$/, '');
        const result = await postgresReadOperation(() =>
          client.query({
            text: `SELECT * FROM (\n${sql}\n) AS dvt_model_output LIMIT 0`,
            rowMode: 'array',
          })
        );
        return uniqueDecimalOutputs(result.fields);
      }
    );
  }
}
