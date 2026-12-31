/** Conditional targets must use a lossless common type before creating the canonical invocation. */
import { describe, expect, it } from 'vitest';

import { pgRangeVar, type PostgresAstNode } from '../src/postgresAst.js';
import { compileModelSqlSource } from '../src/sqlSource/compile.js';

import { modelSqlContext, sqlField, sqlSelect, sqlTarget } from './modelSqlSource.fixture.js';

const zero = { A_Const: { ival: { ival: 0 } } };
function compile(...args: PostgresAstNode[]): ReturnType<typeof compileModelSqlSource>['document'] {
  const node = { CoalesceExpr: { args } };
  return compileModelSqlSource(
    sqlSelect([sqlTarget(node, 'resolved')], [pgRangeVar({ table: 'orders' })]),
    modelSqlContext()
  ).document;
}

describe('COALESCE admission in PostgreSQL Model SQL', () => {
  it('resolves a decimal-free whole number fallback without casting the bigint down', () => {
    const result = compile(sqlField('order_id'), zero);
    const extension = result.plan.extensions[0]!.mappingType;
    if (extension.case !== 'extensionFunction') throw Error('Missing function');
    expect(extension.value.name).toBe('coalesce:any1');
    expect(result.sidecar.relations.filter((r) => r.sourceRef)).toHaveLength(1);
  });
  it.each([
    { args: [sqlField('client_id'), zero] },
    { args: [sqlField('amount'), sqlField('client_id')] },
    { args: [sqlField('order_id')] },
    { args: [zero, { A_Const: { isnull: true } }] },
    { args: [] },
  ])('refuses untyped, missing and incompatible operands $args', ({ args }) => {
    expect(() => compile(...args)).toThrow();
  });
});
