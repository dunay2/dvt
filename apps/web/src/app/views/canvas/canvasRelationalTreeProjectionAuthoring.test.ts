import { describe, expect, it } from 'vitest';
import { deriveSubstraitSchemas } from '@dvt/substrait-analysis';
import { Type_Nullability } from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { createCanvasRelationalTreeProjectionDraft } from './canvasRelationalTreeProjectionAuthoring';
import { source } from './canvasRelationalOperator.test-support';

describe('typed source projection', () => {
  it('preserves arbitrary fields, canonical types and nullability instead of a pilot schema', () => {
    const declarations = [
      ['text', 'string'],
      ['bigint', 'i64'],
      ['double precision', 'fp64'],
      ['boolean', 'bool'],
      ['timestamp(3) with time zone', 'precisionTimestampTz'],
      ['integer', 'i32'],
      ['date', 'date'],
      ['numeric(10,2)', 'decimal'],
    ] as const;
    const fields = declarations.map(([dataType, joinDataType], ordinal) => ({
      name: 'field_' + ordinal,
      dataType,
      joinDataType,
      nullable: ordinal % 2 === 0,
    }));
    const document = createCanvasRelationalTreeProjectionDraft({
      targetNodeId: 'model',
      input: { ...source('measurements'), fields },
    });
    const result = deriveSubstraitSchemas(document);
    const rootFields = result.schemas.get(result.index.rootId)!;
    expect(rootFields.map((field) => field.type.kind.case)).toEqual(
      fields.map((field) => field.joinDataType)
    );
    expect(
      rootFields.find((field) => field.type.kind.case === 'precisionTimestampTz')?.type.kind.value
    ).toMatchObject({ precision: 3 });
    expect(
      rootFields.find((field) => field.type.kind.case === 'decimal')?.type.kind.value
    ).toMatchObject({ precision: 10, scale: 2 });
    expect(
      rootFields.map((field) =>
        'nullability' in field.type.kind.value! ? field.type.kind.value.nullability : null
      )
    ).toEqual(
      fields.map((field) =>
        field.nullable ? Type_Nullability.NULLABLE : Type_Nullability.REQUIRED
      )
    );
    expect(
      result.index.relations.get(result.index.rootId)!.fields.map((field) => field.displayName)
    ).toEqual(fields.map((field) => field.name));
    expect(rootFields.every((field) => field.sourceFieldIds.length === 1)).toBe(true);
  });

  it.each([
    ['precisionTimestampTz', 'precisionTimestampTz'],
    ['integer', 'i64'],
  ] as const)(
    'rejects a physical declaration %s inconsistent with the published %s',
    (dataType, joinDataType) => {
      const input = {
        ...source('measurements'),
        fields: [{ name: 'field', dataType, joinDataType }],
      };
      expect(() =>
        createCanvasRelationalTreeProjectionDraft({ targetNodeId: 'model', input })
      ).toThrow('The field declaration differs from its published JOIN type.');
    }
  );
});
