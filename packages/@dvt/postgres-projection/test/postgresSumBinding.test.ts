/** Validate the same typed SUM binding used by model SQL and Canvas. */
import { ExpressionSchema } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';

import { postgresDecimalType, resolvePostgresSum, sourceFieldType } from '../src/index.js';

const operand = create(ExpressionSchema, {
  rexType: {
    case: 'selection',
    value: {
      referenceType: {
        case: 'directReference',
        value: { referenceType: { case: 'structField', value: { field: 0 } } },
      },
      rootType: { case: 'rootReference', value: {} },
    },
  },
});

describe('the PostgreSQL SUM operand binding', () => {
  it.each([
    [38, 0],
    [12, 3],
    [38, 6],
  ])('preserves the scale of numeric(%i,%i)', (precision, scale) => {
    const binding = resolvePostgresSum(postgresDecimalType(precision, scale, false));
    expect(binding?.identity.name).toBe('sum:dec');
    const measure = binding!.create(7, operand);
    expect(measure.functionReference).toBe(7);
    expect(measure.outputType).toEqual(postgresDecimalType(38, scale, true));
    expect(measure.arguments[0]?.argType.value).toEqual(operand);
    expect(measure.options).toMatchObject([{ name: 'overflow', preference: ['ERROR'] }]);
  });
  it('widens bigint before the sum and never after it', () => {
    const binding = resolvePostgresSum(sourceFieldType('i64', false));
    const measure = binding!.create(12, operand);
    expect(binding?.identity.name).toBe('sum:dec');
    expect(measure.outputType).toEqual(postgresDecimalType(38, 0, true));
    expect(measure.arguments[0]?.argType.value).toMatchObject({
      rexType: { case: 'cast', value: { type: postgresDecimalType(19, 0, true), input: operand } },
    });
  });
  it.each([
    ['i32', 'i64'],
    ['fp64', 'fp64'],
  ] as const)('uses the catalogue overload for %s', (input, output) => {
    const binding = resolvePostgresSum(sourceFieldType(input, true));
    expect(binding?.identity.name).toBe('sum:' + input);
    expect(binding!.create(2, operand).outputType).toEqual(sourceFieldType(output, true));
  });
  it('declines strings, non-standard type variations and invalid scales', () => {
    expect(resolvePostgresSum(sourceFieldType('string', true))).toBeUndefined();
    const varied = postgresDecimalType(10, 3, true);
    if (varied.kind.case !== 'decimal') throw new Error('Expected decimal');
    varied.kind.value.typeVariationReference = 1;
    expect(resolvePostgresSum(varied)).toBeUndefined();
    varied.kind.value.typeVariationReference = 0;
    varied.kind.value.scale = 11;
    expect(resolvePostgresSum(varied)).toBeUndefined();
    const integer = sourceFieldType('i64', true);
    if (integer.kind.case !== 'i64') throw new Error('Expected bigint');
    integer.kind.value.typeVariationReference = 5;
    expect(resolvePostgresSum(integer)).toBeUndefined();
  });
});
