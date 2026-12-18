/** Bind ordered PostgreSQL metadata to an exact LOCAL column profile before fetching any rows. */
import { isValidGenerationText } from '../../domain/localDataBatch.js';
import { localDecimal } from '../../domain/localDataExactValues.js';

type CodecFailure = 'UNSUPPORTED_POSTGRES_SCHEMA' | 'INVALID_POSTGRES_BATCH';
export class PostgresLocalDataCodecError extends Error {
  public constructor(
    readonly code: CodecFailure,
    readonly column?: string
  ) {
    super(`Local PostgreSQL conversion rejected: ${code}`);
    this.name = 'PostgresLocalDataCodecError';
  }
}

/** Metadata must be resolved by the trusted reader, never inferred from sample values. */
export type PostgresLocalDataField = Readonly<{
  ordinal: number;
  name: string;
  dataTypeID: number;
  declaration?: string;
  nullable: boolean;
}>;
function fixedNumeric(name: string, declaration = '') {
  const localType = declaration.replace(/^numeric\(/u, 'DECIMAL(');
  if (!declaration.startsWith('numeric(') || !localDecimal(localType))
    throw new PostgresLocalDataCodecError('UNSUPPORTED_POSTGRES_SCHEMA', name);
  return { sourceType: declaration, localType };
}

const typesByOid = new Map([
  [23, { sourceType: 'int4', localType: 'BIGINT' }],
  [20, { sourceType: 'int8', localType: 'BIGINT' }],
  [1082, { sourceType: 'date', localType: 'DATE' }],
  [16, { sourceType: 'bool', localType: 'BOOLEAN' }],
  [25, { sourceType: 'text', localType: 'VARCHAR' }],
  [1042, { sourceType: 'bpchar', localType: 'VARCHAR' }],
  [1043, { sourceType: 'varchar', localType: 'VARCHAR' }],
]);

function typeForOid(field: PostgresLocalDataField) {
  if (field.dataTypeID === 1700) return fixedNumeric(field.name, field.declaration);
  const type = typesByOid.get(field.dataTypeID);
  if (!type) throw new PostgresLocalDataCodecError('UNSUPPORTED_POSTGRES_SCHEMA', field.name);
  return type;
}

function validName(name: unknown): name is string {
  if (!isValidGenerationText(name)) return false;
  return name.length > 0 && name.length <= 256 && !name.includes('\0');
}

export function postgresColumn(field: PostgresLocalDataField, ordinal: number) {
  if (field?.ordinal !== ordinal || typeof field.nullable !== 'boolean')
    throw new PostgresLocalDataCodecError('UNSUPPORTED_POSTGRES_SCHEMA');
  const { name, nullable } = field;
  if (!validName(name)) throw new PostgresLocalDataCodecError('UNSUPPORTED_POSTGRES_SCHEMA');
  return Object.freeze({ ordinal, name, nullable, ...typeForOid(field) });
}
