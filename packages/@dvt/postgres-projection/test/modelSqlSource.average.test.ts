/** Bound PostgreSQL averages keep their own scale and the full window lineage. */
import type { Expression_WindowFunction } from '@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js';
import {
  deriveSubstraitSchemas,
  type SchemaField,
  type SubstraitDocument,
} from '@dvt/substrait-analysis';
import { describe, expect, it } from 'vitest';

import { pgRangeVar, pgString, type PostgresAstNode } from '../src/postgresAst.js';
import { postgresDecimalType } from '../src/postgresDecimal.js';
import { defaultWindowFrame, pgRowsFrame } from '../src/postgresWindowFrame.js';
import { compileModelSqlSource } from '../src/sqlSource/compile.js';
import { inspectFunctionProfile } from '../src/substrait-profile/functions.js';

import { modelSqlContext, sqlField, sqlSelect, sqlTarget } from './modelSqlSource.fixture.js';

const over = {
  ...pgRowsFrame(2),
  partitionClause: [sqlField('client_id')],
  orderClause: [{ SortBy: { node: sqlField('order_id') } }],
};
const average = { funcname: [pgString('avg')], args: [sqlField('order_id')], over };
function rounded(
  call: PostgresAstNode,
  scale: number,
  modifiers: PostgresAstNode = {}
): PostgresAstNode {
  return {
    FuncCall: {
      funcname: [pgString('round')],
      args: [{ FuncCall: call }, { A_Const: { ival: { ival: scale } } }],
      ...modifiers,
    },
  };
}
function compile(target: PostgresAstNode): ReturnType<typeof compileModelSqlSource>['document'] {
  return compileModelSqlSource(
    sqlSelect([sqlTarget(target, 'rolling_mean')], [pgRangeVar({ table: 'orders' })]),
    modelSqlContext()
  ).document;
}

function readAverage(
  scale: number
): Readonly<{
  plan: SubstraitDocument['plan'];
  window: Expression_WindowFunction;
  output: SchemaField;
}> {
  const document = compile(rounded(average, scale));
  const { index, schemas } = deriveSubstraitSchemas(document);
  const computed = [...index.relations.values()].flatMap(({ relation }) =>
    relation.relType.case === 'project' ? relation.relType.value.expressions : []
  );
  const fn = computed[0]?.rexType;
  if (fn?.case !== 'windowFunction') throw new Error('Missing average window');
  return { plan: document.plan, window: fn.value, output: schemas.get(index.rootId)![0]! };
}

describe('PostgreSQL rounded moving average', () => {
  it.each([0, 2, 19])(
    'binds scale %i to the result type independently of the integer operand',
    (scale) => {
      const { plan, window, output } = readAverage(scale);
      expect(plan.extensionUrns[0]?.urn).toBe('extension:io.github.dunay2.dvt:postgres_numeric_v1');
      expect(plan.extensions[0]?.mappingType.value).toMatchObject({ name: 'round_avg:i64_dec' });
      expect(window.arguments[1]?.argType).toEqual({
        case: 'type',
        value: postgresDecimalType(38, scale, false),
      });
      expect(output.type).toEqual(postgresDecimalType(38, scale, true));
      expect(output.sourceFieldIds).toHaveLength(2);
      expect(inspectFunctionProfile(plan, window).ok).toBe(true);
    }
  );

  it('refuses a different scale, nullability or URN in a stored plan', () => {
    const { plan, window, output } = readAverage(2);
    for (const type of [
      postgresDecimalType(38, 1, true),
      postgresDecimalType(37, 2, true),
      postgresDecimalType(38, 2, false),
    ]) {
      window.outputType = type;
      expect(inspectFunctionProfile(plan, window).ok).toBe(false);
    }
    window.outputType = output.type;
    plan.extensionUrns[0]!.urn = 'extension:io.substrait:functions_arithmetic';
    expect(inspectFunctionProfile(plan, window).ok).toBe(false);
  });

  it('rejects altered type arguments', () => {
    const { plan, window } = readAverage(2);
    window.arguments[1]!.argType = { case: 'type', value: postgresDecimalType(38, 2, true) };
    expect(inspectFunctionProfile(plan, window).ok).toBe(false);
    window.arguments.pop();
    expect(inspectFunctionProfile(plan, window).ok).toBe(false);
  });

  it.each([
    { FuncCall: average },
    rounded(average, -1),
    rounded(average, 20),
    rounded({ ...average, args: [sqlField('amount')] }, 2),
    rounded({ ...average, agg_distinct: true }, 2),
    rounded(
      { ...average, over: { orderClause: over.orderClause, frameOptions: defaultWindowFrame } },
      2
    ),
    rounded({ ...average, over: { ...over, orderClause: [] } }, 2),
    rounded(average, 2, { agg_filter: sqlField('amount') }),
    rounded(average, 2, { funcname: [pgString('other'), pgString('round')] }),
    rounded(average, 2, { args: [{ FuncCall: average }, sqlField('order_id')] }),
  ])('rejects a partial or unbounded invocation %j', (target) => {
    expect(() => compile(target)).toThrow();
  });
});
