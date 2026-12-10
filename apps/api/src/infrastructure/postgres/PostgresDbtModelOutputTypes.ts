/** Read the native descriptor of the Model output without fetching its rows. */
import type { IPostgresCredentialBindingResolver } from '@dvt/adapter-postgres';
import type { FieldDef } from 'pg';

import type {
  DbtModelOutputTarget,
  DbtModelOutputTypes,
  IDbtModelOutputTypes,
} from '../../application/ports/dbtModelOutputTypes.js';

import { postgresFieldTypeNames } from './postgresFieldTypeNames.js';
import { postgresReadOperation, withPostgresReadSession } from './PostgresReadSession.js';

function uniqueOutputTypes(
  fields: readonly FieldDef[],
  types: readonly string[]
): DbtModelOutputTypes {
  const seen = new Set<string>();
  const outputs = new Map<string, string>();
  for (const [index, field] of fields.entries()) {
    if (seen.has(field.name)) {
      outputs.delete(field.name);
      continue;
    }
    seen.add(field.name);
    outputs.set(field.name, types[index]!);
  }
  return outputs;
}

export class PostgresDbtModelOutputTypes implements IDbtModelOutputTypes {
  public constructor(private readonly credentials: IPostgresCredentialBindingResolver) {}

  public async describe(
    target: DbtModelOutputTarget,
    compiledSql: string
  ): Promise<DbtModelOutputTypes> {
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
        const typeNames = await postgresReadOperation(() =>
          postgresFieldTypeNames(client, result.fields)
        );
        return uniqueOutputTypes(result.fields, typeNames);
      }
    );
  }
}
