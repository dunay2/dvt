import { TypeSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';
import {
  DvtPostgresOutputSchemaV1Schema,
  createDvtPostgresOutputSchemaDigestV1,
} from '@dvt/contracts';
import { describe, expect, it } from 'vitest';

import { postgresOutputType, projectDvtPostgresOutputSchemaV1 } from '../src/index.js';

describe('DVT PostgreSQL output schema projection', () => {
  it('uses the full Substrait type in the PostgreSQL publication fingerprint', () => {
    const kinds = [
      { case: 'i32', value: {} },
      { case: 'date', value: {} },
      { case: 'decimal', value: { precision: 10, scale: 2 } },
      { case: 'fixedChar', value: { length: 2 } },
      { case: 'precisionTimestamp', value: { precision: 0 } },
      { case: 'precisionTimestampTz', value: { precision: 4 } },
    ] as const;
    const outputs = kinds.map((kind, outputOrdinal) => ({
      name: `field_${outputOrdinal}`,
      dataType: kind.case,
      outputOrdinal,
      postgresType: postgresOutputType(create(TypeSchema, { kind })),
    }));
    const schema = projectDvtPostgresOutputSchemaV1(outputs);
    expect(schema?.columns.map((col) => col.postgresType)).toEqual([
      'integer',
      'date',
      'numeric(10,2)',
      'character(2)',
      'timestamp(0) without time zone',
      'timestamp(4) with time zone',
    ]);
    expect(DvtPostgresOutputSchemaV1Schema.parse(schema)).toEqual(schema);
    expect(
      postgresOutputType(
        create(TypeSchema, { kind: { case: 'decimal', value: { precision: 2, scale: 3 } } })
      )
    ).toBeNull();
    expect(
      postgresOutputType(
        create(TypeSchema, { kind: { case: 'date', value: { typeVariationReference: 7 } } })
      )
    ).toBeNull();
  });
  it('normalizes the admitted semantic types without changing output order', () => {
    const schema = projectDvtPostgresOutputSchemaV1([
      { name: 'order_id', dataType: 'i64', outputOrdinal: 0, nullable: false },
      { name: 'country', dataType: 'string', outputOrdinal: 1, nullable: true },
      { name: 'active', dataType: 'bool', outputOrdinal: 2 },
      { name: 'amount', dataType: 'fp64', outputOrdinal: 3 },
      { name: 'ordered_at', dataType: 'precisionTimestampTz', outputOrdinal: 4 },
    ]);

    expect(schema?.columns.map(({ name, postgresType }) => ({ name, postgresType }))).toEqual([
      { name: 'order_id', postgresType: 'bigint' },
      { name: 'country', postgresType: 'text' },
      { name: 'active', postgresType: 'boolean' },
      { name: 'amount', postgresType: 'double precision' },
      { name: 'ordered_at', postgresType: 'timestamp with time zone' },
    ]);
    expect(schema?.columns.map(({ nullable }) => nullable)).toEqual([true, true, true, true, true]);
    expect(schema && createDvtPostgresOutputSchemaDigestV1(schema)).toMatch(/^[0-9a-f]{64}$/u);
  });

  it('keeps logical required fields separate from nullable CREATE TABLE AS columns', () => {
    const output = { name: 'empty_text', dataType: 'string', outputOrdinal: 0, nullable: false };
    expect(projectDvtPostgresOutputSchemaV1([output])?.columns[0]?.nullable).toBe(true);
    expect(output.nullable).toBe(false);
  });

  it.each(['numeric(39,2)', 'numeric(5,6)', 'character(10485761)', 'timestamp(7) with time zone'])(
    'rejects a physical modifier outside the published type profile: %s',
    (postgresType) => {
      expect(
        projectDvtPostgresOutputSchemaV1([
          { name: 'field', dataType: 'unknown', outputOrdinal: 0, postgresType },
        ])
      ).toBeNull();
    }
  );

  it.each([
    ['an unknown type', [{ name: 'order_id', dataType: 'unknown', outputOrdinal: 0 }]],
    ['a missing ordinal', [{ name: 'order_id', dataType: 'i64', outputOrdinal: 1 }]],
    [
      'a duplicate name',
      [
        { name: 'order_id', dataType: 'i64', outputOrdinal: 0 },
        { name: 'order_id', dataType: 'i64', outputOrdinal: 1 },
      ],
    ],
  ])('cannot fingerprint %s', (_label, outputs) => {
    expect(projectDvtPostgresOutputSchemaV1(outputs)).toBeNull();
  });
});
