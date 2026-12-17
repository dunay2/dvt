import { describe, it, expect } from 'vitest';

import { pgFunction, pgRangeVar, type PostgresAstNode } from '../src/postgresAst.js';
import { compileModelSqlSource } from '../src/sqlSource/compile.js';

import {
  modelSqlContext,
  rootFields,
  sqlField,
  sqlSelect,
  sqlTarget,
} from './modelSqlSource.fixture.js';

const total = (): PostgresAstNode => pgFunction('sum', sqlField('order_id'));
function compile(order: PostgresAstNode): ReturnType<typeof compileModelSqlSource>['document'] {
  const targets = [sqlTarget(sqlField('client_id')), sqlTarget(total(), 'total')];
  const ast = sqlSelect(targets, [pgRangeVar({ table: 'orders' })], {
    groupClause: [sqlField('client_id')],
    sortClause: [{ SortBy: { node: order, sortby_dir: 'SORTBY_DESC' } }],
  });
  return compileModelSqlSource(ast, modelSqlContext()).document;
}

function projectedSort(
  document: ReturnType<typeof compile>
): import('@buf/substrait_substrait.bufbuild_es/substrait/algebra_pb.js').SortRel {
  const plan = document.plan.relations[0]!.relType;
  if (plan.case !== 'root') throw new Error('Expected root');
  const projection = plan.value.input!.relType;
  if (projection.case !== 'project') throw new Error('Expected projection');
  const sort = projection.value.input!.relType;
  if (sort.case !== 'sort') throw new Error('Expected sort');
  return sort.value;
}
describe('projected grouped ORDER BY', () => {
  it('orders by the projected measure without adding a hidden aggregate', () => {
    const document = compile(total());
    expect(rootFields(document).map((field) => field.displayName)).toEqual(['client_id', 'total']);
    const sort = projectedSort(document);
    expect(sort.input?.relType).toMatchObject({
      case: 'aggregate',
      value: { measures: [expect.anything()] },
    });
    expect(sort.sorts[0]?.expr?.rexType).toMatchObject({
      case: 'selection',
      value: { referenceType: { value: { referenceType: { value: { field: 1 } } } } },
    });
  });
  it('rejects a different measure', () => {
    expect(() => compile(pgFunction('count', sqlField('order_id')))).toThrow(/ORDER BY/u);
  });
});
