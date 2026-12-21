/** Keep the right-side ranking internal and preserve the identities of the two authorized reads. */
import {
  deriveSubstraitSchemas,
  isExternalReadRelation,
  isSchemaTypeNullable,
} from '@dvt/substrait-analysis';
import { describe, expect, it } from 'vitest';

import { pgRangeVar, pgString, type PostgresAstNode } from '../src/postgresAst.js';
import { compileModelSqlSource } from '../src/sqlSource/compile.js';

import {
  modelSqlContext,
  rootFields,
  sqlField,
  sqlSelect,
  sqlTarget,
  sqlStar,
} from './modelSqlSource.fixture.js';

const client = pgRangeVar({ table: 'client', alias: 'c' });
const orders = pgRangeVar({ table: 'orders', alias: 'o' });
const field = (alias: string, name: string): PostgresAstNode => ({
  ColumnRef: { fields: [pgString(alias), pgString(name)] },
});
const one = { A_Const: { ival: { ival: 1 } } };
const truth = { A_Const: { boolval: { boolval: true } } };
const clauses = {
  whereClause: {
    A_Expr: {
      kind: 'AEXPR_OP',
      name: [pgString('=')],
      lexpr: sqlField('client_id'),
      rexpr: field('c', 'client_id'),
    },
  },
  sortClause: [
    {
      SortBy: {
        node: field('o', 'order_id'),
        sortby_dir: 'SORTBY_DESC',
        sortby_nulls: 'SORTBY_NULLS_DEFAULT',
      },
    },
  ],
  limitCount: one,
};
const selection = [sqlTarget(sqlField('order_id'), 'last_key')];

function range(modifiers: PostgresAstNode = {}, alias = 'picked'): PostgresAstNode {
  const subquery = sqlSelect(selection, [orders], { ...clauses, ...modifiers });
  return { RangeSubselect: { lateral: true, subquery, alias: { aliasname: alias } } };
}

function compile(
  changes: PostgresAstNode = {},
  outputs = [sqlTarget(sqlStar())]
): ReturnType<typeof compileModelSqlSource>['document'] {
  const join = { jointype: 'JOIN_INNER', larg: client, rarg: range(), ...changes };
  return compileModelSqlSource(sqlSelect(outputs, [{ JoinExpr: join }]), modelSqlContext())
    .document;
}

describe('Per-occurrence lateral selections', () => {
  it('exposes only the original fields and locally selected columns with their read lineage', () => {
    const doc = compile();
    const { index, schemas } = deriveSubstraitSchemas(doc);
    const reads = [...index.relations.values()].filter(isExternalReadRelation);
    expect(reads.map((read) => read.binding.sourceRef?.sourceObjectId).sort()).toEqual([
      'relation/database/public/client',
      'relation/database/public/orders',
    ]);
    expect(rootFields(doc).map((f) => f.displayName)).toEqual(['client_id', 'country', 'last_key']);
    const outputs = schemas.get(index.rootId)!;
    expect(outputs.map((col) => col.type.kind.case)).toEqual(['string', 'string', 'i64']);
    const source = reads.find(
      (read) => read.binding.sourceRef?.sourceObjectId === 'relation/database/public/orders'
    );
    const key = source?.fields.find((f) => f.displayName === 'order_id');
    expect(key).toBeDefined();
    expect(outputs[2]!.sourceFieldIds).toEqual([key!.fieldId]);
  });

  it('null-extends a missing right row, including a required order key', () => {
    const doc = compile({ jointype: 'JOIN_LEFT', quals: truth });
    const { index, schemas } = deriveSubstraitSchemas(doc);
    expect(isSchemaTypeNullable(schemas.get(index.rootId)![2]!.type)).toBe(true);
  });

  it.each([
    { limitCount: { A_Const: { ival: { ival: -1 } } } },
    { limitOffset: one, limitCount: { A_Const: { fval: { fval: '9223372036854775807' } } } },
    { sortClause: [] },
    { limitOption: 'LIMIT_OPTION_WITH_TIES' },
    { distinctClause: [{}] },
    { lockingClause: [{}] },
    { withClause: { ctes: [] } },
    { groupClause: [sqlField('order_id')] },
    { targetList: [sqlTarget(field('c', 'country'))] },
    { targetList: [sqlTarget(one, 'constant')] },
    { fromClause: [pgRangeVar({ table: 'unauthorized' })] },
    { fromClause: [pgRangeVar({ table: 'orders', alias: 'c' })] },
  ])('refuses nonrepresentable local modifiers, reads or outputs %j', (modifiers) => {
    expect(() => compile({ rarg: range(modifiers) })).toThrow();
  });

  it.each([
    { jointype: 'JOIN_LEFT', quals: truth, rarg: range({ limitOffset: one }) },
    { jointype: 'JOIN_LEFT', quals: truth, rarg: range({ limitCount: { A_Const: { ival: {} } } }) },
    { jointype: 'JOIN_LEFT', quals: clauses.whereClause },
    { jointype: 'JOIN_RIGHT', quals: truth },
    { jointype: 'JOIN_FULL', quals: truth },
    { rarg: range({}, 'c') },
  ])('rejects unsafe outer joins or duplicate aliases %j', (join) => {
    expect(() => compile(join)).toThrow();
  });

  it('prevents leaking an inner alias to an enclosing SELECT', () => {
    expect(() => compile({}, [sqlTarget(field('o', 'amount'))])).toThrow();
  });

  it('requires a left input occurrence', () => {
    expect(() =>
      compileModelSqlSource(sqlSelect([sqlTarget(sqlStar())], [range()]), modelSqlContext())
    ).toThrow();
  });
});
