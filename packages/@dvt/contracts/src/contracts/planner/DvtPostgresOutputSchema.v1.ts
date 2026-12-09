/**
 * Owns the canonical schema fingerprint expected from one PostgreSQL result.
 * @baseline ADR-0035: Planner Public Contract Evolution Protocol
 * @decision Fingerprint the ordered PostgreSQL output schema before runtime publication.
 * @consequence Runtime can fail closed when the produced relation shape differs from the planned result.
 * @version 1.0.0
 */
import { jcsCanonicalize, sha256HexUtf8 } from '@dvt/crypto';
import { z } from 'zod';

import { PostgresIdentifierV1Schema } from './CanvasAuthoringFieldPolicy.v1.js';

const scalarOutputType = z.enum([
  'text',
  'boolean',
  'smallint',
  'integer',
  'bigint',
  'real',
  'double precision',
  'date',
  'uuid',
  'bytea',
  'timestamp without time zone',
  'timestamp with time zone',
]);

export function isAdmittedPostgresCharLength(length: number): boolean {
  if (!Number.isInteger(length)) return false;
  return length >= 1 && length <= 10_485_760;
}

/** Substrait represents a fixed decimal as a signed 128-bit integer. */
export function isAdmittedPostgresDecimal(precision: number, scale: number): boolean {
  if (!Number.isInteger(precision) || !Number.isInteger(scale)) return false;
  if (precision < 1 || precision > 38) return false;
  return scale >= 0 && scale <= precision;
}

function isCanonicalDecimalType(declaration: string): boolean {
  const match = /^numeric\(([1-9]\d?),(0|[1-9]\d?)\)$/u.exec(declaration);
  return match !== null && isAdmittedPostgresDecimal(Number(match[1]), Number(match[2]));
}

function isCanonicalCharType(declaration: string): boolean {
  const match = /^character(?: varying)?\(([1-9]\d{0,7})\)$/u.exec(declaration);
  return match !== null && isAdmittedPostgresCharLength(Number(match[1]));
}

// PostgreSQL format_type produces these spellings from the physical typmod.
// The descriptor is bounded and validated before the column enters a digest.
export const DvtPostgresOutputTypeV1Schema = z.union([
  scalarOutputType,
  z.string().regex(/^timestamp\([0-6]\) (?:with|without) time zone$/u),
  z.string().refine(isCanonicalDecimalType),
  z.string().refine(isCanonicalCharType),
]);

export const DvtPostgresOutputSchemaV1Schema = z
  .object({
    schemaVersion: z.literal('dvt-postgres-output-schema.v1'),
    columns: z
      .array(
        z
          .object({
            ordinal: z.number().int().nonnegative(),
            name: PostgresIdentifierV1Schema,
            postgresType: DvtPostgresOutputTypeV1Schema,
            nullable: z.boolean(),
            defaultExpression: z.null(),
            generatedExpression: z.null(),
            collation: z.null(),
          })
          .strict()
      )
      .min(1),
    constraints: z.tuple([]),
    indexes: z.tuple([]),
  })
  .strict()
  .superRefine((schema, context) => {
    const names = new Set<string>();
    schema.columns.forEach((column, index) => {
      if (column.ordinal !== index) {
        context.addIssue({
          code: 'custom',
          path: ['columns', index, 'ordinal'],
          message: 'Column ordinal must equal its position.',
        });
      }
      if (names.has(column.name)) {
        context.addIssue({
          code: 'custom',
          path: ['columns', index, 'name'],
          message: 'Column names must be unique.',
        });
      }
      names.add(column.name);
    });
  });

export function createDvtPostgresOutputSchemaDigestV1(schema: DvtPostgresOutputSchemaV1): string {
  const canonical = DvtPostgresOutputSchemaV1Schema.parse(schema);
  return sha256HexUtf8(jcsCanonicalize(canonical));
}

export type DvtPostgresOutputTypeV1 = z.infer<typeof DvtPostgresOutputTypeV1Schema>;
export type DvtPostgresOutputSchemaV1 = z.infer<typeof DvtPostgresOutputSchemaV1Schema>;
