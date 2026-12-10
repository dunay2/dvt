import { Type_Nullability } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { describe, expect, it } from 'vitest';

import { resolvePostgresFieldType } from '../src/postgresInputType.js';

describe('physical PostgreSQL column descriptors', () => {
  it.each([
    ['smallint', 'i16', {}],
    ['integer', 'i32', {}],
    ['int4', 'i32', {}],
    ['real', 'fp32', {}],
    ['date', 'date', {}],
    ['numeric(10,2)', 'decimal', { precision: 10, scale: 2 }],
    ['decimal(12)', 'decimal', { precision: 12, scale: 0 }],
    ['timestamp(0) without time zone', 'precisionTimestamp', { precision: 0 }],
    ['timestamp with time zone', 'precisionTimestampTz', { precision: 6 }],
    ['timestamptz(2)', 'precisionTimestampTz', { precision: 2 }],
    ['bpchar(7)', 'fixedChar', { length: 7 }],
    ['character(2)', 'fixedChar', { length: 2 }],
    ['varchar(80)', 'varchar', { length: 80 }],
    ['bytea', 'binary', {}],
    ['uuid', 'uuid', {}],
  ] as const)('preserves %s with its width and nullability', (physical, kind, attributes) => {
    expect(resolvePostgresFieldType(physical, false).kind).toMatchObject({
      case: kind,
      value: { ...attributes, nullability: Type_Nullability.REQUIRED },
    });
    expect(resolvePostgresFieldType(physical, true).kind.value).toMatchObject({
      nullability: Type_Nullability.NULLABLE,
    });
  });

  it.each([
    'numeric',
    'numeric(39,2)',
    'numeric(10,-2)',
    'timestamp(7)',
    'varchar(0)',
    'bpchar',
    'jsonb',
    'integer[]',
  ])('does not invent a representable shape for %s', (physical) => {
    expect(resolvePostgresFieldType(physical, true).kind.case).toBe('unbound');
  });
});
