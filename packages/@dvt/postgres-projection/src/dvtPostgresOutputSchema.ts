/** Owns projection of admitted semantic outputs into the canonical PostgreSQL schema value. */
import {
  DvtPostgresOutputSchemaV1Schema,
  type DvtPostgresOutputSchemaV1,
  type DvtPostgresOutputTypeV1,
} from '@dvt/contracts';

import { resolvePostgresFieldType } from './postgresInputType.js';
import { postgresOutputType } from './postgresOutputType.js';

type ProjectedOutput = Readonly<{
  name: string;
  dataType: string;
  outputOrdinal: number;
  nullable?: boolean;
  postgresType?: DvtPostgresOutputTypeV1 | null;
}>;

function physicalOutputType(output: ProjectedOutput): DvtPostgresOutputTypeV1 | null {
  if (output.postgresType !== undefined) return output.postgresType;
  const declaration = output.dataType === 'precisionTimestampTz' ? 'timestamptz' : output.dataType;
  return postgresOutputType(resolvePostgresFieldType(declaration, true));
}

export function projectDvtPostgresOutputSchemaV1(
  outputs: readonly ProjectedOutput[]
): DvtPostgresOutputSchemaV1 | null {
  const columns = outputs.map((output) => ({
    ordinal: output.outputOrdinal,
    name: output.name,
    postgresType: physicalOutputType(output),
    // CREATE TABLE AS preserves values and types, not logical NOT NULL guarantees.
    nullable: true,
    defaultExpression: null,
    generatedExpression: null,
    collation: null,
  }));
  const parsed = DvtPostgresOutputSchemaV1Schema.safeParse({
    schemaVersion: 'dvt-postgres-output-schema.v1',
    columns,
    constraints: [],
    indexes: [],
  });
  return parsed.success ? parsed.data : null;
}
