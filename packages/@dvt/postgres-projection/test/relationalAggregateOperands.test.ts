/** Validate imported aggregate operands at the SQL boundary and through the complete adapter. */
import {
  ExpressionSchema,
  type Expression,
  type AggregateRel_Measure,
} from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import { create } from '@bufbuild/protobuf';
import { describe, expect, it } from 'vitest';

import { projectSubstraitToPostgresSql } from '../src/index.js';
import { pgQualifiedColumnRef, pgRangeVar } from '../src/postgresAst.js';
import { aggregateSql } from '../src/relationalSql/aggregates.js';
import { groupingSql } from '../src/relationalSql/grouping.js';
import type { ExpressionScope } from '../src/relationalSql/scope.js';
import { sourceScalar } from '../src/sqlSource/functionBindings.js';
import { sourceRowNumber } from '../src/sqlSource/windowTargets.js';

import { sumFixture } from './sumFixture.js';

type AggregateContext = ReturnType<typeof sumFixture> &
  Readonly<{
    measure: AggregateRel_Measure;
    arg: { value: Expression };
    scope: ExpressionScope;
    field: Expression;
    rowNumber: () => Expression;
    coalesce: (last: Expression) => Expression;
    cast: (input: Expression) => Expression;
  }>;
function aggregateContext(): AggregateContext {
  const { document, aggregate, refresh } = sumFixture('i64');
  const measure = aggregate.measures[0]!;
  const fn = measure.measure!;
  const arg = fn.arguments[0]!.argType;
  if (arg.case !== 'value') throw new Error('Value operand expected');
  const field = arg.value;
  const type = fn.outputType!;
  const scope = {
    plan: document.plan,
    fields: [{ type, sourceFieldIds: ['source'] }],
    columns: [pgQualifiedColumnRef('i0', 'c0')],
  };
  const rowNumber = (): Expression => sourceRowNumber(document.plan, { partitions: [], sorts: [] });
  const coalesce = (last: Expression): Expression =>
    sourceScalar(
      document.plan,
      { urn: 'extension:io.substrait:functions_comparison', name: 'coalesce:any1' },
      [field, last],
      type
    );
  const cast = (input: Expression): Expression =>
    create(ExpressionSchema, { rexType: { case: 'cast', value: { input, type } } });
  return { document, aggregate, measure, arg, field, scope, refresh, rowNumber, coalesce, cast };
}

describe('aggregate expression scope', () => {
  it.each(['direct', 'scalar', 'cast'] as const)(
    'rejects a %s window in a measure before serializing SQL',
    async (shape) => {
      const { document, measure, arg, scope, refresh, rowNumber, coalesce, cast } =
        aggregateContext();
      const window = rowNumber();
      const nested = (): Expression => coalesce(window);
      const variants: Record<typeof shape, () => Expression> = {
        direct: () => window,
        scalar: nested,
        cast: () => cast(nested()),
      };
      arg.value = variants[shape]();
      refresh();
      expect(() => aggregateSql(measure, scope)).toThrow(
        expect.objectContaining({
          code: 'unsupported_shape',
          message: expect.stringMatching(/window/i),
        })
      );
      await expect(projectSubstraitToPostgresSql(document)).rejects.toMatchObject({
        code: 'invalid_structure',
        message: expect.stringMatching(/window/i),
      });
    }
  );
  it('guards a window in a filter before checking its output type', () => {
    const { measure, scope, rowNumber } = aggregateContext();
    measure.filter = rowNumber();
    expect(() => aggregateSql(measure, scope)).toThrow(/window/i);
  });
  it('rejects a window in a grouping key at the adapter boundary', () => {
    const { aggregate, scope, rowNumber } = aggregateContext();
    aggregate.groupingExpressions = [rowNumber()];
    aggregate.groupings[0]!.expressionReferences = [0];
    const input = {
      ast: pgRangeVar({ schema: 'pg_temp', table: 'sum_items' }),
      fields: scope.fields,
      orderBy: [],
    };
    expect(() => groupingSql(aggregate, scope, input)).toThrow(/window/i);
  });
  it('retains the declared result when SUM wraps a scalar over an input column', async () => {
    const { document, arg, field, refresh, coalesce } = aggregateContext();
    arg.value = coalesce(field);
    refresh();
    const result = await projectSubstraitToPostgresSql(document);
    expect(result.sql).toMatch(/sum\(coalesce\(/i);
    expect(result.projection.outputs[0]).toMatchObject({ dataType: 'i64', nullable: true });
  });
});
