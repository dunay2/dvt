import {
  AggregateFunctionSchema,
  ExpressionSchema,
  type Expression,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import {
  Type_Nullability,
  TypeSchema,
} from '@buf/substrait_substrait.bufbuild_es/substrait/type_pb.js';
import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';

import { deriveSubstraitSchemas } from '../src/relationSchema.js';
import { deriveExpressionSchema } from '../src/schemaExpression.js';

import { relationsFixture } from './relationsFixture.js';

function field(ordinal: number): Expression {
  return create(ExpressionSchema, {
    rexType: {
      case: 'selection',
      value: {
        rootType: { case: 'rootReference', value: {} },
        referenceType: {
          case: 'directReference',
          value: { referenceType: { case: 'structField', value: { field: ordinal } } },
        },
      },
    },
  });
}

const stringType = create(TypeSchema, {
  kind: { case: 'string', value: { nullability: Type_Nullability.REQUIRED } },
});

describe('window scope in aggregate schema analysis', () => {
  function windowValue(): Expression {
    return create(ExpressionSchema, {
      rexType: {
        case: 'windowFunction',
        value: { outputType: stringType, partitions: [field(0)] },
      },
    });
  }
  function expressionSchema(
    placement: 'key' | 'measure' | 'filter' | 'upstream'
  ): ReturnType<typeof deriveSubstraitSchemas> {
    const f = relationsFixture();
    const input = f.unary('project', f.read(), [1]);
    if (input.relType.case !== 'project') throw new Error('Expected project');
    input.relType.value.expressions = [windowValue()];
    const aggregate = f.unary('aggregate', input, [0, 1]);
    if (aggregate.relType.case !== 'aggregate') throw new Error('Expected aggregate');
    const value = aggregate.relType.value;
    value.groupingExpressions = [placement === 'key' ? windowValue() : field(0)];
    value.groupings = [{ $typeName: 'substrait.AggregateRel.Grouping', expressionReferences: [0] }];
    const nested = create(ExpressionSchema, {
      rexType: {
        case: 'scalarFunction',
        value: {
          arguments: [field(0), windowValue()].map((item) => ({
            argType: { case: 'value' as const, value: item },
          })),
          outputType: stringType,
        },
      },
    });
    value.measures = [
      {
        $typeName: 'substrait.AggregateRel.Measure',
        measure: create(AggregateFunctionSchema, {
          outputType: stringType,
          arguments: [
            { argType: { case: 'value', value: placement === 'measure' ? nested : field(0) } },
          ],
        }),
        ...(placement === 'filter' ? { filter: nested } : {}),
      },
    ];
    return deriveSubstraitSchemas(f.document(aggregate));
  }
  it.each(['key', 'measure', 'filter'] as const)(
    'rejects a same-level window in the %s',
    (placement) => {
      expect(() => expressionSchema(placement)).toThrow(/window/i);
    }
  );
  it('keeps lineage through window results projected by an input relation', () => {
    const result = expressionSchema('upstream');
    expect(result.schemas.get(result.index.rootId)?.map((column) => column.sourceFieldIds)).toEqual(
      [['f1'], ['f1']]
    );
  });
});

describe('expression schema and field dependencies', () => {
  it.each(['i32', 'date'] as const)('derives the declared literal type %s', (kind) => {
    const expression = create(ExpressionSchema, {
      rexType: {
        case: 'literal',
        value: { literalType: { case: kind, value: 0 }, nullable: false },
      },
    });
    expect(deriveExpressionSchema(expression, []).type.kind).toMatchObject({
      case: kind,
      value: { nullability: Type_Nullability.REQUIRED },
    });
  });
  it('collects only referenced fields across both inputs, without treating declared functions as executable', () => {
    const f = relationsFixture();
    const cross = f.combine('cross', [f.read(), f.read()], [0, 1]);
    const project = f.unary('project', cross, [2]);
    if (project.relType.case !== 'project') throw new Error('Expected project');
    project.relType.value.expressions = [
      create(ExpressionSchema, {
        rexType: {
          case: 'scalarFunction',
          value: {
            functionReference: 999,
            outputType: stringType,
            arguments: [1, 0, 1].map((ordinal) => ({
              argType: { case: 'value', value: field(ordinal) },
            })),
          },
        },
      }),
    ];
    const result = deriveSubstraitSchemas(f.document(project));
    expect(result.schemas.get(result.index.rootId)).toEqual([
      { type: stringType, sourceFieldIds: ['f2', 'f1'] },
    ]);
  });

  it('preserves derived expression type and dependencies through a later selection', () => {
    const f = relationsFixture();
    const project = f.unary('project', f.read(), [1]);
    if (project.relType.case !== 'project') throw new Error('Expected project');
    project.relType.value.expressions = [
      create(ExpressionSchema, {
        rexType: {
          case: 'scalarFunction',
          value: {
            outputType: stringType,
            arguments: [{ argType: { case: 'value', value: field(0) } }],
          },
        },
      }),
    ];
    const outer = f.unary('project', project, [1]);
    if (outer.relType.case !== 'project') throw new Error('Expected project');
    outer.relType.value.expressions = [field(0)];
    const result = deriveSubstraitSchemas(f.document(outer));
    expect(result.schemas.get(result.index.rootId)).toEqual([
      { type: stringType, sourceFieldIds: ['f1'] },
    ]);
  });

  it('does not attribute constant outputs to every input source', () => {
    const f = relationsFixture();
    const project = f.unary('project', f.read(), [1]);
    if (project.relType.case !== 'project') throw new Error('Expected project');
    project.relType.value.expressions = [
      create(ExpressionSchema, {
        rexType: { case: 'literal', value: { literalType: { case: 'string', value: 'constant' } } },
      }),
    ];
    const result = deriveSubstraitSchemas(f.document(project));
    expect(result.schemas.get(result.index.rootId)).toEqual([
      { type: stringType, sourceFieldIds: [] },
    ]);
  });

  it.each([-1, 1])(
    'rejects reference %s outside a project input, even with a declared return type',
    (ordinal) => {
      const f = relationsFixture();
      const project = f.unary('project', f.read(), [1]);
      if (project.relType.case !== 'project') throw new Error('Expected project');
      project.relType.value.expressions = [
        create(ExpressionSchema, {
          rexType: {
            case: 'scalarFunction',
            value: {
              outputType: stringType,
              arguments: [{ argType: { case: 'value', value: field(ordinal) } }],
            },
          },
        }),
      ];
      expect(() => deriveSubstraitSchemas(f.document(project))).toThrow(
        expect.objectContaining({ code: 'invalid_structure' })
      );
    }
  );

  function schemaForGroups(sets: number[][]): ReturnType<typeof deriveSubstraitSchemas> {
    const f = relationsFixture();
    const aggregate = f.unary('aggregate', f.read(), [0, 1]);
    if (aggregate.relType.case !== 'aggregate') throw new Error('Expected aggregate');
    const value = aggregate.relType.value;
    value.groupingExpressions = [field(0)];
    value.groupings = sets.map((expressionReferences) => ({
      $typeName: 'substrait.AggregateRel.Grouping',
      expressionReferences,
    }));
    return deriveSubstraitSchemas(f.document(aggregate));
  }

  it('distinguishes a nullable detail from the required group index', () => {
    const result = schemaForGroups([[0], []]);
    const [group, index] = result.schemas.get(result.index.rootId)!;
    expect(group!.type.kind.value).toMatchObject({ nullability: Type_Nullability.NULLABLE });
    expect(index!.type.kind).toMatchObject({
      case: 'i32',
      value: { nullability: Type_Nullability.REQUIRED },
    });
    expect(index!.sourceFieldIds).toEqual(['f1']);
  });

  it.each([
    [[], [0]],
    [[0], [0]],
    [[0, 0], []],
    [[0], [], []],
    [[1], []],
  ])('rejects noncanonical grouping references %j', (...sets: number[][]) =>
    expect(() => schemaForGroups(sets)).toThrow(/grouping/i)
  );

  it('derives grouping and measure schemas without requiring a particular input operator', () => {
    const f = relationsFixture();
    const aggregate = f.unary('aggregate', f.unary('filter', f.read()), [0, 1]);
    if (aggregate.relType.case !== 'aggregate') throw new Error('Expected aggregate');
    aggregate.relType.value.groupingExpressions = [field(0)];
    aggregate.relType.value.groupings = [
      { $typeName: 'substrait.AggregateRel.Grouping', expressionReferences: [0] },
    ];
    aggregate.relType.value.measures = [
      {
        $typeName: 'substrait.AggregateRel.Measure',
        measure: create(AggregateFunctionSchema, {
          outputType: { kind: { case: 'i64', value: { nullability: Type_Nullability.REQUIRED } } },
        }),
      },
    ];
    const result = deriveSubstraitSchemas(f.document(aggregate));
    expect(
      result.schemas.get(result.index.rootId)!.map((output) => ({
        kind: output.type.kind.case,
        sources: output.sourceFieldIds,
      }))
    ).toEqual([
      { kind: 'i64', sources: ['f1'] },
      { kind: 'i64', sources: [] },
    ]);
  });
});
